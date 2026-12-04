# Siluet: Product Vision, Personas & Privacy Positioning

> **Siluet** (*Powered by ErgoSkeleton Engine*) turns any standard camera, browser tab, or video file into real-time fall detection and posture safety monitoring.
> **Core promise:** Catch falls in seconds. Never record a face.

---

## 1. Product Vision & Strategic Positioning

Traditional safety monitoring forces facilities into an uncomfortable tradeoff: either install expensive proprietary hardware (such as wall-mounted radar units) or stream identifiable CCTV video to cloud servers where faces, patients, and employees are recorded and stored.

**Siluet eliminates that tradeoff.** Video frames are processed locally in volatile browser memory using WebAssembly 3D pose estimation (`@mediapipe/tasks-vision`). Raw images never touch disk, never cross the network, and are discarded every animation frame. Only anonymous 17-joint 3D posture coordinates (~2.4 to 3.1 KB per movement window) reach the Siluet engine to classify falls, danger-zone entries, and ergonomic strain in ~1 ms on standard CPU infrastructure.

### Competitive Differentiation

| Approach | Hardware Needed | Video / Image Retention | Primary Strength |
| :--- | :--- | :--- | :--- |
| **Cloud Video Surveillance (e.g. Verkada)** | Proprietary cameras + NVR/cloud | Stores continuous HD video clips in cloud | Facility security & retrospective video lookup |
| **Clinical Fall Video (e.g. SafelyYou)** | Dedicated room camera hardware | Deletes normal video; saves fall-event video clips | Root-cause clinical review via recorded fall footage |
| **RF Radar Sensors (e.g. Vayyar Care)** | Proprietary 4D radar units per room | Zero optical lens | Works in total darkness and bathrooms |
| **Ambient Edge Sensors (e.g. Teton.ai)** | Dedicated bedside/room hardware | Local edge processing; staff workflow focus | Proactive nursing workflows in hospitals & care homes |
| **Siluet (Powered by ErgoSkeleton)** | **Zero new hardware** (works with webcam, local video, RTSP/VMS tab, or edge node) | **Zero bytes of raw video saved anywhere** (only 17-joint 3D posture snapshots) | Instant deployment on existing screens/cameras with strict data minimization |

---

## 2. Target Personas

### 2.1 Senior Care Manager (Assisted Living & Memory Care)
- **Context:** Oversees 20 to 120 residents across dayrooms, corridors, and shared wings; faces chronic staff shortages during evening and night shifts.
- **Core Frustrations:** Residents forget or refuse wearable panic pendants. Families push back against wall cameras inside private living areas. False alarms from sitting down quickly cause alert fatigue.
- **What Success Looks Like:** Immediate hallway or room fall notifications on Slack, Telegram, or nurse-station browser tabs, with 3D wireframe posture replay showing *how* the resident fell without exposing their body or face on a screen.

### 2.2 Hospital Ward Nurse / Charge Nurse
- **Context:** Works bright daytime rounds and dim night-shift station desks (`Night-Shift` dark theme). Needs calm, scannable status at a glance without noisy dashboards.
- **Core Frustrations:** Cannot watch 8 camera feeds continuously. Needs to tell a genuine fall apart from normal bending or sitting, and needs a fast handoff log (`Needs Review` -> `Acknowledged` -> `Resolved`) across shift changes.
- **What Success Looks Like:** High-contrast alert banner with audible tone only when both movement pattern and body drop confirm a fall, plus one-click CSV safety logs for shift handoffs.

### 2.3 Warehouse & Industrial Safety Lead (K3 / HSE)
- **Context:** Manages loading bays, packing stations, and forklift corridors under occupational health and safety regulations (OSHA / Indonesian K3).
- **Core Frustrations:** Labor unions and frontline workers reject "Big Brother" surveillance cameras watching them all day. Safety teams still need to catch sudden collapses, dangerous perimeter entries, and repetitive back strain from heavy lifting.
- **What Success Looks Like:** Setting `Skeleton Only` or `Privacy Blur` mode so workers see that faces and badges are never monitored, drawing a Danger Zone boundary around active machinery, and exporting printable posture risk reports for K3 compliance audits.

### 2.4 Family Caregiver
- **Context:** Looking after an aging parent at home while working from another room or checking in remotely.
- **Core Frustrations:** Enterprise care hardware costs hundreds of dollars per room and requires technician installation. Parents do not want a recording camera in their living room.
- **What Success Looks Like:** Opening a browser on an existing laptop or tablet, picking `Home & Senior Care` in the 3-step setup wizard, turning on `Skeleton Only`, and receiving an instant Telegram or audio alert if a fall occurs.

---

## 3. Core Jobs-to-be-Done (JTBD)

1. **Instant Fall Triage:** *"When a resident or lone worker falls out of direct sight, notify the response team within seconds with enough posture context to act, without storing identifiable video."*
   - **Siluet Delivery:** Live browser pose extraction + 45-frame movement pattern classification + dual biomechanical confirmation (`trunk >= 36 deg` or rapid hip drop), with audio/browser alerts and Discord/Slack/Telegram/webhook dispatch.
2. **Dignity-Preserving Monitoring:** *"When monitoring shared wards or private care spaces, give staff confidence that someone is safe while proving to residents and employees that no face is recorded."*
   - **Siluet Delivery:** Three explicit Privacy Shields (`Skeleton Only`, `Privacy Blur`, `Local Video`) where raw video stays strictly in browser RAM even in `Local Video` mode.
3. **Zero-Hardware Camera Onboarding:** *"When evaluating fall detection or connecting an existing RTSP/VMS feed, get running in under 60 seconds using devices we already own."*
   - **Siluet Delivery:** Four live input modes (`Webcam`, `Video File`, `Screen / CCTV Tab`, and built-in `Sample Clips` for instant testing without hardware).
4. **Hazard Zone & Ergonomic Prevention:** *"When workers enter restricted machinery zones or hold unsafe lifting/desk postures, flag the risk early and produce auditable safety summaries."*
   - **Siluet Delivery:** Interactive Danger Zone polygon drawing per room, automatic seated vs standing posture scoring (RULA/REBA with desk occlusion guard), and printable safety reports.

---

## 4. Honest Privacy & Compliance Positioning (UU PDP & GDPR)

Siluet is engineered around **data minimization by architecture**, not just a privacy policy checkbox.

### What Never Leaves Your Device
- **Raw Video & Images:** `0 bytes` of JPEG, PNG, MP4, or WebM frames are ever written to disk, sent to the Siluet API, or stored in SQLite.
- **Facial Embeddings & Biometrics:** Siluet uses general body posture landmarks only. It never performs facial recognition, age/gender estimation, or identity matching.
- **Audio:** No microphone audio is captured or analyzed.

### What Siluet Stores (Transparent Disclosure)
To provide incident triage, alert deduplication, and safety reporting, the Siluet backend stores only:
1. **Room & Sensor Metadata:** User-defined room name, location label, privacy mode, sensitivity threshold, cooldown window, and optional normalized Danger Zone polygon coordinates.
2. **Incident Records:** Timestamp, room name, event type (`FALL_DETECTED`, `ZONE_BREACH`, `POSTURE_CRITICAL`), fall probability, posture risk score, trunk/neck angles, triage status, operator notes, and a single anonymized 17-joint 3D wireframe snapshot (`skeleton_snapshot_json`) for 3D posture replay.
3. **Aggregated Session Summaries:** Duration, mean neck/trunk angles, average posture score, high-risk percentage, and fall count per saved safety report.
4. **Webhook Configuration & Delivery Logs:** Provider, SSRF-validated destination URL, HTTP status code, and timestamp.

### Regulatory Alignment
- **Indonesia UU No. 27 Tahun 2022 (UU PDP):** Supports Article 16 principles of purpose limitation and data minimization by converting optical video in volatile client RAM into anonymous skeletal geometry before transmission, avoiding retention of identifiable visual personal data (`Data Pribadi Spesifik` / biometric imagery).
- **EU GDPR (Art. 5(1)(c) Data Minimization & Art. 25 Data Protection by Design):** Minimizes personal data exposure at the capture boundary so facilities can fulfill duty-of-care safety monitoring without building surveillance video archives.
- **Security Hardening:** Outbound webhook targets undergo strict SSRF validation (blocking `http`/`https` loopback, RFC 1918 private networks, link-local, multicast, and cloud metadata IPs such as `169.254.169.254`) both at save time and immediately before dispatch.

*Note: Compliance depends on how an organization configures and operates the system (for example, posting clear workplace/care-home signage and securing access to the Siluet console). Siluet provides the technical architecture to eliminate raw video storage.*
