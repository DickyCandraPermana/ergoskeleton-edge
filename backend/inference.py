"""ONNX Runtime CPU ST-GCN inference and URFD holdout playback engine."""

from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Optional

import numpy as np
import onnxruntime as ort

from backend.schemas import (
    InferWindowResponse,
    KinematicsSummary,
    PlaybackFrame,
    SampleClipSummary,
    SamplePlaybackResponse,
)
from edge_core.kinematics import (
    BONE_EDGES,
    JOINT_NAMES,
    T_WINDOW,
    build_stgcn_window,
    classify_activity_and_gate,
    compute_rula_reba,
    normalize_pose_17,
)


def _softmax_fall_prob(logits: np.ndarray) -> float:
    ex = np.exp(logits - np.max(logits))
    return float(ex[1] / np.sum(ex))


class ErgoSkeletonEngine:
    def __init__(self, models_dir: Path, samples_dir: Path):
        self.models_dir = models_dir
        self.samples_dir = samples_dir
        self.onnx_path = models_dir / "ergoskeleton_stgcn.onnx"
        self.audit_path = models_dir / "audit_report.json"
        self.manifest_path = samples_dir / "manifest.json"

        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 2
        self.session = ort.InferenceSession(
            str(self.onnx_path), sess_options=opts, providers=["CPUExecutionProvider"]
        )
        self._playback_cache: dict[str, SamplePlaybackResponse] = {}

    def get_audit_report(self) -> dict:
        return json.loads(self.audit_path.read_text(encoding="utf-8"))

    def get_samples(self) -> list[SampleClipSummary]:
        items = json.loads(self.manifest_path.read_text(encoding="utf-8"))
        return [SampleClipSummary(**it) for it in items]

    def get_sample_playback(self, clip_id: str) -> Optional[SamplePlaybackResponse]:
        if clip_id in self._playback_cache:
            return self._playback_cache[clip_id]

        p = (self.samples_dir / f"{clip_id}.json").resolve()
        if not p.is_relative_to(self.samples_dir.resolve()) or not p.is_file():
            return None

        raw = json.loads(p.read_text(encoding="utf-8"))
        frames_raw = raw["frames"]
        n = len(frames_raw)
        pts_seq = np.array([f["pts"] for f in frames_raw], dtype=np.float32)
        trunks = [float(f["kinematics"]["trunk_flexion_deg"]) for f in frames_raw]

        # Compute per-frame ST-GCN probability using trailing 45-frame window (pad early frames)
        probs = np.zeros(n, dtype=np.float32)
        classes = ["NORMAL"] * n
        alerts = [False] * n

        # Batch windows every frame after warmup or stride 1 for ultra-fast pre-evaluation
        batch_tensors = []
        win_trunks = []
        win_vel_y = []
        for idx in range(n):
            if idx + 1 >= T_WINDOW:
                w = pts_seq[idx + 1 - T_WINDOW : idx + 1]
                t_w = trunks[idx + 1 - T_WINDOW : idx + 1]
            else:
                pad_n = T_WINDOW - (idx + 1)
                pad = np.repeat(pts_seq[:1], pad_n, axis=0)
                w = np.concatenate([pad, pts_seq[: idx + 1]], axis=0)
                t_w = [trunks[0]] * pad_n + trunks[: idx + 1]
            batch_tensors.append(build_stgcn_window(w)[0])
            win_trunks.append(t_w)
            win_vel_y.append(np.diff(w[:, 9:11, 1], axis=0, prepend=w[:1, 9:11, 1]))

        batch_arr = np.stack(batch_tensors, axis=0)  # (n, 7, 45, 17)
        logits = self.session.run(None, {"skeleton": batch_arr})[0]
        for idx in range(n):
            pr = _softmax_fall_prob(logits[idx])
            cls_name, gated = classify_activity_and_gate(pr, win_trunks[idx], win_vel_y[idx])
            probs[idx] = round(pr, 4)
            classes[idx] = cls_name
            alerts[idx] = gated

        pb_frames = [
            PlaybackFrame(
                frame_idx=idx,
                pts=frames_raw[idx]["pts"],
                kinematics=KinematicsSummary(**frames_raw[idx]["kinematics"]),
                fall_prob=float(probs[idx]),
                predicted_class=classes[idx],
                post_fall_alert=alerts[idx],
            )
            for idx in range(n)
        ]

        res = SamplePlaybackResponse(
            clip_id=raw["clip_id"],
            true_label=raw["true_label"],
            display_name=raw["display_name"],
            fps=float(raw["fps"]),
            n_frames=n,
            peak_fall_prob=round(float(probs.max()), 4),
            max_rula_score=max(f.kinematics.rula_score for f in pb_frames),
            fall_alert_triggered=any(alerts),
            bone_edges=[[u, v] for u, v in BONE_EDGES],
            joint_names=JOINT_NAMES,
            frames=pb_frames,
        )
        self._playback_cache[clip_id] = res
        return res

    def infer_window(
        self,
        frames: list[list[list[float]]],
        vis: Optional[list[float]] = None,
        fall_threshold: float = 0.55,
    ) -> InferWindowResponse:
        t0 = time.perf_counter()
        arr = np.array(frames, dtype=np.float32)  # (L, 17, 3)
        norm_seq = np.stack([normalize_pose_17(f) for f in arr], axis=0)
        if len(norm_seq) < T_WINDOW:
            pad = np.repeat(norm_seq[:1], T_WINDOW - len(norm_seq), axis=0)
            norm_seq = np.concatenate([pad, norm_seq], axis=0)
        elif len(norm_seq) > T_WINDOW:
            norm_seq = norm_seq[-T_WINDOW:]

        ten = build_stgcn_window(norm_seq)
        logits = self.session.run(None, {"skeleton": ten})[0][0]
        pr = _softmax_fall_prob(logits)

        vis_arr = np.array(vis, dtype=np.float32) if vis is not None else None
        latest_kin = compute_rula_reba(norm_seq[-1], vis_17=vis_arr)
        trunks = [compute_rula_reba(norm_seq[k], vis_17=vis_arr)["trunk_flexion_deg"] for k in range(0, T_WINDOW, 5)]
        vel_y = np.diff(norm_seq[:, 9:11, 1], axis=0, prepend=norm_seq[:1, 9:11, 1])
        cls_name, gated = classify_activity_and_gate(pr, trunks, vel_y, prob_thr=fall_threshold)

        inf_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        payload_bytes = int(arr.shape[0] * arr.shape[1] * arr.shape[2] * 4)

        return InferWindowResponse(
            privacy_mode="ZERO_IMAGE_PERSISTENCE",
            fall_prob=round(pr, 4),
            predicted_class=cls_name,
            post_fall_alert=gated,
            inference_ms=inf_ms,
            payload_bytes=payload_bytes,
            kinematics=KinematicsSummary(**latest_kin),
        )
