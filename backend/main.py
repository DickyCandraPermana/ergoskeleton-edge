"""FastAPI telemetry service for ErgoSkeleton 3D Pose Edge AI."""

from __future__ import annotations

import uuid
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from backend.inference import ErgoSkeletonEngine
from backend.schemas import (
    HealthResponse,
    InferWindowRequest,
    InferWindowResponse,
    SampleClipSummary,
    SamplePlaybackResponse,
    SessionReportRequest,
    SessionReportResponse,
)
from backend.storage import ErgoStorage

ROOT_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = ROOT_DIR / "models"
SAMPLES_DIR = ROOT_DIR / "data" / "samples"
DB_PATH = ROOT_DIR / "data" / "ergoskeleton.db"
FRONTEND_DIST = (ROOT_DIR / "frontend" / "dist").resolve()

app = FastAPI(
    title="ErgoSkeleton 3D Edge AI API",
    description="Privacy-First 3D Pose Skeleton Graph, RULA/REBA Kinematics & ST-GCN ONNX Fall Detection",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:5175",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:5175",
        "https://ergoskeleton.thearinazs.my.id",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_engine: Optional[ErgoSkeletonEngine] = None
_storage: Optional[ErgoStorage] = None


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


def get_storage() -> ErgoStorage:
    global _storage
    if _storage is None:
        _storage = ErgoStorage(DB_PATH)
    return _storage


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
def infer_window(payload: InferWindowRequest) -> InferWindowResponse:
    return get_engine().infer_window(payload.frames, vis=payload.vis)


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
