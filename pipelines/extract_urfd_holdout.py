"""Extract 8 unseen URFD holdout clips (fall-16..19, adl-21..24) using Python 3.12 MediaPipe.

Strict Privacy-by-Design: RGB frames live only in RAM during landmark extraction
and are immediately dropped; only anonymized 17-joint 3D coordinates + RULA/REBA
metrics are persisted to data/samples/.
"""

from __future__ import annotations

import json
import sys
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import cv2
import mediapipe as mp
import numpy as np
from mediapipe.tasks import python as mp_python
from mediapipe.tasks.python import vision as mp_vision

from edge_core.kinematics import (
    JOINTS_17,
    OneEuroFilter,
    compute_rula_reba,
    normalize_pose_17,
)

ROOT_DIR = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT_DIR / "data" / "raw_videos"
SAMPLES_DIR = ROOT_DIR / "data" / "samples"

TASK_URL = (
    "https://storage.googleapis.com/mediapipe-models/pose_landmarker/"
    "pose_landmarker_lite/float16/latest/pose_landmarker_lite.task"
)
URFD_BASE = "http://fenix.ur.edu.pl/~mkepski/ds/data"

HOLDOUT_CLIPS = [
    ("fall-16-cam0", "fall", "URFD Holdout — Fall #16"),
    ("fall-17-cam0", "fall", "URFD Holdout — Fall #17"),
    ("fall-18-cam0", "fall", "URFD Holdout — Fall #18"),
    ("fall-19-cam0", "fall", "URFD Holdout — Fall #19"),
    ("adl-21-cam0", "adl", "URFD Holdout — ADL #21"),
    ("adl-22-cam0", "adl", "URFD Holdout — ADL #22"),
    ("adl-23-cam0", "adl", "URFD Holdout — ADL #23"),
    ("adl-24-cam0", "adl", "URFD Holdout — ADL #24"),
]


def main() -> None:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    SAMPLES_DIR.mkdir(parents=True, exist_ok=True)

    task_path = RAW_DIR / "pose_landmarker_lite.task"
    if not task_path.exists():
        print("[MP] Downloading pose_landmarker_lite.task...")
        urllib.request.urlretrieve(TASK_URL, task_path)

    base_options = mp_python.BaseOptions(model_asset_path=str(task_path))
    options = mp_vision.PoseLandmarkerOptions(
        base_options=base_options,
        running_mode=mp_vision.RunningMode.IMAGE,
        num_poses=1,
    )

    manifest = []
    with mp_vision.PoseLandmarker.create_from_options(options) as landmarker:
        for clip_id, true_label, display_name in HOLDOUT_CLIPS:
            vpath = RAW_DIR / f"{clip_id}.mp4"
            if not vpath.exists():
                print(f"[URFD] Downloading {clip_id}.mp4...")
                urllib.request.urlretrieve(f"{URFD_BASE}/{clip_id}.mp4", vpath)

            cap = cv2.VideoCapture(str(vpath))
            fps = float(cap.get(cv2.CAP_PROP_FPS) or 30.0)
            flt = OneEuroFilter(freq=fps, min_cutoff=1.2, beta=0.08)

            frames_out = []
            while True:
                ok, frame = cap.read()
                if not ok:
                    break
                rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                mp_img = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
                res = landmarker.detect(mp_img)
                # Immediate RAM drop of raw image
                del frame, rgb, mp_img

                if res.pose_world_landmarks:
                    wlm = res.pose_world_landmarks[0]
                    pts = np.array([[wlm[j].x, wlm[j].y, wlm[j].z] for j in JOINTS_17], dtype=np.float32)
                    vis = np.array([float(getattr(wlm[j], "visibility", 1.0)) for j in JOINTS_17], dtype=np.float32)
                    pts_smooth = flt(pts)
                    pts_norm = normalize_pose_17(pts_smooth)
                    kin = compute_rula_reba(pts_norm, vis_17=vis)
                    frames_out.append(
                        {
                            "pts": np.round(pts_norm, 4).tolist(),
                            "vis": np.round(vis, 3).tolist(),
                            "kinematics": kin,
                        }
                    )
                elif frames_out:
                    frames_out.append(frames_out[-1])

            cap.release()
            clip_json = {
                "clip_id": clip_id,
                "true_label": true_label,
                "display_name": display_name,
                "fps": round(fps, 1),
                "n_frames": len(frames_out),
                "frames": frames_out,
            }
            (SAMPLES_DIR / f"{clip_id}.json").write_text(json.dumps(clip_json), encoding="utf-8")
            manifest.append(
                {
                    "clip_id": clip_id,
                    "true_label": true_label,
                    "display_name": display_name,
                    "fps": round(fps, 1),
                    "n_frames": len(frames_out),
                }
            )
            print(f"[EXTRACT] {clip_id}: {len(frames_out)} anonymized 3D frames")

    (SAMPLES_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"[DONE] Saved {len(manifest)} anonymized skeleton holdouts to {SAMPLES_DIR}")


if __name__ == "__main__":
    main()
