# ErgoSkeleton — Privacy-First AI CCTV SaaS MVP Spec

> **Scope**: Product positioning, SaaS landing copy, real CCTV I/O UX specification, and MediaPipe Tasks Vision `0.10.18` WASM engineering standards for transforming the ErgoSkeleton 3D Pose + ST-GCN prototype into a production Privacy-First AI CCTV SaaS MVP.
>
> **Regression Guard**: Existing endpoints (`/api/v1/health`, `/api/v1/audit`, `/api/v1/samples`, `/api/v1/samples/{clip_id}`, `/api/v1/infer-window`, `/api/v1/sessions/report`), ST-GCN gating (`edge_core/kinematics.py`), and Indonesian K3 recommendation/grade strings in `backend/main.py` remain 100% preserved.

---

## 1. Product Positioning & SaaS Landing Page Copy

### 1.1 Core Positioning
- **Category**: Privacy-First Edge AI CCTV & Biomechanical Safety Platform
- **One-Liner**: Turn any webcam, RTSP tab, or CCTV feed into real-time fall detection and ergonomic risk monitoring — with **zero raw video recorded, transmitted, or stored**.
- **Target Buyers**:
  1. **Elderly Care & Assisted Living** (fall detection in rooms/corridors without humiliating cameras)
  2. **Industrial K3 / HSE & Warehousing** (slip/trip/fall alerts, heavy-lift trunk flexion, dangerous zone breaches)
  3. **Control Rooms & Ergonomic Workspaces** (continuous RULA/REBA posture scoring with desk occlusion fallback)

### 1.2 Landing Page Copy (`/`)

#### Top Navigation
- **Brand**: `ErgoSkeleton` · `Privacy-First AI CCTV`
- **Links**: `Features` · `Pipeline` · `Use Cases` · `Pricing` · `API Docs` (`/docs`)
- **Primary CTA**: `Open Live Console` (`/app`)

#### Hero Section
- **Live Status Pill** (bound to `GET /api/v1/health`): `EDGE ENGINE ONLINE · ZERO IMAGE PERSISTENCE`
- **Headline (H1)**: **AI CCTV Fall Detection Without Recording a Single Pixel**
- **Subheadline**: Browser-side MediaPipe 3D pose extraction reduces raw video to a lightweight 17-joint skeleton in RAM, then runs a 367 KB ONNX ST-GCN + RULA/REBA engine at ~1 ms per window on CPU. Full K3 safety & fall alerting, zero surveillance liability.
- **Primary CTA**: `Launch Live Console` (`/app`)
- **Secondary CTA**: `Start Webcam Demo` (`/app?autostart=webcam`)
- **Hero Widget**: Interactive 3D Wireframe CCTV Preview running live URFD Holdout playback (`fall-17-cam0` / `adl-21-cam0`) with real-time RULA/ST-GCN telemetry.

#### Live Audited Proof Strip (bound to `GET /api/v1/audit`)
- `ROC-AUC`: **0.8638** (+12.8% over kinematic baseline `0.7354`)
- `Gated ADL False Positive Rate`: **0.00%** (0 false alarms on URFD ADL test windows)
- `ONNX Model Footprint`: **366.64 KB** (`1.06 ms` median / `1.24 ms` p95 CPU latency)
- `Raw Video Persisted`: **0 Bytes** (`~3.06 KB` anonymized 45×17×3 float32 tensor per window)

#### Problem vs. Solution Framing
- **The Problem**: Traditional AI CCTV streams full HD video to cloud GPUs—burning bandwidth, exposing faces and private living/working spaces, and creating severe UU PDP / GDPR biometric compliance risk.
- **The ErgoSkeleton Solution**: Decouple perception from classification. Video pixels never leave browser/edge RAM. Only torso-normalized 17-joint 3D coordinates cross the wire to a lean CPU-only ST-GCN + biomechanical gate, cutting server RAM to `<100 MiB` and eliminating visual PII at the source.

#### 3-Step Privacy-First Pipeline Narrative
1. **01 · Edge Frame Extraction (Browser RAM)**: MediaPipe Tasks Vision (`0.10.18` WASM) extracts 33 BlazePose world landmarks locally at up to 30 FPS and maps them to 17 canonical joints. Raw frames are discarded immediately after each animation tick.
2. **02 · Torso-Normalized 3D Tensor & ST-GCN Gate**: Joint coordinates are centered at mid-hip and scaled by torso length (`normalize_pose_17`), streamed as a 15–45 frame window (~3 KB) to `/api/v1/infer-window`, and evaluated by our 7-channel ST-GCN ONNX model + biomechanical gate (`fall_prob >= threshold` AND `trunk >= 36°` or `|hip_vel_y| >= 0.045`).
3. **03 · Instant Alerting & Audit Trail**: Confirmed falls, critical RULA postures, or ROI Danger Zone breaches trigger Web Audio alarms, browser notifications, SQLite incident logs (with replayable 17×3 wireframe snapshot only), and SSRF-guarded Discord/Slack/Telegram/Generic webhooks.

#### Use Cases
- **Elderly Care & Care Wards**: Detect bedroom and hallway falls in under 250 ms while keeping residents' dignity intact via `PRIVACY_WIREFRAME` or `PRIVACY_SILHOUETTE` modes.
- **Industrial K3 & Warehouse Bays**: Monitor lifting posture (`trunk_flexion_deg`, `REBA_FULLBODY`), detect sudden collapses, and guard forklift/machinery perimeters with custom ROI Danger Zone polygons.
- **Office & Control Rooms**: Automatic lower-body occlusion guard switches seamlessly from `REBA_FULLBODY` to `RULA_DESK` when desks block knees/ankles (`visibility < 0.5`).

#### Transparent Pricing Tiers
| Tier | Price | Target | Included |
| :--- | :--- | :--- | :--- |
| **Community Edge** | **Free** | Evaluators, researchers, single-station K3 checks | Up to 2 browser/edge nodes, all 4 live/upload/screen/URFD inputs, 3 privacy render modes, local SQLite incident log, CSV export |
| **Pro Facility** | **$49 / mo** | Clinics, care homes, SME warehouses | Up to 16 CCTV nodes, multi-cam 2×2 wall, outbound Discord/Slack/Telegram/Generic webhooks, ROI Danger Zone alerts, K3/HSE printable PDF reports |
| **Enterprise On-Prem** | **Custom** | Factories, hospital networks, regulated infra | Unlimited edge nodes, air-gapped Docker/Kubernetes deployment, Edge API key rotation & SSO, custom ST-GCN threshold tuning, UU PDP/GDPR compliance pack |

#### Privacy-by-Design Compliance Pitch (UU PDP & GDPR)
- **Zero Visual PII Persistence**: No JPEG, PNG, MP4, or facial embedding ever touches disk, SQLite, or object storage (`0 bytes raw video persisted`).
- **UU PDP (Indonesia Law No. 27/2022) & GDPR Art. 5(1)(c) Data Minimization**: By transforming video frames in volatile browser memory into anonymous skeletal geometry prior to transmission, operators process safety kinematics without retaining identifiable biometric imagery.
- **Verifiable Audit Trail**: `/api/v1/health` and `/api/v1/audit` publicly expose `privacy_mode: "ZERO_IMAGE_PERSISTENCE"` and model audit metrics.

#### Language & Regression Policy
- **SaaS UI & Landing Copy**: Crisp global SaaS English across navigation, landing page, camera wall, incidents, analytics, and settings.
- **Preserved Backend K3 Strings (DO NOT ALTER)**: Keep `backend/main.py` `/api/v1/sessions/report` Indonesian `overall_grade` (`"Ergonomis Baik"`, `"Waspada Ringan"`, `"Perlu Perbaikan Segera"`) and `recommendations` messages intact, plus `edge_core/kinematics.py` `action_level` strings (`"Aman (Postur Sehat)"`, `"Perlu Investigasi"`, `"Ubah Postur Segera"`, `"Tindakan Kritis Sekarang"`), so existing tests (`tests/test_api.py`) and K3 report consumers never regress.

---

## 2. Real CCTV Input/Output UX Checklist

### 2.1 Four Real Browser Input Modes (`/app` Live Monitor)
All live pixel-bearing modes process frames exclusively in browser RAM via `PoseLandmarker` (`runningMode: "VIDEO"`).

| Mode | API / Mechanism | Required UX Controls & Edge Behavior |
| :--- | :--- | :--- |
| **1. Live Webcam CCTV** | `navigator.mediaDevices.getUserMedia` + `enumerateDevices()` | • Camera device `<select>` dropdown (re-acquires stream cleanly on switch)<br>• Resolution selector (`640×480` default, `1280×720` HD)<br>• Horizontal mirror toggle (default ON for front-facing preview)<br>• Permission-denied / no-camera fallback banner with 1-click buttons to switch to **Video Upload**, **Screen/RTSP Capture**, or **URFD Stream** |
| **2. CCTV Video Upload** | `<input type="file" accept="video/mp4,video/webm,video/quicktime,video/*">` + drag-and-drop | • Client-side `URL.createObjectURL(file)` playback (never uploads video file to server)<br>• Play / Pause, Loop toggle, timeline scrubber, current time / duration readout<br>• Revoke previous object URL via `URL.revokeObjectURL()` on file change or unmount |
| **3. Screen / RTSP Tab Capture** | `navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })` | • Designed to monitor any browser VMS, Hikvision/Dahua web view, YouTube/RTSP player tab, or window<br>• Attach `videoTrack.addEventListener("ended", ...)` to cleanly stop loop and reset UI when user clicks browser's "Stop sharing"<br>• Graceful cancellation message if user dismisses picker (`NotAllowedError` / `AbortError`) |
| **4. URFD Holdout Edge Stream** | `GET /api/v1/samples` + `GET /api/v1/samples/{clip_id}` | • All 8 unseen URFD clips (`fall-16..19`, `adl-21..24`) selectable in dropdown<br>• Play / Pause, frame scrubber, FPS playback pacing, instant 3D Twin + sparkline animation (works with zero camera/WASM dependency) |

### 2.2 Three Real-Time Privacy Render Modes (30 FPS `<canvas>` CCTV HUD)
Rendered on the primary viewport `<canvas>` for live camera, uploaded video, and screen capture:

1. **`PRIVACY_WIREFRAME` (Default)**:
   - Solid `#020617` dark slate backdrop with subtle tactical grid — **zero video pixels drawn to canvas**.
   - Renders 2D normalized landmarks (`result.landmarks[0]`) mapped to canvas dimensions, 17-joint `BONE_EDGES` colored by `joint_strain` (`#10b981` safe, `#f59e0b` strain >= 0.38, `#f43f5e` strain >= 0.65 or `post_fall_alert`), plus inferred person bounding box.
2. **`PRIVACY_SILHOUETTE`**:
   - Draws blurred/darkened privacy silhouette mask (`#0f172a` fill or heavily blurred `filter = "blur(24px) brightness(0.35)"` / MediaPipe segmentation mask when enabled) so room layout/movement context is visible while faces, badges, and clothing details are unrecognizable, overlaid with crisp skeletal wireframe + bbox.
3. **`OPERATOR_LIVE`**:
   - Draws the live local video frame under the HUD + skeleton overlay + bbox + ROI polygon.
   - Displays explicit badge: `LOCAL PREVIEW ONLY · 0B TRANSMITTED` so operators know raw pixels remain local to their browser tab.

#### Shared CCTV Canvas HUD Overlay
- Top-left: `REC • PRIVACY SHIELD` indicator dot + active `camera.name` + `privacy_mode` badge.
- Top-right: Live ISO/local clock (`YYYY-MM-DD HH:mm:ss`), inference FPS, and last window payload (`~3.1 KB`).
- Bounding Box: Dynamic `[minX, minY, maxX, maxY]` around detected `landmarks[0]` with `PERSON #1 · RULA <score>` label; pulses `#f43f5e` on `FALL_DETECTED` or `ZONE_BREACH`.
- **Interactive ROI Danger Zone Polygon**:
  - Toggleable `Draw / Edit ROI Zone` mode: operator clicks canvas to place polygon vertices (normalized `[0..1, 0..1]` coords persisted via `PATCH /api/v1/cameras/{camera_id}` `roi_polygon`), plus `Clear ROI` button.
  - Real-time point-in-polygon check on mid-hip `(landmarks[23] + landmarks[24]) / 2` (or normalized joints `9` & `10`): if inside ROI polygon, render polygon border in `#f43f5e` (`ZONE BREACH`) and pass `roi_breach: true` to `/api/v1/infer-window`.

### 2.3 Audio, Browser Notifications & Real-Time Outputs
- **Inference Streaming Loop**:
  - Maintain a sliding buffer of `15..45` torso-normalized `17×3` frames (`JOINTS_17 = [0,7,8,11,12,13,14,15,16,23,24,25,26,27,28,29,30]`).
  - Throttle `POST /api/v1/infer-window` to ~220 ms intervals (single in-flight guard `busyInferRef` so requests never pile up).
  - Include `camera_id`, `fall_threshold` (from selected camera/workspace), `auto_log_incident: true`, and `roi_breach`.
- **Alerting Pipeline**:
  - **Web Audio API Alarm (`audioAlarm.ts`)**: Synthesized dual-tone alert oscillator (no external MP3 asset dependency; unlocks cleanly on first user gesture), governed by global mute toggle and alert cooldown (e.g., 5s audio cooldown).
  - **Browser Notifications**: Opt-in `Notification API` alert when tab is backgrounded (`FALL_DETECTED` or `ZONE_BREACH`).
  - **Live Incident Banner**: High-visibility dismissible banner in `/app` showing `incident_id`, camera name, `fall_prob`, and quick link to `/app/incidents`.
- **Real Outputs**:
  1. **3D Biomechanical Twin (`Avatar3DCanvas`)**: Side-by-side interactive orbitable 3D skeleton driven by latest `17×3` frame + `joint_strain`.
  2. **ST-GCN Fall Gate (`FallClassifierCard`)**: Displays `fall_prob`, threshold, activity class (`FALL_DETECTED`, `BENDING`, `SQUAT_FAST`, `NORMAL`), and gate status (`trunk >= 36°` or `|hip_vel_y| >= 0.045`).
  3. **Live Telemetry Sparklines & CSV (`TelemetryChartsCard`)**: Rolling neck/trunk/RULA/fall_prob chart + 1-click client-side Telemetry CSV download.
  4. **Incident Logs (`/app/incidents`)**: Filter (`ALL`, `OPEN`, `ACKNOWLEDGED`, `RESOLVED`), severity filter, 3D Skeleton Snapshot modal (`Avatar3DCanvas` rendering `skeleton_snapshot_json`), `Simulate Fall` (`POST /api/v1/incidents/simulate`), and CSV export (`GET /api/v1/incidents/export.csv`).
  5. **Outbound Webhooks (`/app/settings`)**: `DISCORD`, `SLACK`, `TELEGRAM`, `GENERIC` CRUD + SSRF-blocked test fire + delivery logs.
  6. **K3 / Safety Reports (`/app/analytics`)**: Live KPI overview, saved sessions list (`GET /api/v1/sessions`), Generate K3 Report (`POST /api/v1/sessions/report`), and `@media print` printable report layout.

---

## 3. MediaPipe Tasks Vision `0.10.18` WASM Best Practices

Verified against `@mediapipe/tasks-vision@0.10.18` (`vision.d.ts`):

### 3.1 Pinned WASM & Model Assets
Pin the WASM fileset to the exact installed package version to avoid CDN schema drift:
```ts
const VISION_WASM_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm";
const POSE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";
```

### 3.2 Automatic `GPU` -> `CPU` Delegate Fallback
`delegate: "GPU"` uses WebGL/WebGPU acceleration, which fails on headless browsers, software-rendered VMs, restricted WebGL contexts, or shader compilation errors. Always wrap initialization in `try/catch`:
```ts
const vision = await FilesetResolver.forVisionTasks(VISION_WASM_URL);
let landmarker: PoseLandmarker;
let activeDelegate: "GPU" | "CPU" = "GPU";

try {
  landmarker = await PoseLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate: "GPU" },
    runningMode: "VIDEO",
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
    outputSegmentationMasks: false,
  });
} catch {
  activeDelegate = "CPU";
  landmarker = await PoseLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate: "CPU" },
    runningMode: "VIDEO",
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
    outputSegmentationMasks: false,
  });
}
```
- Surface `activeDelegate` (`GPU` or `CPU`) in the Live Monitor diagnostic pill so operators know acceleration state.
- If `detectForVideo` throws mid-session due to WebGL context loss, catch and transparently re-create the landmarker on `CPU` once instead of crashing the stream.

### 3.3 Strictly Monotonic `timestampMs` Across All Video Sources
In `runningMode: "VIDEO"`, MediaPipe's internal calculator graph throws a fatal `"Packet timestamp mismatch"` error if `timestampMs <= previousTimestampMs`.
- **Never pass `video.currentTime * 1000`** directly to `detectForVideo()`:
  - **Video Upload Loop / Seek**: When a video loops back to `0` or the user drags the scrubber backward, `video.currentTime` decreases and crashes MediaPipe.
  - **Screen / RTSP Capture & Webcam**: Frame timestamps can jitter or duplicate on throttled tabs.
- **Canonical Monotonic Clock Pattern**:
  ```ts
  const lastTsRef = { current: 0 };

  function nextMonotonicTimestampMs(): number {
    const now = Math.floor(performance.now());
    const next = now > lastTsRef.current ? now : lastTsRef.current + 1;
    lastTsRef.current = next;
    return next;
  }
  ```
- **Frame Readiness Guard**: Only call `detectForVideo(video, nextMonotonicTimestampMs())` when:
  - `video.readyState >= 2` (`HAVE_CURRENT_DATA`)
  - `video.videoWidth > 0 && video.videoHeight > 0`
  - `!video.paused && !video.ended` (for file uploads, pause inference when paused so duplicate frames aren't processed unnecessarily; still re-draw canvas on seek/pause using last known landmarks).

### 3.4 Memory, Mask & Lifecycle Cleanup
MediaPipe allocates native WASM heap memory and WebGL textures outside JS garbage collection:
1. **Use Callback Overload or Close Masks**: Per `vision.d.ts`, synchronous `detectForVideo(video, ts)` copies `segmentationMasks` (`MPMask` instances) if `outputSegmentationMasks: true`. Either keep `outputSegmentationMasks: false` (and synthesize silhouette via canvas blur/polygon for `PRIVACY_SILHOUETTE`, zero extra GPU/WASM copy) OR call `result.close()` immediately after drawing `segmentationMasks` (or use the zero-copy callback overload `detectForVideo(video, ts, (res) => { ... })`).
2. **React StrictMode & Unmount Safety**:
   - Track a local `let cancelled = false` flag inside the `useEffect` / engine controller.
   - If `cancelled` becomes `true` while `FilesetResolver` or `PoseLandmarker.createFromOptions` is awaiting resolution, immediately call `landmarker.close()` and stop any acquired `MediaStream` tracks (`stream.getTracks().forEach(t => t.stop())`) before returning.
3. **Full Teardown Checklist on Source Switch / Unmount**:
   - `cancelled = true`
   - `cancelAnimationFrame(rafId)`
   - `stream?.getTracks().forEach((t) => t.stop())`
   - `landmarker?.close()` and set reference to `null`
   - `URL.revokeObjectURL(objectUrl)` for uploaded videos
   - Clear `bufferRef.current = []` and reset `busyInferRef.current = false`
