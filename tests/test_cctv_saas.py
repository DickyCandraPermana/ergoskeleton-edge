"""Comprehensive API, SSRF, cooldown, and persistence tests for Privacy-First AI CCTV SaaS."""

from __future__ import annotations

import csv
import io
from pathlib import Path
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

import backend.main as main_mod
import backend.webhooks as webhooks_mod


@pytest.fixture()
def saas_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    """Provide an isolated TestClient backed by a fresh tmp_path SQLite DB."""
    db_file = tmp_path / "test_cctv_saas.db"
    monkeypatch.setenv("ERGO_DB_PATH", str(db_file))
    monkeypatch.setattr(main_mod, "DB_PATH", db_file)
    monkeypatch.setattr(main_mod, "_storage", None)
    main_mod._latency_samples.clear()

    with TestClient(main_mod.app) as client:
        yield client, db_file


def _get_urfd_fall_window(client: TestClient) -> list[list[list[float]]]:
    samples = client.get("/api/v1/samples").json()
    fall_clip = next(s for s in samples if s["true_label"] == "fall")
    pb = client.get(f"/api/v1/samples/{fall_clip['clip_id']}").json()
    # Select 45 frames ending at the peak fall probability frame so ST-GCN + gate triggers
    peak_idx = max(range(len(pb["frames"])), key=lambda i: pb["frames"][i]["fall_prob"])
    start = max(0, peak_idx - 44)
    window = [f["pts"] for f in pb["frames"][start : peak_idx + 1]]
    if len(window) < 10:
        window = [f["pts"] for f in pb["frames"][:45]]
    return window


def _get_urfd_adl_window(client: TestClient) -> list[list[list[float]]]:
    samples = client.get("/api/v1/samples").json()
    adl_clip = next(s for s in samples if s["true_label"] == "adl")
    pb = client.get(f"/api/v1/samples/{adl_clip['clip_id']}").json()
    return [f["pts"] for f in pb["frames"][:45]]


def test_seed_data_and_cameras_crud(saas_client):
    client, db_file = saas_client

    # Starter cameras seeded
    cams_resp = client.get("/api/v1/cameras")
    assert cams_resp.status_code == 200
    cams = cams_resp.json()
    assert len(cams) == 3
    ids = {c["camera_id"] for c in cams}
    assert {"cam_lobby_01", "cam_ward_02", "cam_warehouse_03"}.issubset(ids)
    assert db_file.exists()

    # Create camera
    create_resp = client.post(
        "/api/v1/cameras",
        json={
            "camera_id": "cam_test_dock",
            "name": "Loading Dock CCTV-04",
            "location": "Dock Gate 2",
            "source_type": "SCREEN_CAPTURE",
            "privacy_mode": "PRIVACY_SILHOUETTE",
            "fall_threshold": 0.6,
            "cooldown_sec": 30,
            "roi_polygon": [[0.1, 0.2], [0.9, 0.2], [0.9, 0.9], [0.1, 0.9]],
        },
    )
    assert create_resp.status_code == 201
    cam = create_resp.json()
    assert cam["camera_id"] == "cam_test_dock"
    assert cam["privacy_mode"] == "PRIVACY_SILHOUETTE"
    assert cam["roi_polygon"] == [[0.1, 0.2], [0.9, 0.2], [0.9, 0.9], [0.1, 0.9]]

    # Duplicate camera_id returns 409
    dup = client.post("/api/v1/cameras", json={"camera_id": "cam_test_dock", "name": "Dup"})
    assert dup.status_code == 409

    # Update camera
    patch_resp = client.patch(
        "/api/v1/cameras/cam_test_dock",
        json={"name": "Loading Dock Updated", "fall_threshold": 0.5, "status": "ONLINE"},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["name"] == "Loading Dock Updated"
    assert patch_resp.json()["fall_threshold"] == 0.5
    assert patch_resp.json()["status"] == "ONLINE"

    # Heartbeat
    hb = client.post(
        "/api/v1/cameras/cam_test_dock/heartbeat",
        json={"status": "ONLINE", "increment_inferences": 3},
    )
    assert hb.status_code == 200
    assert hb.json()["total_inferences"] == 3
    assert hb.json()["last_seen_at"] is not None

    # Delete camera
    del_resp = client.delete("/api/v1/cameras/cam_test_dock")
    assert del_resp.status_code == 200
    assert del_resp.json()["deleted"] is True
    assert client.delete("/api/v1/cameras/cam_test_dock").status_code == 404


def test_infer_window_auto_incident_and_cooldown(saas_client):
    client, _ = saas_client
    fall_frames = _get_urfd_fall_window(client)
    adl_frames = _get_urfd_adl_window(client)

    # First fall inference on cam_lobby_01 logs an incident
    r1 = client.post(
        "/api/v1/infer-window",
        json={
            "frames": fall_frames,
            "camera_id": "cam_lobby_01",
            "fall_threshold": 0.5,
            "auto_log_incident": True,
            "roi_breach": False,
        },
    )
    assert r1.status_code == 200
    d1 = r1.json()
    assert d1["post_fall_alert"] is True
    assert d1["camera_id"] == "cam_lobby_01"
    assert d1["incident_id"] is not None

    # Second immediate inference within cooldown_sec=15 does NOT create duplicate incident
    r2 = client.post(
        "/api/v1/infer-window",
        json={
            "frames": fall_frames,
            "camera_id": "cam_lobby_01",
            "fall_threshold": 0.5,
            "auto_log_incident": True,
        },
    )
    assert r2.status_code == 200
    d2 = r2.json()
    assert d2["post_fall_alert"] is True
    assert d2["incident_id"] is None

    # Camera total_inferences incremented twice
    cams = client.get("/api/v1/cameras").json()
    lobby = next(c for c in cams if c["camera_id"] == "cam_lobby_01")
    assert lobby["total_inferences"] == 2

    # Stored incident has 17x3 skeleton snapshot (0 raw image bytes)
    inc = client.get(f"/api/v1/incidents/{d1['incident_id']}").json()
    assert inc["event_type"] == "FALL_DETECTED"
    assert inc["severity"] == "CRITICAL"
    assert len(inc["skeleton_snapshot"]) == 17
    assert len(inc["skeleton_snapshot"][0]) == 3

    # ROI breach on a separate camera logs ZONE_BREACH WARNING
    r3 = client.post(
        "/api/v1/infer-window",
        json={
            "frames": adl_frames,
            "camera_id": "cam_ward_02",
            "auto_log_incident": True,
            "roi_breach": True,
        },
    )
    assert r3.status_code == 200
    d3 = r3.json()
    assert d3["incident_id"] is not None
    zone_inc = client.get(f"/api/v1/incidents/{d3['incident_id']}").json()
    assert zone_inc["event_type"] == "ZONE_BREACH"
    assert zone_inc["severity"] == "WARNING"


def test_incidents_lifecycle_csv_and_simulate(saas_client):
    client, _ = saas_client

    # Simulate realistic URFD fall incident
    sim_resp = client.post("/api/v1/incidents/simulate", json={"camera_id": "cam_warehouse_03"})
    assert sim_resp.status_code == 201
    sim = sim_resp.json()
    assert sim["camera_id"] == "cam_warehouse_03"
    assert sim["event_type"] == "FALL_DETECTED"
    assert sim["severity"] == "CRITICAL"
    assert sim["status"] == "OPEN"
    assert len(sim["skeleton_snapshot"]) == 17

    # Manual POST incident
    post_resp = client.post(
        "/api/v1/incidents",
        json={
            "camera_id": "cam_lobby_01",
            "event_type": "POSTURE_CRITICAL",
            "severity": "WARNING",
            "fall_prob": 0.12,
            "rula_score": 6,
            "trunk_deg": 38.4,
            "neck_deg": 24.1,
            "notes": "Ergonomic strain check",
        },
    )
    assert post_resp.status_code == 201
    manual_id = post_resp.json()["incident_id"]

    # Acknowledge & Resolve simulated incident
    ack = client.patch(
        f"/api/v1/incidents/{sim['incident_id']}",
        json={"status": "ACKNOWLEDGED", "notes": "Nurse dispatched"},
    )
    assert ack.status_code == 200
    assert ack.json()["status"] == "ACKNOWLEDGED"
    assert ack.json()["notes"] == "Nurse dispatched"

    res = client.patch(
        f"/api/v1/incidents/{sim['incident_id']}",
        json={"status": "RESOLVED"},
    )
    assert res.status_code == 200
    assert res.json()["status"] == "RESOLVED"

    # Filter list
    resolved_list = client.get("/api/v1/incidents", params={"status": "RESOLVED"}).json()
    assert any(i["incident_id"] == sim["incident_id"] for i in resolved_list)

    # CSV export
    csv_resp = client.get("/api/v1/incidents/export.csv")
    assert csv_resp.status_code == 200
    assert "text/csv" in csv_resp.headers["content-type"]
    rows = list(csv.reader(io.StringIO(csv_resp.text)))
    assert rows[0][0] == "incident_id"
    assert len(rows) >= 3

    # Delete manual incident
    del_resp = client.delete(f"/api/v1/incidents/{manual_id}")
    assert del_resp.status_code == 200
    assert client.get(f"/api/v1/incidents/{manual_id}").status_code == 404


def test_webhooks_crud_ssrf_blocking_and_dispatch(saas_client, monkeypatch: pytest.MonkeyPatch):
    client, _ = saas_client

    # SSRF rejections on create
    blocked_urls = [
        "http://127.0.0.1:8000/api/v1/health",
        "http://169.254.169.254/latest/meta-data/",
        "http://10.0.0.5/internal",
        "http://192.168.1.10/hook",
        "http://172.16.0.1/hook",
        "http://[::1]:8000/hook",
        "http://localhost:8000/hook",
        "ftp://93.184.216.34/hook",
    ]
    for bad_url in blocked_urls:
        resp = client.post(
            "/api/v1/webhooks",
            json={"name": "Bad SSRF", "provider": "GENERIC", "target_url": bad_url},
        )
        assert resp.status_code in (400, 422), f"Expected SSRF rejection for {bad_url}, got {resp.status_code}"

    # Mock httpx.Client.post so test never hits external network
    fake_http_resp = MagicMock()
    fake_http_resp.status_code = 204
    fake_http_resp.text = ""
    mock_client_instance = MagicMock()
    mock_client_instance.__enter__.return_value = mock_client_instance
    mock_client_instance.__exit__.return_value = False
    mock_client_instance.post.return_value = fake_http_resp
    monkeypatch.setattr(webhooks_mod.httpx, "Client", MagicMock(return_value=mock_client_instance))

    # Create valid public webhook (using public IP literal avoids DNS flakiness offline)
    wh_resp = client.post(
        "/api/v1/webhooks",
        json={
            "name": "Security Discord",
            "provider": "DISCORD",
            "target_url": "https://93.184.216.34/api/webhooks/demo",
            "enabled": True,
            "events": ["FALL_DETECTED"],
        },
    )
    assert wh_resp.status_code == 201
    wh = wh_resp.json()
    wid = wh["webhook_id"]

    # SSRF rejection on PATCH as well
    bad_patch = client.patch(
        f"/api/v1/webhooks/{wid}",
        json={"target_url": "http://169.254.169.254/latest/meta-data"},
    )
    assert bad_patch.status_code in (400, 422)

    # Test fire webhook
    test_fire = client.post(f"/api/v1/webhooks/{wid}/test")
    assert test_fire.status_code == 200
    log = test_fire.json()
    assert log["webhook_id"] == wid
    assert log["success"] is True
    assert log["status_code"] == 204
    assert mock_client_instance.post.called

    # Verify delivery logs endpoint
    logs = client.get("/api/v1/webhooks/logs", params={"webhook_id": wid}).json()
    assert len(logs) == 1
    assert logs[0]["log_id"] == log["log_id"]

    # Verify pre-dispatch SSRF guard directly on tampered record
    tampered_wh = {**wh, "target_url": "http://127.0.0.1:8000/secret"}
    blocked_log = webhooks_mod.dispatch_webhook(
        main_mod.get_storage(),
        tampered_wh,
        {"event_type": "FALL_DETECTED"},
    )
    assert blocked_log["success"] is False
    assert "SSRF_BLOCKED" in blocked_log["response_preview"]

    # Delete webhook
    assert client.delete(f"/api/v1/webhooks/{wid}").status_code == 200


def test_analytics_sessions_and_workspace_settings(saas_client):
    client, _ = saas_client

    # Save a session report (also tests backward-compatible K3 logic)
    rep = client.post(
        "/api/v1/sessions/report",
        json={
            "workstation_mode": "REBA_FULLBODY",
            "duration_sec": 90.0,
            "mean_neck_deg": 15.0,
            "mean_trunk_deg": 12.0,
            "mean_rula": 2.4,
            "high_risk_pct": 5.0,
            "fall_count": 0,
        },
    )
    assert rep.status_code == 200

    # List sessions
    sessions = client.get("/api/v1/sessions").json()
    assert len(sessions) == 1
    assert sessions[0]["session_id"] == rep.json()["session_id"]

    # Simulate an incident so overview aggregates non-zero counts
    client.post("/api/v1/incidents/simulate", json={})

    ov = client.get("/api/v1/analytics/overview")
    assert ov.status_code == 200
    data = ov.json()
    assert data["cameras_total"] == 3
    assert data["cameras_online"] == 2
    assert data["incidents_total"] == 1
    assert data["incidents_open"] == 1
    assert data["incidents_critical"] == 1
    assert data["sessions_count"] == 1
    assert data["mean_rula"] == 2.4
    assert data["avg_onnx_latency_ms"] > 0
    assert data["privacy_mode"] == "ZERO_IMAGE_PERSISTENCE"

    # Workspace settings + key rotation
    ws = client.get("/api/v1/workspace")
    assert ws.status_code == 200
    ws_data = ws.json()
    assert ws_data["edge_api_key"].startswith("ergo_live_")
    old_key = ws_data["edge_api_key"]

    ws_patch = client.patch(
        "/api/v1/workspace",
        json={
            "workspace_name": "Plant B Safety Hub",
            "default_privacy_mode": "PRIVACY_SILHOUETTE",
            "audio_alarm_enabled": False,
        },
    )
    assert ws_patch.status_code == 200
    assert ws_patch.json()["workspace_name"] == "Plant B Safety Hub"
    assert ws_patch.json()["default_privacy_mode"] == "PRIVACY_SILHOUETTE"
    assert ws_patch.json()["audio_alarm_enabled"] is False

    rot = client.post("/api/v1/workspace/rotate-key")
    assert rot.status_code == 200
    assert rot.json()["edge_api_key"].startswith("ergo_live_")
    assert rot.json()["edge_api_key"] != old_key


def test_cors_allowed_origins(saas_client):
    client, _ = saas_client
    for origin in (
        "http://localhost:5173",
        "http://127.0.0.1:8000",
        "https://ergoskeleton.thearinazs.my.id",
    ):
        resp = client.options(
            "/api/v1/health",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": "GET",
            },
        )
        assert resp.status_code == 200
        assert resp.headers.get("access-control-allow-origin") == origin
