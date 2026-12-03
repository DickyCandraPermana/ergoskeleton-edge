"""Pydantic v2 schemas for ErgoSkeleton 3D Telemetry API."""

from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: str
    privacy_mode: str
    onnx_model: str
    audit_verdict: str


class SampleClipSummary(BaseModel):
    clip_id: str
    true_label: Literal["fall", "adl"]
    display_name: str
    fps: float
    n_frames: int


class KinematicsSummary(BaseModel):
    active_mode: Literal["RULA_DESK", "REBA_FULLBODY"]
    occlusion_fallback_triggered: bool
    neck_flexion_deg: float
    trunk_flexion_deg: float
    upper_arm_deg: float
    knee_flexion_deg: Optional[float] = None
    shoulder_asym_deg: float
    rula_score: int
    reba_score: Optional[int] = None
    action_level: str
    joint_strain: list[float]


class PlaybackFrame(BaseModel):
    frame_idx: int
    pts: list[list[float]]
    kinematics: KinematicsSummary
    fall_prob: float
    predicted_class: str
    post_fall_alert: bool


class SamplePlaybackResponse(BaseModel):
    clip_id: str
    true_label: Literal["fall", "adl"]
    display_name: str
    fps: float
    n_frames: int
    peak_fall_prob: float
    max_rula_score: int
    fall_alert_triggered: bool
    bone_edges: list[list[int]]
    joint_names: list[str]
    frames: list[PlaybackFrame]


class InferWindowRequest(BaseModel):
    frames: list[list[list[float]]] = Field(..., min_length=10, max_length=60)
    vis: Optional[list[float]] = None


class InferWindowResponse(BaseModel):
    privacy_mode: str
    fall_prob: float
    predicted_class: str
    post_fall_alert: bool
    inference_ms: float
    payload_bytes: int
    kinematics: KinematicsSummary


class SessionReportRequest(BaseModel):
    workstation_mode: Literal["RULA_DESK", "REBA_FULLBODY"] = "RULA_DESK"
    duration_sec: float = Field(ge=1.0)
    mean_neck_deg: float
    mean_trunk_deg: float
    mean_rula: float
    high_risk_pct: float
    fall_count: int = 0


class SessionReportResponse(BaseModel):
    session_id: str
    workstation_mode: str
    duration_sec: float
    overall_grade: str
    recommendations: list[str]
