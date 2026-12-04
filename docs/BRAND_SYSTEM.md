# Siluet Brand & Copy System (`docs/BRAND_SYSTEM.md`)

> **Brand Identity:** **Siluet** (*Powered by ErgoSkeleton Engine*)
> **Voice:** Calm, plainspoken, accountable, protective. Sounds like a seasoned safety engineer speaking directly to a care director or plant lead.
> **Hard Copy Rules:** Zero em dashes, zero eyebrow kickers above headings, zero AI buzzwords (`unlock`, `elevate`, `empower`, `cutting-edge`, `seamless`, `revolutionary`, `next-level`), zero fake testimonials or invented customer counts, sentence case on all lists and controls.

---

## 1. Dev-to-Human Copy Glossary

All consumer-facing screens (`/`, `/app`, `/app/cameras`, `/app/incidents`, `/app/analytics` Safety Reports tab, `/app/settings`, and onboarding) MUST use the **Siluet User-Facing Term**.
Internal engineering terms and audited model identifiers belong strictly inside **`Analytics -> Technical & Model Audit`** (`AuditSummaryCard.tsx`) and `/docs`.

### 1.1 Architecture & Status Terms

| Internal / Code Term | Siluet User-Facing Term | Where Allowed (Technical Exception) |
| :--- | :--- | :--- |
| `ErgoSkeleton` (standalone brand) | `Siluet` (with footer credit `Powered by ErgoSkeleton 3D Engine`) | Backend/OpenAPI docs & `Technical & Model Audit` |
| `ZERO_IMAGE_PERSISTENCE` | `Zero video saved` / `Private on-device processing` | `Technical & Model Audit` & `/api/v1/health` JSON |
| `EDGE ENGINE ONLINE` | `System ready · Private on-device processing` | None |
| `LOCAL PREVIEW ONLY · 0B TRANSMITTED` | `Local preview only · 0 bytes sent` | None |
| `Payload: 2.4 KB` / `~3.1 KB` | Omit on consumer HUD (or `Anonymous posture data` in Privacy explainer) | `Technical & Model Audit` |
| `GPU Delegate` / `CPU Delegate` / `Server Replay` | `On-device AI active` (show hardware detail only in collapsible tooltip or Technical Audit) | `Technical & Model Audit` |

### 1.2 Privacy Shields & Input Sources

| Internal / Code Term | Siluet User-Facing Term | Description for End Users |
| :--- | :--- | :--- |
| `PRIVACY_WIREFRAME` | `Skeleton Only` | Raw video is hidden. Only an anonymous stick-figure posture view appears on screen. |
| `PRIVACY_SILHOUETTE` | `Privacy Blur` | The room outline stays visible while faces and personal details are obscured. |
| `OPERATOR_LIVE` | `Local Video` | Shows the camera preview locally in your browser while sending zero video to the server. |
| `WEBCAM` | `Webcam` | Use any built-in or USB webcam attached to this device. |
| `VIDEO_FILE` | `Video File` | Test an MP4, WebM, or MOV recording directly in your browser without uploading it. |
| `SCREEN_CAPTURE` | `Screen / CCTV Tab` | Monitor any NVR, IP camera, or RTSP stream already open in another browser tab or window. |
| `URFD_BENCHMARK` | `Sample Clips` | Replay recorded fall and daily movement examples with no camera required. |
| `EDGE_NODE` | `Edge Device API` | Connect a dedicated edge computer or gateway using your workspace API key. |

### 1.3 Sample Clip Names (`GET /api/v1/samples` UI Mapping)

Map technical `clip_id` values cleanly in the frontend dropdown without breaking backend IDs:

| `clip_id` | Old Technical Label | Siluet Dropdown Label |
| :--- | :--- | :--- |
| `fall-16-cam0` | `URFD Holdout - Fall #16` | `Hallway Slip (Demo 1)` |
| `fall-17-cam0` | `URFD Holdout - Fall #17` | `Forward Trip (Demo 2)` |
| `fall-18-cam0` | `URFD Holdout - Fall #18` | `Sideways Collapse (Demo 3)` |
| `fall-19-cam0` | `URFD Holdout - Fall #19` | `Room Edge Fall (Demo 4)` |
| `adl-21-cam0` | `URFD Holdout - ADL #21` | `Normal Walk (Safe Demo 1)` |
| `adl-22-cam0` | `URFD Holdout - ADL #22` | `Pick Up Object (Safe Demo 2)` |
| `adl-23-cam0` | `URFD Holdout - ADL #23` | `Sit in Chair (Safe Demo 3)` |
| `adl-24-cam0` | `URFD Holdout - ADL #24` | `Tie Shoes (Safe Demo 4)` |

### 1.4 AI, Sensitivity & Posture Metrics

| Internal / Code Term | Siluet User-Facing Term | Notes |
| :--- | :--- | :--- |
| `ST-GCN` / `ST-GCN Activity & Fall Gate` | `Motion Pattern AI` / `Fall & Activity Monitor` | Keep `ST-GCN (ONNX)` inside `Technical & Model Audit` |
| `FALL GATE: 55%` / `Fall Gate Threshold` | `Alert Sensitivity` (`High` 40%, `Balanced` 55%, `Strict` 70%) | Show human preset names with optional percentage |
| `POST-FALL GATE CONFIRMED` | `Fall Confirmed` | Triggered when motion pattern and body drop both confirm a fall |
| `FALL_DETECTED` | `Fall Detected` | Incident event label |
| `ZONE_BREACH` | `Danger Zone Entry` | Incident event label |
| `POSTURE_CRITICAL` | `High-Risk Posture` | Incident event label |
| `RULA_DESK` | `Seated Desk Mode` | Used when desks obscure lower-body joints |
| `REBA_FULLBODY` | `Standing & Lifting Mode` | Full-body posture assessment |
| `RULA Score (1-7)` / `REBA Score (1-15)` | `Upper-Body Posture Risk (1-7)` / `Full-Body Posture Risk (1-15)` | Pair numeric score with plain status (`Safe`, `Needs Attention`, `High Risk`) |
| `SQUAT_FAST` | `Quick Crouch` | Activity label |
| `BENDING` | `Forward Bend` | Activity label |
| `NORMAL` | `Normal Activity` | Activity label |
| `OPEN` / `ACKNOWLEDGED` / `RESOLVED` | `Needs Review` / `Acknowledged` / `Resolved` | Incident triage statuses |
| `Simulate Fall` | `Run Alert Drill` | Button on Incidents page |
| `Export CSV` | `Export Safety Log (CSV)` | Button on Incidents page |
| `Inspect 3D Snapshot` | `Inspect 3D Posture Replay` | Button on Incidents page |

### 1.5 Starter Camera & Workspace Seeds (`backend/storage.py`)

| Old Default Seed | Siluet Starter Seed | `camera_id` (Preserved) |
| :--- | :--- | :--- |
| `ErgoSkeleton Facility Command` | `Siluet Safety Workspace` | `workspace_settings.id = 1` |
| `Lobby Entrance CCTV-01` | `Main Lobby` | `cam_lobby_01` |
| `Care Ward 3B CCTV-02` | `Care Wing Room 3B` | `cam_ward_02` |
| `Warehouse Bay A CCTV-03` | `Warehouse Bay A` | `cam_warehouse_03` |

---

## 2. Landing Page Copy Draft (`/`)

> **Audit Check:** Zero em dashes, zero eyebrow kickers, zero banned buzzwords, zero invented customer counts or testimonials. Every metric matches `models/audit_report.json` (`GET /api/v1/audit`).

### Top Navigation
- Brand: `Siluet`
- Links: `How it works` · `Spaces` · `Pricing` · `Privacy`
- Primary CTA: `Open Safety Monitor` (`/app`)

### Hero Section
- Status Pill (live bound to `/api/v1/health`): `System ready · Private on-device processing`
- **H1:** `Catch falls in seconds. Never record a face.`
- **Subcopy:** `Siluet turns any webcam, video file, or browser CCTV tab into a real-time fall and posture monitor. Video stays in your browser memory and disappears frame by frame, while only anonymous posture coordinates are checked for safety alerts.`
- **Primary CTA:** `Start Monitoring Free` (`/app`)
- **Secondary CTA:** `Try Live Webcam` (`/app?source=webcam`)

#### Right-Hand Interactive Privacy Switcher Card
- Toggle Tabs: `Privacy View` | `Room Context`
- **In `Privacy View`:**
  - Demo Selector: `Sample: Hallway Slip` | `Sample: Normal Walk`
  - Caption: `What Siluet checks: a 17-point posture skeleton and fall risk score. Zero faces, zero video files.`
- **In `Room Context`:**
  - Visual: `/brand/hero-care-room.png` with calm silhouette posture overlay
  - Caption: `What stays in your room: all camera pixels remain inside your browser tab and are discarded after each frame.`

### Verified Accuracy & Privacy Strip (Live from `/api/v1/audit`)
- `0 Bytes` · `Raw video saved or uploaded`
- `0%` · `False alarms in daily activity tests`
- `~1 ms` · `Detection speed per movement window`
- `86.4%` · `Holdout fall accuracy (ROC-AUC 0.8638)`

### How Privacy Works
- **H2:** `Built to protect dignity before a byte leaves the room`
- **Column 1: Stays on your device**
  - Heading: `Video never leaves your browser`
  - Body: `Your webcam, uploaded clip, or CCTV browser tab is analyzed directly in local browser memory. Raw frames are discarded immediately after each posture check, so no images or recordings exist to leak.`
- **Column 2: Triggers safety alerts**
  - Heading: `Only anonymous posture coordinates are checked`
  - Body: `Siluet sends a lightweight sequence of 17 joint positions to evaluate fall risk, danger-zone entry, and back strain. When a fall is confirmed, your team receives an instant alert on Slack, Discord, Telegram, or a custom webhook.`

### 4 Ways to Connect Any Camera
- **H2:** `Start with the cameras and screens you already have`
- **Card 1: Webcam**
  - `Plug in a USB webcam or use a laptop camera for instant room, desk, or bedside monitoring.`
- **Card 2: Video File**
  - `Drop in an MP4, WebM, or MOV clip to test fall sensitivity locally without uploading video to any server.`
- **Card 3: Screen or CCTV Tab**
  - `Share any browser tab running an existing NVR, Hikvision/Dahua web player, or RTSP stream.`
- **Card 4: Edge Device API**
  - `Send anonymous 17-joint posture windows from dedicated mini-PCs or room gateways with a workspace API key.`

### Built for Real Spaces (Tabbed Showcase)
- **H2:** `Built for real spaces`
- **Tab 1: Senior Care**
  - Headline: `Fall protection without cameras watching residents`
  - Body: `Monitor hallways and shared lounges in Skeleton Only or Privacy Blur mode. Families and residents keep their privacy, while care staff get immediate fall alerts and 3D posture replay for handoffs.`
- **Tab 2: Clinics & Wards**
  - Headline: `Calm triage for busy daytime rounds and quiet night shifts`
  - Body: `Switch to Night-Shift dark mode at dim nursing stations. Every confirmed fall logs a Needs Review incident that staff can acknowledge, annotate, and resolve across shift changes.`
- **Tab 3: Warehouses & Safety** (paired with `/brand/usecase-warehouse.png`)
  - Headline: `Spot slips, heavy lifting strain, and restricted zone entries`
  - Body: `Draw a custom Danger Zone around forklifts or machinery bays. Track full-body lifting posture without turning the warehouse floor into a surveillance feed.`
- **Tab 4: Ergonomic Offices**
  - Headline: `Posture checks that adapt when desks block the camera`
  - Body: `When a desk hides knees and ankles, Siluet automatically switches to Seated Desk Mode so neck and upper-back strain readings stay accurate.`

### Honest Pricing
- **H2:** `Simple, transparent pricing`
- **Tier 1: Community** · `Free`
  - Best for home caregivers, safety evaluations, and single-room checks.
  - Includes: up to 2 rooms or feeds, all 4 connection methods, all 3 privacy shields, local incident log, and CSV safety export.
  - CTA: `Start Free` (`/app`)
- **Tier 2: Facility Pro** · `$49 / month`
  - Best for care homes, clinics, and warehouse safety teams.
  - Includes: up to 16 rooms, custom Danger Zone polygons, Slack, Discord, Telegram, and webhook alerts, plus printable safety reports.
  - CTA: `Configure Workspace` (`/app/settings`)
- **Tier 3: Enterprise On-Prem** · `Custom`
  - Best for hospital networks and regulated industrial sites.
  - Includes: unlimited rooms, self-hosted Docker deployment, API key rotation, and custom sensitivity tuning.
  - CTA: `Open API Docs` (`/docs`)

### Footer
- Left: `<BrandMark /> Siluet` · `Private fall detection and posture safety monitoring.`
- Attribution: `Powered by ErgoSkeleton 3D Engine`
- Links: `Live Safety Monitor` (`/app`) · `Rooms & Cameras` (`/app/cameras`) · `Safety Incidents` (`/app/incidents`) · `API Docs` (`/docs`)

---

## 3. First-Run Onboarding Wizard Copy (`/app` Modal)

Persisted in `localStorage` (`siluet_onboarded`). Skippable at any step (`Skip setup for now`) and reopenable from the sidebar or Settings (`Run Setup Wizard`).

### Step 1: Choose your space
- **Title:** `Where are you monitoring today?`
- **Subtitle:** `We will adjust your workspace name and alert sensitivity to match your environment.`
- **Options:**
  1. `Home & Senior Care` -> Workspace name: `Home Care Workspace`, Sensitivity: `High (40%)`
  2. `Clinic or Hospital` -> Workspace name: `Care Ward Workspace`, Sensitivity: `Balanced (55%)`
  3. `Warehouse Safety` -> Workspace name: `Warehouse Safety Workspace`, Sensitivity: `Balanced (55%)`
  4. `Ergonomic Office` -> Workspace name: `Office Posture Workspace`, Sensitivity: `Strict (70%)`
- **Primary Button:** `Continue`

### Step 2: Choose your privacy shield
- **Title:** `How should people appear on screen?`
- **Subtitle:** `Raw video always stays inside your browser. Pick how the live preview looks to operators.`
- **Options:**
  1. `Skeleton Only (Recommended)` · `Hides video completely and shows only a clean stick-figure posture view.`
  2. `Privacy Blur` · `Keeps the room layout softly visible while obscuring faces and clothing details.`
  3. `Local Video` · `Shows your live camera feed locally in this browser tab with posture guides.`
- **Primary Button:** `Continue`

### Step 3: Connect your first feed
- **Title:** `Pick how you want to start`
- **Subtitle:** `You can switch sources anytime from the top bar of the Safety Monitor.`
- **Options:**
  1. `Sample Clips (Instant Demo)` · `Replay real fall and walking examples right now with no camera needed.`
  2. `Webcam` · `Use your laptop or USB camera immediately.`
  3. `Video File` · `Test a local MP4, WebM, or MOV video without uploading it.`
  4. `Screen / CCTV Tab` · `Monitor an IP camera or NVR already open in another browser tab.`
- **Primary Button:** `Open Safety Monitor`

---

## 4. Quick-Start Checklist Copy (Dismissible on `/app`)

Shown at the top of `LiveMonitorPage` until dismissed (`siluet_checklist_dismissed`) or completed:
- **Heading:** `Quick-start checklist`
- **Items:**
  1. `Pick a room and privacy shield` (auto-checked once a room & shield are active)
  2. `Connect a feed or play a sample clip` (auto-checked when playback or live stream runs)
  3. `Test an alert channel or run an alert drill` (links to `/app/settings` or `/app/incidents`)
- **Action:** `Dismiss`
