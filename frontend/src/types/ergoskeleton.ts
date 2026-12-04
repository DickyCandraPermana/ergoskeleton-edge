export type CameraSourceType =
  | "WEBCAM"
  | "VIDEO_FILE"
  | "SCREEN_CAPTURE"
  | "EDGE_NODE"
  | "URFD_BENCHMARK";

export type PrivacyRenderMode =
  | "PRIVACY_WIREFRAME"
  | "PRIVACY_SILHOUETTE"
  | "OPERATOR_LIVE";

export type CameraStatus = "ONLINE" | "STANDBY" | "OFFLINE";

export type IncidentEventType = "FALL_DETECTED" | "POSTURE_CRITICAL" | "ZONE_BREACH";
export type IncidentSeverity = "CRITICAL" | "WARNING";
export type IncidentStatus = "OPEN" | "ACKNOWLEDGED" | "RESOLVED";

export type WebhookProvider = "DISCORD" | "SLACK" | "TELEGRAM" | "GENERIC";

export interface HealthResponse {
  status: string;
  privacy_mode: string;
  onnx_model: string;
  audit_verdict: string;
}

export interface SampleClipSummary {
  clip_id: string;
  true_label: "fall" | "adl";
  display_name: string;
  fps: number;
  n_frames: number;
}

export interface KinematicsSummary {
  active_mode: "RULA_DESK" | "REBA_FULLBODY";
  occlusion_fallback_triggered: boolean;
  neck_flexion_deg: number;
  trunk_flexion_deg: number;
  upper_arm_deg: number;
  knee_flexion_deg: number | null;
  shoulder_asym_deg: number;
  rula_score: number;
  reba_score: number | null;
  action_level: string;
  joint_strain: number[];
}

export interface PlaybackFrame {
  frame_idx: number;
  pts: number[][];
  kinematics: KinematicsSummary;
  fall_prob: number;
  predicted_class: string;
  post_fall_alert: boolean;
}

export interface SamplePlaybackResponse {
  clip_id: string;
  true_label: "fall" | "adl";
  display_name: string;
  fps: number;
  n_frames: number;
  peak_fall_prob: number;
  max_rula_score: number;
  fall_alert_triggered: boolean;
  bone_edges: number[][];
  joint_names: string[];
  frames: PlaybackFrame[];
}

export interface InferWindowRequest {
  frames: number[][][];
  vis?: number[] | null;
  camera_id?: string | null;
  fall_threshold?: number | null;
  auto_log_incident?: boolean;
  roi_breach?: boolean;
}

export interface InferWindowResponse {
  privacy_mode: string;
  fall_prob: number;
  predicted_class: string;
  post_fall_alert: boolean;
  inference_ms: number;
  payload_bytes: number;
  kinematics: KinematicsSummary;
  incident_id?: string | null;
  camera_id?: string | null;
}

export interface AuditReport {
  topic: string;
  verdict: "PASS" | "CONDITIONAL" | "FAIL";
  passed_checks: string;
  checks: Record<string, boolean>;
  urfd_benchmark: {
    n_train_windows: number;
    n_test_windows: number;
    stgcn_roc_auc: number;
    stgcn_f1_raw: number;
    stgcn_fpr_adl_raw: number;
    stgcn_gated_f1: number;
    stgcn_gated_fpr_adl: number;
    kinematic_baseline_roc_auc: number;
    kinematic_baseline_f1: number;
    unseen_holdout_clips_accuracy: string;
  };
  vps_suitability: {
    runtime_stack: string;
    onnx_size_kb: number;
    cpu_median_ms: number;
    cpu_p95_ms: number;
    estimated_container_ram_mb: string;
    verdict_note: string;
  };
}

export interface SessionReportRequest {
  workstation_mode: "RULA_DESK" | "REBA_FULLBODY";
  duration_sec: number;
  mean_neck_deg: number;
  mean_trunk_deg: number;
  mean_rula: number;
  high_risk_pct: number;
  fall_count: number;
}

export interface SessionReportResponse {
  session_id: string;
  workstation_mode: string;
  duration_sec: number;
  overall_grade: string;
  recommendations: string[];
}

export interface SessionSummaryItem {
  session_id: string;
  workstation_mode: string;
  duration_sec: number;
  mean_neck_deg: number;
  mean_trunk_deg: number;
  mean_rula: number;
  high_risk_pct: number;
  fall_count: intOrNumber;
  created_at: string;
}

type intOrNumber = number;

export interface CameraNode {
  camera_id: string;
  name: string;
  location: string;
  source_type: CameraSourceType;
  privacy_mode: PrivacyRenderMode;
  fall_threshold: number;
  cooldown_sec: number;
  status: CameraStatus;
  roi_polygon: [number, number][] | null;
  last_seen_at: string | null;
  total_inferences: number;
  created_at: string;
}

export interface CameraCreatePayload {
  camera_id?: string;
  name: string;
  location?: string;
  source_type: CameraSourceType;
  privacy_mode: PrivacyRenderMode;
  fall_threshold?: number;
  cooldown_sec?: number;
  status?: CameraStatus;
  roi_polygon?: [number, number][] | null;
}

export interface CameraUpdatePayload {
  name?: string;
  location?: string;
  source_type?: CameraSourceType;
  privacy_mode?: PrivacyRenderMode;
  fall_threshold?: number;
  cooldown_sec?: number;
  status?: CameraStatus;
  roi_polygon?: [number, number][] | null;
}

export interface IncidentItem {
  incident_id: string;
  camera_id: string;
  camera_name: string;
  location: string;
  event_type: IncidentEventType;
  severity: IncidentSeverity;
  fall_prob: number;
  rula_score: number;
  trunk_deg: number;
  neck_deg: number;
  status: IncidentStatus;
  notes: string;
  skeleton_snapshot: number[][] | null;
  created_at: string;
  updated_at: string;
}

export interface WebhookItem {
  webhook_id: string;
  name: string;
  provider: WebhookProvider;
  target_url: string;
  telegram_chat_id: string | null;
  enabled: boolean;
  events: string[];
  created_at: string;
}

export interface WebhookCreatePayload {
  name: string;
  provider: WebhookProvider;
  target_url: string;
  telegram_chat_id?: string | null;
  enabled?: boolean;
  events?: string[];
}

export interface WebhookUpdatePayload {
  name?: string;
  provider?: WebhookProvider;
  target_url?: string;
  telegram_chat_id?: string | null;
  enabled?: boolean;
  events?: string[];
}

export interface WebhookLogItem {
  log_id: string;
  webhook_id: string;
  incident_id: string | null;
  status_code: number | null;
  success: boolean;
  response_preview: string;
  created_at: string;
}

export interface AnalyticsOverview {
  cameras_total: number;
  cameras_online: number;
  incidents_total: number;
  incidents_open: number;
  incidents_critical: number;
  incidents_resolved: number;
  sessions_count: number;
  mean_rula: number;
  avg_onnx_latency_ms: number;
  estimated_video_bandwidth_saved_mb: number;
  privacy_mode: string;
}

export interface WorkspaceSettings {
  id: number;
  workspace_name: string;
  operator_name: string;
  default_privacy_mode: PrivacyRenderMode;
  default_fall_threshold: number;
  audio_alarm_enabled: boolean;
  browser_notifications_enabled: boolean;
  edge_api_key: string;
  updated_at: string;
}

export interface WorkspaceSettingsUpdatePayload {
  workspace_name?: string;
  operator_name?: string;
  default_privacy_mode?: PrivacyRenderMode;
  default_fall_threshold?: number;
  audio_alarm_enabled?: boolean;
  browser_notifications_enabled?: boolean;
}
