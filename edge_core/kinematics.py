"""3D Biomechanical Skeleton Graph, One-Euro Filter, RULA/REBA Kinematics & ST-GCN Window Builder."""

from __future__ import annotations

import math
from typing import Optional

import numpy as np

# 17 core joints extracted from MediaPipe BlazePose 33 World Landmarks
JOINTS_17: list[int] = [0, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30]

JOINT_NAMES: list[str] = [
    "nose",
    "left_ear",
    "right_ear",
    "left_shoulder",
    "right_shoulder",
    "left_elbow",
    "right_elbow",
    "left_wrist",
    "right_wrist",
    "left_hip",
    "right_hip",
    "left_knee",
    "right_knee",
    "left_ankle",
    "right_ankle",
    "left_heel",
    "right_heel",
]

BONE_EDGES: list[tuple[int, int]] = [
    (0, 1),
    (0, 2),
    (1, 3),
    (2, 4),
    (3, 4),
    (3, 5),
    (5, 7),
    (4, 6),
    (6, 8),
    (3, 9),
    (4, 10),
    (9, 10),
    (9, 11),
    (11, 13),
    (13, 15),
    (10, 12),
    (12, 14),
    (14, 16),
]

T_WINDOW = 45


class OneEuroFilter:
    """Adaptive velocity cutoff smoother to suppress static jitter without lagging fast falls."""

    def __init__(
        self,
        freq: float = 30.0,
        min_cutoff: float = 1.2,
        beta: float = 0.08,
        d_cutoff: float = 1.0,
    ):
        self.freq = freq
        self.min_cutoff = min_cutoff
        self.beta = beta
        self.d_cutoff = d_cutoff
        self.x_prev: Optional[np.ndarray] = None
        self.dx_prev: Optional[np.ndarray] = None

    def _alpha(self, cutoff: np.ndarray | float) -> np.ndarray | float:
        te = 1.0 / self.freq
        tau = 1.0 / (2.0 * math.pi * cutoff)
        return 1.0 / (1.0 + tau / te)

    def __call__(self, x: np.ndarray) -> np.ndarray:
        x = np.asarray(x, dtype=np.float32)
        if self.x_prev is None or self.dx_prev is None:
            self.x_prev = x.copy()
            self.dx_prev = np.zeros_like(x)
            return x
        dx = (x - self.x_prev) * self.freq
        a_d = self._alpha(self.d_cutoff)
        dx_hat = a_d * dx + (1.0 - a_d) * self.dx_prev
        cutoff = self.min_cutoff + self.beta * np.abs(dx_hat)
        a = self._alpha(cutoff)
        x_hat = a * x + (1.0 - a) * self.x_prev
        self.x_prev = x_hat
        self.dx_prev = dx_hat
        return x_hat


def normalize_pose_17(pts_17: np.ndarray) -> np.ndarray:
    """Pose-invariant normalization: mid-hip origin, torso length scale."""
    pts = np.asarray(pts_17, dtype=np.float32)
    mid_hip = 0.5 * (pts[9] + pts[10])
    mid_sh = 0.5 * (pts[3] + pts[4])
    torso_len = float(np.linalg.norm(mid_sh - mid_hip)) + 1e-5
    return ((pts - mid_hip) / torso_len).astype(np.float32)


def angle_deg(v1: np.ndarray, v2: np.ndarray) -> float:
    n1 = float(np.linalg.norm(v1)) + 1e-8
    n2 = float(np.linalg.norm(v2)) + 1e-8
    cos_t = float(np.clip(np.dot(v1, v2) / (n1 * n2), -1.0, 1.0))
    return float(np.degrees(np.arccos(cos_t)))


def compute_rula_reba(
    pts_17: np.ndarray, vis_17: Optional[np.ndarray] = None
) -> dict:
    """Compute exact 3D ergonomic angles, RULA/REBA scores, occlusion guard, and per-joint strain."""
    pts = np.asarray(pts_17, dtype=np.float32)
    up_vec = np.array([0.0, -1.0, 0.0], dtype=np.float32)
    down_vec = np.array([0.0, 1.0, 0.0], dtype=np.float32)

    mid_hip = 0.5 * (pts[9] + pts[10])
    mid_sh = 0.5 * (pts[3] + pts[4])
    mid_ear = 0.5 * (pts[1] + pts[2])

    trunk_deg = angle_deg(mid_sh - mid_hip, up_vec)
    neck_deg = angle_deg(mid_ear - mid_sh, up_vec)

    # Upper arm elevation relative to downward torso vertical
    l_arm_deg = angle_deg(pts[5] - pts[3], down_vec)
    r_arm_deg = angle_deg(pts[6] - pts[4], down_vec)
    upper_arm_deg = max(l_arm_deg, r_arm_deg)

    # Shoulder twist / lateral asymmetry across horizontal x-z plane
    sh_vec = pts[4] - pts[3]
    hip_vec = pts[10] - pts[9]
    shoulder_asym_deg = angle_deg(
        np.array([sh_vec[0], 0.0, sh_vec[2]], dtype=np.float32),
        np.array([hip_vec[0], 0.0, hip_vec[2]], dtype=np.float32),
    )

    # Occlusion guard for lower body (knees 11,12 and ankles 13,14)
    if vis_17 is not None and len(vis_17) >= 15:
        lower_vis = float(min(vis_17[11], vis_17[12], vis_17[13], vis_17[14]))
        occluded = lower_vis < 0.5
    else:
        occluded = False

    knee_deg: Optional[float] = None
    if not occluded:
        l_knee = 180.0 - angle_deg(pts[9] - pts[11], pts[13] - pts[11])
        r_knee = 180.0 - angle_deg(pts[10] - pts[12], pts[14] - pts[12])
        knee_deg = max(0.0, max(l_knee, r_knee))

    # Simplified deterministic RULA (1..7) & REBA (1..15) mapping
    neck_pts = 1 if neck_deg <= 10 else (2 if neck_deg <= 20 else (3 if neck_deg <= 32 else 4))
    trunk_pts = 1 if trunk_deg <= 10 else (2 if trunk_deg <= 25 else (3 if trunk_deg <= 45 else 4))
    arm_pts = 1 if upper_arm_deg <= 20 else (2 if upper_arm_deg <= 45 else (3 if upper_arm_deg <= 80 else 4))
    twist_pen = 1 if shoulder_asym_deg >= 15.0 else 0

    rula_score = int(min(7, max(1, round(0.55 * (neck_pts + trunk_pts) + 0.45 * arm_pts + twist_pen))))

    if occluded:
        active_mode = "RULA_DESK"
        reba_score = None
    else:
        active_mode = "REBA_FULLBODY"
        leg_pts = 1 if (knee_deg or 0.0) <= 30 else (2 if (knee_deg or 0.0) <= 60 else 3)
        reba_score = int(min(15, max(1, neck_pts + trunk_pts + arm_pts + leg_pts + twist_pen)))

    if rula_score <= 2:
        action_level = "Aman (Postur Sehat)"
    elif rula_score <= 4:
        action_level = "Perlu Investigasi"
    elif rula_score <= 6:
        action_level = "Ubah Postur Segera"
    else:
        action_level = "Tindakan Kritis Sekarang"

    # Normalized strain [0..1] per joint for 3D Avatar coloring
    neck_strain = float(np.clip(neck_deg / 35.0, 0.0, 1.0))
    trunk_strain = float(np.clip(trunk_deg / 50.0, 0.0, 1.0))
    arm_strain = float(np.clip(upper_arm_deg / 85.0, 0.0, 1.0))
    leg_strain = 0.0 if occluded else float(np.clip((knee_deg or 0.0) / 80.0, 0.0, 1.0))

    joint_strain = [
        neck_strain, neck_strain, neck_strain,
        max(trunk_strain, arm_strain * 0.7), max(trunk_strain, arm_strain * 0.7),
        arm_strain, arm_strain, arm_strain * 0.85, arm_strain * 0.85,
        trunk_strain * 0.75, trunk_strain * 0.75,
        leg_strain, leg_strain, leg_strain * 0.8, leg_strain * 0.8,
        leg_strain * 0.7, leg_strain * 0.7,
    ]

    return {
        "active_mode": active_mode,
        "occlusion_fallback_triggered": occluded,
        "neck_flexion_deg": round(neck_deg, 1),
        "trunk_flexion_deg": round(trunk_deg, 1),
        "upper_arm_deg": round(upper_arm_deg, 1),
        "knee_flexion_deg": round(knee_deg, 1) if knee_deg is not None else None,
        "shoulder_asym_deg": round(shoulder_asym_deg, 1),
        "rula_score": rula_score,
        "reba_score": reba_score,
        "action_level": action_level,
        "joint_strain": [round(s, 3) for s in joint_strain],
    }


def build_stgcn_window(frames_norm_45: np.ndarray) -> np.ndarray:
    """Convert (45, 17, 3) normalized skeleton sequence into (1, 7, 45, 17) ST-GCN tensor."""
    pts = np.asarray(frames_norm_45, dtype=np.float32)
    if pts.shape != (T_WINDOW, 17, 3):
        raise ValueError(f"Expected ({T_WINDOW}, 17, 3), got {pts.shape}")
    vel = np.zeros_like(pts)
    vel[1:] = pts[1:] - pts[:-1]
    vert = np.linalg.norm(pts[:, :, :2], axis=2, keepdims=True)
    feat = np.concatenate([pts, vel, vert], axis=2)  # (45, 17, 7)
    return np.transpose(feat, (2, 0, 1))[None, ...].astype(np.float32)


def classify_activity_and_gate(
    fall_prob: float,
    trunk_deg_window: list[float] | np.ndarray,
    hip_vel_y_window: list[float] | np.ndarray,
    prob_thr: float = 0.55,
) -> tuple[str, bool]:
    """Post-fall biomechanical gate: confirm FALL only when torso tilts or drops fast."""
    max_trunk = float(np.max(trunk_deg_window)) if len(trunk_deg_window) else 0.0
    max_vel = float(np.max(np.abs(hip_vel_y_window))) if len(hip_vel_y_window) else 0.0

    if fall_prob >= prob_thr and (max_trunk >= 36.0 or max_vel >= 0.045):
        return "FALL_DETECTED", True
    if max_trunk >= 32.0:
        return "BENDING", False
    if max_vel >= 0.035:
        return "SQUAT_FAST", False
    return "NORMAL", False
