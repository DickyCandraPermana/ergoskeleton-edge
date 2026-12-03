"""Automated FastAPI contract, ONNX latency & privacy guard tests for ErgoSkeleton."""

from __future__ import annotations

from fastapi.testclient import TestClient

from backend.main import app

client = TestClient(app)


def test_health_audit_and_samples():
    h = client.get("/api/v1/health")
    assert h.status_code == 200
    assert h.json()["privacy_mode"] == "ZERO_IMAGE_PERSISTENCE"

    a = client.get("/api/v1/audit")
    assert a.status_code == 200
    audit = a.json()
    assert audit["verdict"] in ("PASS", "CONDITIONAL")
    assert audit["urfd_benchmark"]["stgcn_roc_auc"] >= 0.85

    s = client.get("/api/v1/samples")
    assert s.status_code == 200
    assert len(s.json()) == 8


def test_playback_fall_vs_adl():
    samples = client.get("/api/v1/samples").json()
    fall_pbs = [
        client.get(f"/api/v1/samples/{s['clip_id']}").json()
        for s in samples
        if s["true_label"] == "fall"
    ]
    adl_pbs = [
        client.get(f"/api/v1/samples/{s['clip_id']}").json()
        for s in samples
        if s["true_label"] == "adl"
    ]

    assert all(pb["fall_alert_triggered"] is True for pb in fall_pbs)
    # At least 3 of 4 unseen ADL clips produce zero false fall alerts
    assert sum(1 for pb in adl_pbs if not pb["fall_alert_triggered"]) >= 3
    mean_fall_peak = sum(pb["peak_fall_prob"] for pb in fall_pbs) / len(fall_pbs)
    mean_adl_peak = sum(pb["peak_fall_prob"] for pb in adl_pbs) / len(adl_pbs)
    assert mean_fall_peak > mean_adl_peak


def test_infer_window_and_occlusion_fallback():
    samples = client.get("/api/v1/samples").json()
    adl_clip = next(s for s in samples if s["true_label"] == "adl")
    pb_adl = client.get(f"/api/v1/samples/{adl_clip['clip_id']}").json()
    frames_45 = [f["pts"] for f in pb_adl["frames"][:45]]

    # Simulate desk occlusion: knees & ankles visibility < 0.5 -> triggers RULA_DESK fallback
    vis_occluded = [0.99] * 11 + [0.2, 0.2, 0.1, 0.1, 0.1, 0.1]
    res = client.post("/api/v1/infer-window", json={"frames": frames_45, "vis": vis_occluded})
    assert res.status_code == 200
    data = res.json()
    assert data["inference_ms"] < 40.0
    assert data["kinematics"]["active_mode"] == "RULA_DESK"
    assert data["kinematics"]["occlusion_fallback_triggered"] is True
    assert data["kinematics"]["reba_score"] is None
    assert 1 <= data["kinematics"]["rula_score"] <= 7


def test_session_report():
    resp = client.post(
        "/api/v1/sessions/report",
        json={
            "workstation_mode": "RULA_DESK",
            "duration_sec": 120.0,
            "mean_neck_deg": 26.5,
            "mean_trunk_deg": 18.0,
            "mean_rula": 5.2,
            "high_risk_pct": 40.0,
            "fall_count": 0,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["recommendations"]) >= 2
