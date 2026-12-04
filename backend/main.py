"""FastAPI telemetry & Privacy-First AI CCTV SaaS service for ErgoSkeleton 3D Pose Edge AI."""

from __future__ import annotations

import csv
import io
import os
import sqlite3
import uuid
from collections import deque
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import BackgroundTasks, Body, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

from backend.inference import ErgoSkeletonEngine
from backend.schemas import (
    AnalyticsOverviewResponse,
    CameraCreateRequest,
    CameraHeartbeatRequest,
    CameraResponse,
    CameraUpdateRequest,
    HealthResponse,
    IncidentCreateRequest,
    IncidentResponse,
    IncidentSimulateRequest,
    IncidentUpdateRequest,
    InferWindowRequest,
    InferWindowResponse,
    SampleClipSummary,
    SamplePlaybackResponse,
    SessionReportRequest,
    SessionReportResponse,
    SessionSummaryItem,
    WebhookCreateRequest,
    WebhookLogResponse,
    WebhookResponse,
    WebhookUpdateRequest,
    WorkspaceSettingsResponse,
    WorkspaceSettingsUpdateRequest,
)
from backend.storage import ErgoStorage, default_db_path
from backend.webhooks import (
    SSRFValidationError,
    dispatch_incident_webhooks,
    dispatch_webhook,
    validate_webhook_url,
)

ROOT_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = ROOT_DIR / "models"
SAMPLES_DIR = ROOT_DIR / "data" / "samples"
_INITIAL_DB_PATH = default_db_path()
DB_PATH = _INITIAL_DB_PATH
FRONTEND_DIST = (ROOT_DIR / "frontend" / "dist").resolve()

app = FastAPI(
    title="ErgoSkeleton 3D Edge AI API",
    description="Privacy-First AI CCTV SaaS: 3D Pose Skeleton Graph, RULA/REBA Kinematics & ST-GCN ONNX Fall Detection",
    version="0.2.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:5175",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:5175",
        "http://127.0.0.1:8000",
        "https://ergoskeleton.thearinazs.my.id",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_engine: Optional[ErgoSkeletonEngine] = None
_storage: Optional[ErgoStorage] = None
_latency_samples: deque[float] = deque(maxlen=200)


def get_engine() -> ErgoSkeletonEngine:
    global _engine
    if _engine is None:
        if not (MODELS_DIR / "ergoskeleton_stgcn.onnx").exists():
            raise HTTPException(
                status_code=503,
                detail="ST-GCN ONNX missing. Run pipelines/train_and_audit_stgcn.py.",
            )
        _engine = ErgoSkeletonEngine(MODELS_DIR, SAMPLES_DIR)
    return _engine


def _active_db_path() -> Path:
    if DB_PATH != _INITIAL_DB_PATH:
        return Path(DB_PATH)
    env_val = os.environ.get("ERGO_DB_PATH")
    if env_val:
        return Path(env_val)
    return Path(DB_PATH)


def get_storage() -> ErgoStorage:
    global _storage
    target = _active_db_path()
    if _storage is None or _storage.db_path != target:
        _storage = ErgoStorage(target)
    return _storage


# ------------------------------------------------------------------
# Core Health, Audit, Samples, Inference & K3 Session Reports
# ------------------------------------------------------------------
@app.get("/api/v1/health", response_model=HealthResponse)
def health() -> HealthResponse:
    eng = get_engine()
    audit = eng.get_audit_report()
    return HealthResponse(
        status="ok",
        privacy_mode="ZERO_IMAGE_PERSISTENCE",
        onnx_model=str(eng.onnx_path.relative_to(ROOT_DIR)),
        audit_verdict=audit["verdict"],
    )


@app.get("/api/v1/audit")
def audit() -> dict:
    return get_engine().get_audit_report()


@app.get("/api/v1/samples", response_model=list[SampleClipSummary])
def samples() -> list[SampleClipSummary]:
    return get_engine().get_samples()


@app.get("/api/v1/samples/{clip_id}", response_model=SamplePlaybackResponse)
def sample_playback(clip_id: str) -> SamplePlaybackResponse:
    res = get_engine().get_sample_playback(clip_id)
    if res is None:
        raise HTTPException(status_code=404, detail=f"Skeleton clip '{clip_id}' not found.")
    return res


@app.post("/api/v1/infer-window", response_model=InferWindowResponse)
def infer_window(
    payload: InferWindowRequest,
    background_tasks: BackgroundTasks,
) -> InferWindowResponse:
    storage = get_storage()
    camera = storage.get_camera(payload.camera_id) if payload.camera_id else None

    threshold = 0.55
    if payload.fall_threshold is not None:
        threshold = payload.fall_threshold
    elif camera is not None:
        threshold = float(camera["fall_threshold"])

    res = get_engine().infer_window(
        payload.frames,
        vis=payload.vis,
        fall_threshold=threshold,
    )
    _latency_samples.append(res.inference_ms)
    res.camera_id = payload.camera_id

    if camera is not None:
        storage.record_camera_heartbeat(
            camera["camera_id"],
            status="ONLINE",
            increment_inferences=1,
        )

    if payload.auto_log_incident and (res.post_fall_alert or payload.roi_breach):
        cam_id = payload.camera_id or "cam_ad_hoc"
        cam_name = camera["name"] if camera is not None else cam_id
        cam_loc = camera["location"] if camera is not None else "Live Edge Stream"
        cooldown = int(camera["cooldown_sec"]) if camera is not None else 15

        if not storage.is_camera_in_cooldown(cam_id, cooldown):
            event_type = "FALL_DETECTED" if res.post_fall_alert else "ZONE_BREACH"
            severity = "CRITICAL" if res.post_fall_alert else "WARNING"
            latest_pts = payload.frames[-1]
            incident = storage.create_incident(
                camera_id=cam_id,
                camera_name=cam_name,
                location=cam_loc,
                event_type=event_type,
                severity=severity,
                fall_prob=res.fall_prob,
                rula_score=res.kinematics.rula_score,
                trunk_deg=res.kinematics.trunk_flexion_deg,
                neck_deg=res.kinematics.neck_flexion_deg,
                status="OPEN",
                notes="Auto-logged by ST-GCN edge pipeline." if res.post_fall_alert else "ROI danger zone breach detected.",
                skeleton_snapshot=latest_pts,
            )
            res.incident_id = incident["incident_id"]
            background_tasks.add_task(dispatch_incident_webhooks, storage, incident)

    return res


@app.post("/api/v1/sessions/report", response_model=SessionReportResponse)
def session_report(payload: SessionReportRequest) -> SessionReportResponse:
    sid = f"ses_{uuid.uuid4().hex[:8]}"
    get_storage().save_session(
        session_id=sid,
        workstation_mode=payload.workstation_mode,
        duration_sec=payload.duration_sec,
        mean_neck_deg=payload.mean_neck_deg,
        mean_trunk_deg=payload.mean_trunk_deg,
        mean_rula=payload.mean_rula,
        high_risk_pct=payload.high_risk_pct,
        fall_count=payload.fall_count,
    )

    recs: list[str] = []
    if payload.mean_neck_deg > 20.0:
        recs.append(
            f"Rata-rata fleksi leher mencapai {payload.mean_neck_deg:.1f}° (>20°). Tinggikan posisi monitor sejajar mata untuk menekan risiko tech-neck."
        )
    if payload.mean_trunk_deg > 22.0:
        recs.append(
            f"Kemiringan punggung rata-rata {payload.mean_trunk_deg:.1f}°. Gunakan sandaran lumbal dan atur jarak kursi agar torso tetap tegak (<15°)."
        )
    if payload.high_risk_pct >= 25.0:
        recs.append(
            f"Paparan postur risiko tinggi mencapai {payload.high_risk_pct:.0f}% durasi sesi. Terapkan jeda mikro peregangan 2 menit tiap 30 menit kerja."
        )
    if payload.fall_count > 0:
        recs.append(
            f"Terdeteksi {payload.fall_count} insiden jatuh pada sesi ini. Evaluasi area lantai kerja dan pastikan sistem alarm darurat aktif."
        )
    if not recs:
        recs.append("Postur ergonomi berada pada rentang aman. Pertahankan posisi layar dan tinggi kursi saat ini.")

    grade = "Perlu Perbaikan Segera" if payload.mean_rula >= 5.0 or payload.fall_count > 0 else ("Waspada Ringan" if payload.mean_rula >= 3.0 else "Ergonomis Baik")

    return SessionReportResponse(
        session_id=sid,
        workstation_mode=payload.workstation_mode,
        duration_sec=payload.duration_sec,
        overall_grade=grade,
        recommendations=recs,
    )


@app.get("/api/v1/sessions", response_model=list[SessionSummaryItem])
def list_sessions(limit: int = Query(default=100, ge=1, le=500)) -> list[SessionSummaryItem]:
    rows = get_storage().list_sessions(limit=limit)
    return [SessionSummaryItem(**r) for r in rows]


# ------------------------------------------------------------------
# CCTV Cameras
# ------------------------------------------------------------------
@app.get("/api/v1/cameras", response_model=list[CameraResponse])
def list_cameras() -> list[CameraResponse]:
    return [CameraResponse(**c) for c in get_storage().list_cameras()]


@app.post("/api/v1/cameras", response_model=CameraResponse, status_code=201)
def create_camera(payload: CameraCreateRequest) -> CameraResponse:
    storage = get_storage()
    try:
        cam = storage.create_camera(
            camera_id=payload.camera_id,
            name=payload.name,
            location=payload.location,
            source_type=payload.source_type,
            privacy_mode=payload.privacy_mode,
            fall_threshold=payload.fall_threshold,
            cooldown_sec=payload.cooldown_sec,
            status=payload.status,
            roi_polygon=payload.roi_polygon,
        )
    except sqlite3.IntegrityError as exc:
        raise HTTPException(
            status_code=409,
            detail=f"Camera '{payload.camera_id}' already exists.",
        ) from exc
    return CameraResponse(**cam)


@app.patch("/api/v1/cameras/{camera_id}", response_model=CameraResponse)
def update_camera(camera_id: str, payload: CameraUpdateRequest) -> CameraResponse:
    updates = payload.model_dump(exclude_unset=True)
    cam = get_storage().update_camera(camera_id, updates)
    if cam is None:
        raise HTTPException(status_code=404, detail=f"Camera '{camera_id}' not found.")
    return CameraResponse(**cam)


@app.delete("/api/v1/cameras/{camera_id}")
def delete_camera(camera_id: str) -> dict:
    deleted = get_storage().delete_camera(camera_id)
    if not deleted:
        raise HTTPException(status_code=404, detail=f"Camera '{camera_id}' not found.")
    return {"deleted": True, "camera_id": camera_id}


@app.post("/api/v1/cameras/{camera_id}/heartbeat", response_model=CameraResponse)
def camera_heartbeat(
    camera_id: str,
    payload: Optional[CameraHeartbeatRequest] = Body(default=None),
) -> CameraResponse:
    req = payload or CameraHeartbeatRequest()
    cam = get_storage().record_camera_heartbeat(
        camera_id,
        status=req.status,
        increment_inferences=req.increment_inferences,
    )
    if cam is None:
        raise HTTPException(status_code=404, detail=f"Camera '{camera_id}' not found.")
    return CameraResponse(**cam)


# ------------------------------------------------------------------
# Incidents & CSV Export & Fall Simulation
# ------------------------------------------------------------------
@app.get("/api/v1/incidents", response_model=list[IncidentResponse])
def list_incidents(
    status: Optional[str] = None,
    severity: Optional[str] = None,
    camera_id: Optional[str] = None,
    event_type: Optional[str] = None,
    limit: int = Query(default=200, ge=1, le=500),
) -> list[IncidentResponse]:
    rows = get_storage().list_incidents(
        status=status,
        severity=severity,
        camera_id=camera_id,
        event_type=event_type,
        limit=limit,
    )
    return [IncidentResponse(**r) for r in rows]


@app.post("/api/v1/incidents", response_model=IncidentResponse, status_code=201)
def create_incident(
    payload: IncidentCreateRequest,
    background_tasks: BackgroundTasks,
) -> IncidentResponse:
    storage = get_storage()
    cam = storage.get_camera(payload.camera_id)
    camera_name = payload.camera_name or (cam["name"] if cam else payload.camera_id)
    location = payload.location if payload.location is not None else (cam["location"] if cam else "")
    incident = storage.create_incident(
        camera_id=payload.camera_id,
        camera_name=camera_name,
        location=location,
        event_type=payload.event_type,
        severity=payload.severity,
        fall_prob=payload.fall_prob,
        rula_score=payload.rula_score,
        trunk_deg=payload.trunk_deg,
        neck_deg=payload.neck_deg,
        notes=payload.notes,
        skeleton_snapshot=payload.skeleton_snapshot,
    )
    background_tasks.add_task(dispatch_incident_webhooks, storage, incident)
    return IncidentResponse(**incident)


@app.get("/api/v1/incidents/export.csv")
def export_incidents_csv(
    status: Optional[str] = None,
    severity: Optional[str] = None,
    camera_id: Optional[str] = None,
) -> StreamingResponse:
    rows = get_storage().list_incidents(
        status=status,
        severity=severity,
        camera_id=camera_id,
        limit=5000,
    )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "incident_id",
            "camera_id",
            "camera_name",
            "location",
            "event_type",
            "severity",
            "fall_prob",
            "rula_score",
            "trunk_deg",
            "neck_deg",
            "status",
            "notes",
            "created_at",
            "updated_at",
        ]
    )
    for r in rows:
        writer.writerow(
            [
                r["incident_id"],
                r["camera_id"],
                r["camera_name"],
                r["location"],
                r["event_type"],
                r["severity"],
                r["fall_prob"],
                r["rula_score"],
                r["trunk_deg"],
                r["neck_deg"],
                r["status"],
                r["notes"],
                r["created_at"],
                r["updated_at"],
            ]
        )
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="ergoskeleton_incidents.csv"'},
    )


@app.post("/api/v1/incidents/simulate", response_model=IncidentResponse, status_code=201)
def simulate_fall_incident(
    background_tasks: BackgroundTasks,
    payload: Optional[IncidentSimulateRequest] = Body(default=None),
) -> IncidentResponse:
    storage = get_storage()
    eng = get_engine()

    cam = None
    if payload and payload.camera_id:
        cam = storage.get_camera(payload.camera_id)
        if cam is None:
            raise HTTPException(
                status_code=404,
                detail=f"Camera '{payload.camera_id}' not found.",
            )
    else:
        cams = storage.list_cameras()
        cam = cams[0] if cams else None

    cam_id = cam["camera_id"] if cam else "cam_lobby_01"
    cam_name = cam["name"] if cam else "Lobby Entrance CCTV-01"
    cam_loc = cam["location"] if cam else "Main Lobby — Ground Floor"

    fall_clips = [s for s in eng.get_samples() if s.true_label == "fall"]
    if not fall_clips:
        raise HTTPException(status_code=500, detail="No URFD fall reference clips available.")

    pb = eng.get_sample_playback(fall_clips[0].clip_id)
    if pb is None or not pb.frames:
        raise HTTPException(status_code=500, detail="Unable to load URFD fall playback frame.")

    peak_frame = max(pb.frames, key=lambda f: f.fall_prob)
    incident = storage.create_incident(
        camera_id=cam_id,
        camera_name=cam_name,
        location=cam_loc,
        event_type="FALL_DETECTED",
        severity="CRITICAL",
        fall_prob=peak_frame.fall_prob,
        rula_score=peak_frame.kinematics.rula_score,
        trunk_deg=peak_frame.kinematics.trunk_flexion_deg,
        neck_deg=peak_frame.kinematics.neck_flexion_deg,
        status="OPEN",
        notes=f"Simulated fall alert from {pb.display_name} (frame #{peak_frame.frame_idx}).",
        skeleton_snapshot=peak_frame.pts,
    )
    background_tasks.add_task(dispatch_incident_webhooks, storage, incident)
    return IncidentResponse(**incident)


@app.get("/api/v1/incidents/{incident_id}", response_model=IncidentResponse)
def get_incident(incident_id: str) -> IncidentResponse:
    inc = get_storage().get_incident(incident_id)
    if inc is None:
        raise HTTPException(status_code=404, detail=f"Incident '{incident_id}' not found.")
    return IncidentResponse(**inc)


@app.patch("/api/v1/incidents/{incident_id}", response_model=IncidentResponse)
def update_incident(incident_id: str, payload: IncidentUpdateRequest) -> IncidentResponse:
    updates = payload.model_dump(exclude_unset=True)
    inc = get_storage().update_incident(incident_id, updates)
    if inc is None:
        raise HTTPException(status_code=404, detail=f"Incident '{incident_id}' not found.")
    return IncidentResponse(**inc)


@app.delete("/api/v1/incidents/{incident_id}")
def delete_incident(incident_id: str) -> dict:
    deleted = get_storage().delete_incident(incident_id)
    if not deleted:
        raise HTTPException(status_code=404, detail=f"Incident '{incident_id}' not found.")
    return {"deleted": True, "incident_id": incident_id}


# ------------------------------------------------------------------
# Outbound Webhooks & Delivery Logs (SSRF-Guarded)
# ------------------------------------------------------------------
@app.get("/api/v1/webhooks", response_model=list[WebhookResponse])
def list_webhooks() -> list[WebhookResponse]:
    return [WebhookResponse(**w) for w in get_storage().list_webhooks()]


@app.get("/api/v1/webhooks/logs", response_model=list[WebhookLogResponse])
def list_webhook_logs(
    webhook_id: Optional[str] = None,
    limit: int = Query(default=50, ge=1, le=200),
) -> list[WebhookLogResponse]:
    rows = get_storage().list_webhook_logs(webhook_id=webhook_id, limit=limit)
    return [WebhookLogResponse(**r) for r in rows]


@app.post("/api/v1/webhooks", response_model=WebhookResponse, status_code=201)
def create_webhook(payload: WebhookCreateRequest) -> WebhookResponse:
    try:
        validated_url = validate_webhook_url(payload.target_url)
    except SSRFValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    wh = get_storage().create_webhook(
        name=payload.name,
        provider=payload.provider,
        target_url=validated_url,
        telegram_chat_id=payload.telegram_chat_id,
        enabled=payload.enabled,
        events=payload.events,
    )
    return WebhookResponse(**wh)


@app.patch("/api/v1/webhooks/{webhook_id}", response_model=WebhookResponse)
def update_webhook(webhook_id: str, payload: WebhookUpdateRequest) -> WebhookResponse:
    updates = payload.model_dump(exclude_unset=True)
    if "target_url" in updates and updates["target_url"] is not None:
        try:
            updates["target_url"] = validate_webhook_url(updates["target_url"])
        except SSRFValidationError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    wh = get_storage().update_webhook(webhook_id, updates)
    if wh is None:
        raise HTTPException(status_code=404, detail=f"Webhook '{webhook_id}' not found.")
    return WebhookResponse(**wh)


@app.delete("/api/v1/webhooks/{webhook_id}")
def delete_webhook(webhook_id: str) -> dict:
    deleted = get_storage().delete_webhook(webhook_id)
    if not deleted:
        raise HTTPException(status_code=404, detail=f"Webhook '{webhook_id}' not found.")
    return {"deleted": True, "webhook_id": webhook_id}


@app.post("/api/v1/webhooks/{webhook_id}/test", response_model=WebhookLogResponse)
def test_webhook(webhook_id: str) -> WebhookLogResponse:
    storage = get_storage()
    wh = storage.get_webhook(webhook_id)
    if wh is None:
        raise HTTPException(status_code=404, detail=f"Webhook '{webhook_id}' not found.")

    test_incident = {
        "incident_id": "inc_test_ping",
        "camera_id": "cam_test_01",
        "camera_name": "ErgoSkeleton Test Probe",
        "location": "Verification Console",
        "event_type": "FALL_DETECTED",
        "severity": "WARNING",
        "fall_prob": 0.91,
        "rula_score": 6,
        "trunk_deg": 44.2,
        "neck_deg": 28.5,
        "status": "OPEN",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    log_row = dispatch_webhook(storage, wh, test_incident, incident_id=None)
    return WebhookLogResponse(**log_row)


# ------------------------------------------------------------------
# Analytics Overview & Workspace Settings
# ------------------------------------------------------------------
@app.get("/api/v1/analytics/overview", response_model=AnalyticsOverviewResponse)
def analytics_overview() -> AnalyticsOverviewResponse:
    agg = get_storage().get_analytics_aggregates()
    if _latency_samples:
        avg_ms = round(sum(_latency_samples) / len(_latency_samples), 2)
    else:
        audit_data = get_engine().get_audit_report()
        avg_ms = float(audit_data.get("vps_suitability", {}).get("cpu_median_ms", 1.06))
    return AnalyticsOverviewResponse(
        **agg,
        avg_onnx_latency_ms=avg_ms,
        privacy_mode="ZERO_IMAGE_PERSISTENCE",
    )


@app.get("/api/v1/workspace", response_model=WorkspaceSettingsResponse)
def get_workspace() -> WorkspaceSettingsResponse:
    return WorkspaceSettingsResponse(**get_storage().get_workspace_settings())


@app.patch("/api/v1/workspace", response_model=WorkspaceSettingsResponse)
def update_workspace(payload: WorkspaceSettingsUpdateRequest) -> WorkspaceSettingsResponse:
    updates = payload.model_dump(exclude_unset=True)
    return WorkspaceSettingsResponse(**get_storage().update_workspace_settings(updates))


@app.post("/api/v1/workspace/rotate-key", response_model=WorkspaceSettingsResponse)
def rotate_workspace_key() -> WorkspaceSettingsResponse:
    return WorkspaceSettingsResponse(**get_storage().rotate_edge_api_key())


# ------------------------------------------------------------------
# SPA Catch-All (must stay last)
# ------------------------------------------------------------------
if (FRONTEND_DIST / "index.html").is_file():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="frontend-assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found.")
        if full_path:
            candidate = (FRONTEND_DIST / full_path).resolve()
            if candidate.is_relative_to(FRONTEND_DIST) and candidate.is_file():
                return FileResponse(candidate)
        return FileResponse(FRONTEND_DIST / "index.html")
