# ErgoSkeleton — Privacy-First 3D Pose Skeleton Graph & Fall Detection

> **Fase 1 Vertical Slice (Topik 03 TA):** Deteksi jatuh real-time berbasis **Lightweight ST-GCN (ONNX Runtime)** + **3D Biomechanical Twin RULA/REBA** + **One-Euro Filter** + **Zero Raw Image Persistence** (MediaPipe WASM berjalan 100% di browser klien untuk mode webcam live).

## Arsitektur Privacy-First

```mermaid
flowchart LR
    CAM["Webcam / URFD Holdout Skeleton"] --> MP["MediaPipe BlazePose (Browser WASM / Offline Cache)"]
    MP -->|"JSON 17 Sendi (~2.4 KB, 0 Byte Video)"| KIN["edge_core/kinematics.py (One-Euro + RULA/REBA + Occlusion Guard)"]
    KIN --> ONNX["Lightweight ST-GCN (ONNX Runtime CPU)"]
    ONNX --> API["FastAPI Telemetry Service (backend/main.py)"]
    API --> UI["3D Wireframe Avatar Twin + Telemetry HUD (frontend/)"]
```

## Hasil Automated Audit (`URFD Holdout + ONNX CPU`)

- **Verdict:** **PASS (5/5 Checks)**
- **Lightweight ST-GCN (ONNX, 7-Ch Skeleton):** `ROC-AUC = 0.8638` | `F1 = 0.8235` | **`Gated FPR (ADL) = 0.0%`** (raw `0.67%`)
- **Kinematic Baseline (Trunk Angle + Hip Velocity):** `ROC-AUC = 0.7354` | `F1 = 0.6588` (ST-GCN unggul **+0.1284 AUC**)
- **Unseen 8 Holdout URFD Clips (`fall-16..19` vs `adl-21..24`):** **`7/8`** (4/4 fall terdeteksi, 3/4 ADL aman)
- **ONNX CPU Latency & Size:** **`1.055 ms` median** (`1.238 ms` p95), ukuran model **`366.64 KB`**

## Cara Menjalankan Lokal

### 1. Ekstrak Klip Holdout URFD, Latih ST-GCN ONNX & Jalankan Audit (opsional — artefak sudah tersedia)
```bash
py -3.12 pipelines/extract_urfd_holdout.py
python pipelines/train_and_audit_stgcn.py
```

### 2. Jalankan Backend & Frontend
```bash
uvicorn backend.main:app --reload --port 8000
```
```bash
cd frontend
pnpm install
pnpm dev
```

### Menjalankan Test Otomatis Backend
```bash
pytest -v
```
