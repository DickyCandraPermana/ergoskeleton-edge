# Siluet — Privacy-First Fall Detection & Posture Safety

> *Powered by ErgoSkeleton 3D Engine*
> **Catch falls in seconds. Never record a face.**
> Real-time **MediaPipe BlazePose WASM** in browser RAM + **Lightweight ST-GCN (ONNX Runtime CPU)** + **3D Biomechanical Twin (RULA/REBA & One-Euro Filter)** + **Zero Raw Video Persistence**.

- **Live Production Console:** [https://ergoskeleton.thearinazs.my.id](https://ergoskeleton.thearinazs.my.id)
- **Live Safety Monitor:** [https://ergoskeleton.thearinazs.my.id/app](https://ergoskeleton.thearinazs.my.id/app)
- **Interactive API Docs (OpenAPI):** [https://ergoskeleton.thearinazs.my.id/docs](https://ergoskeleton.thearinazs.my.id/docs)

---

## Privacy-First Architecture

```mermaid
flowchart LR
    SRC["4 Live Inputs: Webcam / Video File / Screen-CCTV Tab / Sample Clips"] --> MP["MediaPipe BlazePose WASM (Browser RAM, 0 Bytes Video Persisted)"]
    MP -->|"17-Joint 3D Window (~2.4 KB JSON)"| KIN["edge_core/kinematics.py (One-Euro Filter + RULA/REBA + Occlusion Guard)"]
    KIN --> ONNX["Lightweight ST-GCN (ONNX Runtime CPU, 1.06 ms)"]
    ONNX --> API["FastAPI SaaS Service (backend/main.py + SQLite WAL)"]
    API --> UI["Siluet Console: 3D Wireframe Twin, Incident Triage & SSRF-Safe Webhooks"]
```

- **Zero Raw Image Persistence:** Video frames are decoded strictly in volatile browser memory via WebAssembly (`@mediapipe/tasks-vision@0.10.18` with automatic GPU to CPU delegate fallback). Only anonymized 17-joint 3D posture coordinates leave the client.
- **Compliance-Ready by Design:** Built for GDPR and UU PDP data minimization requirements in senior care homes, hospital wards, warehouses, and industrial K3 environments.
- **Product & Design Specs:** See [`PRODUCT.md`](PRODUCT.md), [`DESIGN.md`](DESIGN.md), and [`docs/BRAND_SYSTEM.md`](docs/BRAND_SYSTEM.md).

---

## End-User Daylight & Night-Shift SaaS Console

Siluet pairs an editorial landing page (`/`) with an operator-friendly monitoring console (`/app`):

- **Daylight Architectural Safety (Default) & Night-Shift Dark Mode:** Warm alabaster (`#F6F4EF`) and deep forest pine (`#0D4A3A`) daytime palette for bright clinics and offices, plus a one-click **Night-Shift** (`#0C100F`) theme persisted in `localStorage` (`siluet_theme`) for low-light nurse stations.
- **3-Step Guided Onboarding Wizard:** First-time visitors choose their environment (Home & Senior Care, Ward & Clinic, or Warehouse & K3) and preferred privacy shield before entering `/app`.

### 4 Real Camera & Video Inputs (`/app`)
1. **Webcam (`WEBCAM`)** — Connect any built-in or USB camera via `getUserMedia` with multi-camera `enumerateDevices` selection, resolution/mirror controls, and live MediaPipe WASM pose extraction.
2. **Video File (`VIDEO_FILE`)** — Drop in local MP4, WebM, or MOV recordings for client-side playback, looping, and monotonic-timestamp WASM inference without uploading the file.
3. **Screen / CCTV Tab (`SCREEN_CAPTURE`)** — Capture an open browser tab, VMS web player, or RTSP stream viewer via `getDisplayMedia` without server-side video ingestion.
4. **Sample Clips (`URFD_BENCHMARK`)** — Stream 8 unseen benchmark clips (such as *Hallway Slip*, *Forward Trip*, *Normal Walk*, and *Sit in Chair*) with a compact scrubber and real-time ST-GCN confirmation.

### 3 Real-Time Privacy Shields
1. **Skeleton Only (`PRIVACY_WIREFRAME`)** — Maximum privacy: raw video is completely hidden; staff see only the 3D-projected skeleton, Danger Zone overlay, and telemetry HUD.
2. **Privacy Blur (`PRIVACY_SILHOUETTE`)** — Anonymized silhouette privacy shield with skeletal overlay and posture risk indicators.
3. **Local Video (`OPERATOR_LIVE`)** — Displays the local camera preview inside the operator's browser while still sending zero video frames to the server.

### Operations, Incidents & Alerts
- **Multi-Room Cameras (`/app/cameras`):** Configure monitored rooms, default privacy shields, sensitivity thresholds, cooldowns, interactive Danger Zone polygons, and Edge Device API integration snippets.
- **Safety Alerts & 3D Posture Replay (`/app/incidents`):** Automatic fall and danger-zone breach logging with `Needs Review` / `Acknowledged` / `Resolved` triage workflow, 3D wireframe posture replay modal, header **Run Alert Drill**, and CSV export.
- **Analytics & K3 Reports (`/app/analytics`):** Dual-tab workspace featuring **Safety & Posture Reports** (fleet KPIs, bandwidth saved vs raw video streaming, saved posture session reports, print-ready output) and **Technical & Model Audit** (ONNX vs kinematic benchmark scorecard).
- **Alert Channels & Developer Access (`/app/settings`):** Workspace defaults, Night-Shift appearance toggle, SSRF-protected webhooks for Discord, Slack, Telegram, or custom HTTPS endpoints (blocking loopback, RFC 1918 private networks, link-local, and metadata IPs), delivery logs, and Edge API key rotation.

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
| | `GET /api/v1/samples`, `GET /api/v1/samples/{clip_id}` | List & stream unseen holdout skeleton clips |
| | `POST /api/v1/infer-window` | Run One-Euro + RULA/REBA + ST-GCN ONNX inference, camera heartbeat & incident auto-logging |
| **Cameras** | `GET/POST /api/v1/cameras`, `PATCH/DELETE /api/v1/cameras/{id}` | Manage room nodes, privacy shields, thresholds, and Danger Zone polygons |
| | `POST /api/v1/cameras/{id}/heartbeat` | Update edge node online status |
| **Incidents** | `GET/POST /api/v1/incidents`, `GET/PATCH/DELETE /api/v1/incidents/{id}` | List, triage, annotate, and inspect 3D skeleton snapshots |
| | `GET /api/v1/incidents/export.csv` | Export incident log as `text/csv` |
| | `POST /api/v1/incidents/simulate` | Trigger realistic fall alert drill + webhook dispatch |
| **Webhooks** | `GET/POST /api/v1/webhooks`, `PATCH/DELETE /api/v1/webhooks/{id}` | Configure Discord / Slack / Telegram / Generic alerts (SSRF-guarded) |
| | `POST /api/v1/webhooks/{id}/test`, `GET /api/v1/webhooks/logs` | Test webhook delivery and inspect logs |
| **Sessions & Analytics** | `GET /api/v1/sessions`, `POST /api/v1/sessions/report` | List & persist K3 ergonomic posture assessment reports |
| | `GET /api/v1/analytics/overview` | Fleet KPIs, open incidents, mean RULA, latency, bandwidth saved |
| **Workspace** | `GET/PATCH /api/v1/workspace`, `POST /api/v1/workspace/rotate-key` | Workspace defaults, alarm toggles, and edge API key rotation |

---

## CI/CD & Production Deployment

Push or PR targeting `main` triggers [`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml):

1. **`backend-tests`** — Python 3.12, installs `requirements-prod.txt` + `pytest`, runs `pytest -v`.
2. **`frontend-build`** — Node 22 + pnpm 10, runs `pnpm install --frozen-lockfile` and `pnpm run build` in `frontend/`.
3. **`docker-build-check`** — Validates multi-stage [`Dockerfile`](Dockerfile) (`node:22-alpine` -> `python:3.12-slim`) builds cleanly.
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
