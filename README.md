# ErgoSkeleton — Privacy-First AI CCTV & 3D Pose Edge SaaS

> **AI CCTV Fall Detection & Ergonomic Safety Without Recording a Single Pixel.**
> Real-time **MediaPipe BlazePose WASM** in browser RAM + **Lightweight ST-GCN (ONNX Runtime CPU)** + **3D Biomechanical Twin (RULA/REBA & One-Euro Filter)** + **Zero Raw Video Persistence**.

- **Live Production Console:** [https://ergoskeleton.thearinazs.my.id](https://ergoskeleton.thearinazs.my.id)
- **Interactive API Docs (OpenAPI):** [https://ergoskeleton.thearinazs.my.id/docs](https://ergoskeleton.thearinazs.my.id/docs)

---

## Privacy-First Architecture

```mermaid
flowchart LR
    SRC["4 Live Inputs: Webcam / Video Upload / Screen-RTSP / URFD Stream"] --> MP["MediaPipe BlazePose WASM (Browser RAM, 0 Bytes Video Persisted)"]
    MP -->|"17-Joint 3D Window (~2.4 KB JSON)"| KIN["edge_core/kinematics.py (One-Euro Filter + RULA/REBA + Occlusion Guard)"]
    KIN --> ONNX["Lightweight ST-GCN (ONNX Runtime CPU, 1.06 ms)"]
    ONNX --> API["FastAPI SaaS Service (backend/main.py + SQLite WAL)"]
    API --> UI["3D Wireframe Twin, Incident Wall & SSRF-Safe Webhooks"]
```

- **Zero Raw Image Persistence:** Video frames are decoded strictly in browser memory via WebAssembly (`@mediapipe/tasks-vision@0.10.18` with automatic GPU → CPU delegate fallback). Only anonymized 17-joint 3D coordinates leave the client.
- **Compliance-Ready by Design:** Built for GDPR / UU PDP privacy constraints in elderly care, hospital wards, warehouses, and industrial K3 environments.

---

## Key Capabilities

### 4 Real CCTV Input Modes (`/app`)
1. **Live Webcam CCTV** — `getUserMedia` with multi-camera `enumerateDevices` selector, resolution/mirror controls, and live MediaPipe WASM pose extraction.
2. **CCTV Video Upload** — Client-side MP4 / WebM / MOV dropzone with play, pause, loop, and monotonic-timestamp WASM inference.
3. **Screen / RTSP Tab Capture** — `getDisplayMedia` capture to monitor any browser-based IP camera, NVR, or RTSP web player without server-side video ingestion.
4. **URFD Holdout Edge Stream** — Deterministic playback of 8 unseen URFD benchmark clips (`fall-16..19` and `adl-21..24`) with scrubber and real-time ST-GCN gating.

### 3 Real-Time Privacy Render Modes
- **`PRIVACY_WIREFRAME`** — Maximum privacy: raw video is hidden completely; operators see only the 3D-projected skeleton, ROI danger polygon, and telemetry HUD.
- **`PRIVACY_SILHOUETTE`** — Anonymized privacy-shield mask with skeletal overlay and posture risk badges.
- **`OPERATOR_LIVE`** — Full operator camera feed with bounding box, joint vectors, and interactive ROI danger zone overlay.

### Operations, Incidents & Alerts
- **Multi-Camera Wall (`/app/cameras`):** Manage camera nodes, ROI polygons, per-camera fall thresholds, cooldowns, and edge API integration snippets.
- **Incident Triage (`/app/incidents`):** Automatic fall & ROI breach logging with 3D skeleton snapshot inspection, `OPEN` / `ACKNOWLEDGED` / `RESOLVED` workflow, incident simulation, and CSV export.
- **Analytics & K3 Reports (`/app/analytics`):** Live fleet KPIs, bandwidth saved vs raw video streaming, saved ergonomic session grades, print-ready reports, and ONNX audit scorecard.
- **SSRF-Protected Webhooks (`/app/settings`):** Dispatch alerts to Discord, Slack, Telegram, or generic HTTPS endpoints with strict private/loopback/metadata IP blocking and delivery logs.

---

## Audited Benchmark (`URFD Holdout + ONNX CPU`)

- **Verdict:** **PASS (5/5 Checks)**
- **Lightweight ST-GCN (ONNX, 7-Ch Skeleton):** `ROC-AUC = 0.8638` | `F1 = 0.8235` | **`Gated FPR (ADL) = 0.0%`** (raw `0.67%`)
- **Kinematic Baseline (Trunk Angle + Hip Velocity):** `ROC-AUC = 0.7354` | `F1 = 0.6588` (ST-GCN outperforms by **+0.1284 AUC**)
- **Unseen 8 Holdout URFD Clips (`fall-16..19` vs `adl-21..24`):** **`7/8`** (4/4 falls detected, 3/4 ADL safe)
- **ONNX CPU Latency & Model Size:** **`1.055 ms` median** (`1.238 ms` p95), model size **`366.64 KB`**

---

## REST API Endpoints

| Group | Method & Path | Purpose |
| --- | --- | --- |
| **Core & Audit** | `GET /api/v1/health` | Service health, privacy mode, ONNX audit verdict |
| | `GET /api/v1/audit` | Full ONNX vs kinematic benchmark metrics |
| | `GET /api/v1/samples`, `GET /api/v1/samples/{clip_id}` | List & stream unseen URFD holdout skeleton clips |
| | `POST /api/v1/infer-window` | Run One-Euro + RULA/REBA + ST-GCN ONNX inference, camera heartbeat & incident auto-logging |
| **Cameras** | `GET/POST /api/v1/cameras`, `PATCH/DELETE /api/v1/cameras/{id}` | Manage CCTV nodes, privacy mode, thresholds, and ROI polygons |
| | `POST /api/v1/cameras/{id}/heartbeat` | Update edge node online status |
| **Incidents** | `GET/POST /api/v1/incidents`, `GET/PATCH/DELETE /api/v1/incidents/{id}` | List, triage, annotate, and inspect 3D skeleton snapshots |
| | `GET /api/v1/incidents/export.csv` | Export incident log as `text/csv` |
| | `POST /api/v1/incidents/simulate` | Trigger realistic URFD fall incident + webhook dispatch |
| **Webhooks** | `GET/POST /api/v1/webhooks`, `PATCH/DELETE /api/v1/webhooks/{id}` | Configure Discord / Slack / Telegram / Generic alerts (SSRF-guarded) |
| | `POST /api/v1/webhooks/{id}/test`, `GET /api/v1/webhooks/logs` | Test webhook delivery and inspect logs |
| **Sessions & Analytics** | `GET /api/v1/sessions`, `POST /api/v1/sessions/report` | List & persist K3 ergonomic posture assessment reports |
| | `GET /api/v1/analytics/overview` | Fleet KPIs, open incidents, mean RULA, latency, bandwidth saved |
| **Workspace** | `GET/PATCH /api/v1/workspace`, `POST /api/v1/workspace/rotate-key` | Workspace defaults, alarm toggles, and edge API key rotation |

---

## CI/CD & Production Deployment Architecture

Push or PR targeting `main` triggers [`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml):

1. **`backend-tests`** — Python 3.12, installs `requirements-prod.txt` + `pytest`, runs `pytest -v`.
2. **`frontend-build`** — Node 22 + pnpm 10, runs `pnpm install --frozen-lockfile` and `pnpm run build` in `frontend/`.
3. **`docker-build-check`** — Validates multi-stage `Dockerfile` (`node:22-alpine` → `python:3.12-slim`) builds cleanly.
4. **`deploy-vps`** *(on `push` to `main`)* — Connects via Ed25519 SSH deploy key (`VPS_SSH_KEY`), pulls `main` in `/opt/ergoskeleton-edge`, ensures `data/runtime` exists, rebuilds & restarts via `sudo docker compose up -d --build`, and verifies both local (`127.0.0.1:8102/api/v1/health`) and HTTPS (`https://ergoskeleton.thearinazs.my.id/api/v1/health`) endpoints.

Container runtime details:
- Multi-stage [`Dockerfile`](Dockerfile) creates `/app/data/runtime`, sets `ENV ERGO_DB_PATH=/app/data/runtime/ergoskeleton.db`, and defines a Python `urllib.request` `HEALTHCHECK` against `http://127.0.0.1:8000/api/v1/health`.
- [`docker-compose.yml`](docker-compose.yml) mounts `./data/runtime:/app/data/runtime`, binds `127.0.0.1:8102:8000` behind reverse-proxy TLS, and enforces `mem_limit: 384m`.

---

## Running Locally

### 1. Backend (FastAPI + ONNX Runtime)
```bash
pip install -r requirements-prod.txt pytest
uvicorn backend.main:app --reload --port 8000
```

### 2. Frontend (React + Vite + MediaPipe WASM)
```bash
cd frontend
pnpm install
pnpm dev
```

### 3. Automated Tests
```bash
pytest -v
```

### 4. Production Container Simulation
```bash
docker compose up -d --build
```
