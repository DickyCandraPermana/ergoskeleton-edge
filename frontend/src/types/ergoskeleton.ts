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

export interface InferWindowResponse {
  privacy_mode: string;
  fall_prob: number;
  predicted_class: string;
  post_fall_alert: boolean;
  inference_ms: number;
  payload_bytes: number;
  kinematics: KinematicsSummary;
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

export interface SessionReportResponse {
  session_id: string;
  workstation_mode: string;
  duration_sec: number;
  overall_grade: string;
  recommendations: string[];
}
