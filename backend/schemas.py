"""Pydantic v2 schemas for ErgoSkeleton 3D Telemetry & Privacy-First AI CCTV SaaS API."""

from __future__ import annotations

from typing import Any, Literal, Optional

from pydantic import BaseModel, Field

CameraSourceType = Literal[
    "WEBCAM",
    "VIDEO_FILE",
    "SCREEN_CAPTURE",
    "EDGE_NODE",
    "URFD_BENCHMARK",
]
PrivacyRenderMode = Literal[
    "PRIVACY_WIREFRAME",
    "PRIVACY_SILHOUETTE",
    "OPERATOR_LIVE",
]
CameraStatus = Literal["ONLINE", "STANDBY", "OFFLINE"]

IncidentEventType = Literal["FALL_DETECTED", "POSTURE_CRITICAL", "ZONE_BREACH"]
IncidentSeverity = Literal["CRITICAL", "WARNING"]
IncidentStatus = Literal["OPEN", "ACKNOWLEDGED", "RESOLVED"]

WebhookProvider = Literal["DISCORD", "SLACK", "TELEGRAM", "GENERIC"]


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
    camera_id: Optional[str] = None
    fall_threshold: Optional[float] = Field(default=None, ge=0.1, le=0.95)
    auto_log_incident: bool = False
    roi_breach: bool = False


class InferWindowResponse(BaseModel):
    privacy_mode: str
    fall_prob: float
    predicted_class: str
    post_fall_alert: bool
    inference_ms: float
    payload_bytes: int
    kinematics: KinematicsSummary
    incident_id: Optional[str] = None
    camera_id: Optional[str] = None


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


class SessionSummaryItem(BaseModel):
    session_id: str
    workstation_mode: str
    duration_sec: float
    mean_neck_deg: float
    mean_trunk_deg: float
    mean_rula: float
    high_risk_pct: float
    fall_count: int
    created_at: str


# ------------------------------------------------------------------
# Cameras
# ------------------------------------------------------------------
class CameraCreateRequest(BaseModel):
    camera_id: Optional[str] = Field(default=None, pattern=r"^[a-zA-Z0-9_-]{2,64}$")
    name: str = Field(..., min_length=1, max_length=120)
    location: str = Field(default="", max_length=160)
    source_type: CameraSourceType = "WEBCAM"
    privacy_mode: PrivacyRenderMode = "PRIVACY_WIREFRAME"
    fall_threshold: float = Field(default=0.55, ge=0.1, le=0.95)
    cooldown_sec: int = Field(default=15, ge=1, le=3600)
    status: CameraStatus = "STANDBY"
    roi_polygon: Optional[list[Any]] = None


class CameraUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    location: Optional[str] = Field(default=None, max_length=160)
    source_type: Optional[CameraSourceType] = None
    privacy_mode: Optional[PrivacyRenderMode] = None
    fall_threshold: Optional[float] = Field(default=None, ge=0.1, le=0.95)
    cooldown_sec: Optional[int] = Field(default=None, ge=1, le=3600)
    status: Optional[CameraStatus] = None
    roi_polygon: Optional[list[Any]] = None


class CameraHeartbeatRequest(BaseModel):
    status: CameraStatus = "ONLINE"
    increment_inferences: int = Field(default=0, ge=0, le=1000)


class CameraResponse(BaseModel):
    camera_id: str
    name: str
    location: str
    source_type: CameraSourceType
    privacy_mode: PrivacyRenderMode
    fall_threshold: float
    cooldown_sec: int
    status: CameraStatus
    roi_polygon: Optional[list[Any]] = None
    last_seen_at: Optional[str] = None
    total_inferences: int
    created_at: str


# ------------------------------------------------------------------
# Incidents
# ------------------------------------------------------------------
class IncidentCreateRequest(BaseModel):
    camera_id: str = Field(..., min_length=1, max_length=64)
    camera_name: Optional[str] = Field(default=None, max_length=120)
    location: Optional[str] = Field(default=None, max_length=160)
    event_type: IncidentEventType = "FALL_DETECTED"
    severity: IncidentSeverity = "CRITICAL"
    fall_prob: float = Field(default=0.0, ge=0.0, le=1.0)
    rula_score: int = Field(default=1, ge=1, le=7)
    trunk_deg: float = 0.0
    neck_deg: float = 0.0
    notes: str = ""
    skeleton_snapshot: Optional[list[list[float]]] = None


class IncidentUpdateRequest(BaseModel):
    status: Optional[IncidentStatus] = None
    notes: Optional[str] = Field(default=None, max_length=1000)


class IncidentSimulateRequest(BaseModel):
    camera_id: Optional[str] = None


class IncidentResponse(BaseModel):
    incident_id: str
    camera_id: str
    camera_name: str
    location: str
    event_type: IncidentEventType
    severity: IncidentSeverity
    fall_prob: float
    rula_score: int
    trunk_deg: float
    neck_deg: float
    status: IncidentStatus
    notes: str
    skeleton_snapshot: Optional[list[list[float]]] = None
    created_at: str
    updated_at: str


# ------------------------------------------------------------------
# Webhooks & Delivery Logs
# ------------------------------------------------------------------
class WebhookCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    provider: WebhookProvider = "GENERIC"
    target_url: str = Field(..., min_length=8, max_length=512)
    telegram_chat_id: Optional[str] = Field(default=None, max_length=64)
    enabled: bool = True
    events: list[str] = Field(default_factory=lambda: ["FALL_DETECTED"])


class WebhookUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    provider: Optional[WebhookProvider] = None
    target_url: Optional[str] = Field(default=None, min_length=8, max_length=512)
    telegram_chat_id: Optional[str] = Field(default=None, max_length=64)
    enabled: Optional[bool] = None
    events: Optional[list[str]] = None


class WebhookResponse(BaseModel):
    webhook_id: str
    name: str
    provider: WebhookProvider
    target_url: str
    telegram_chat_id: Optional[str] = None
    enabled: bool
    events: list[str]
    created_at: str


class WebhookLogResponse(BaseModel):
    log_id: str
    webhook_id: str
    incident_id: Optional[str] = None
    status_code: Optional[int] = None
    success: bool
    response_preview: str
    created_at: str


# ------------------------------------------------------------------
# Analytics & Workspace
# ------------------------------------------------------------------
class AnalyticsOverviewResponse(BaseModel):
    cameras_total: int
    cameras_online: int
    incidents_total: int
    incidents_open: int
    incidents_critical: int
    incidents_resolved: int
    sessions_count: int
    mean_rula: float
    avg_onnx_latency_ms: float
    estimated_video_bandwidth_saved_mb: float
    privacy_mode: str = "ZERO_IMAGE_PERSISTENCE"


class WorkspaceSettingsResponse(BaseModel):
    id: int
    workspace_name: str
    operator_name: str
    default_privacy_mode: PrivacyRenderMode
    default_fall_threshold: float
    audio_alarm_enabled: bool
    browser_notifications_enabled: bool
    edge_api_key: str
    updated_at: str


class WorkspaceSettingsUpdateRequest(BaseModel):
    workspace_name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    operator_name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    default_privacy_mode: Optional[PrivacyRenderMode] = None
    default_fall_threshold: Optional[float] = Field(default=None, ge=0.1, le=0.95)
    audio_alarm_enabled: Optional[bool] = None
    browser_notifications_enabled: Optional[bool] = None
