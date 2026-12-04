import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  Camera,
  Check,
  Cpu,
  Lock,
  Menu,
  Pause,
  Play,
  ShieldCheck,
  Sliders,
  X,
} from "lucide-react";
import { Avatar3DCanvas } from "../components/Avatar3DCanvas";
import { fetchAudit, fetchHealth, fetchSamplePlayback, fetchSamples } from "../lib/api";
import type {
  AuditReport,
  HealthResponse,
  SampleClipSummary,
  SamplePlaybackResponse,
} from "../types/ergoskeleton";

const DEFAULT_EDGES = [
  [0, 1], [0, 2], [1, 3], [2, 4], [3, 4], [3, 5], [5, 7], [4, 6], [6, 8],
  [3, 9], [4, 10], [9, 10], [9, 11], [11, 13], [13, 15], [10, 12], [12, 14], [14, 16],
];

const PIPELINE_STEPS = [
  {
    code: "01",
    title: "Browser RAM Pose Extraction",
    detail:
      "MediaPipe Tasks Vision (0.10.18 WASM) extracts 33 BlazePose landmarks locally at up to 30 FPS and maps them to 17 canonical joints. Raw pixels are discarded after each animation tick.",
    spec: "0 bytes raw video stored · GPU with automatic CPU fallback",
  },
  {
    code: "02",
    title: "Torso-Normalized 3D Tensor & ST-GCN Gate",
    detail:
      "Joints are centered at mid-hip and scaled by torso length, streamed as a 15 to 45 frame window (~3.1 KB) to the 367 KB ST-GCN ONNX model with biomechanical fall gating.",
    spec: "fall_prob >= threshold AND (trunk >= 36° OR |hip_vel_y| >= 0.045)",
  },
  {
    code: "03",
    title: "Alerting, Snapshots & Audit Trail",
    detail:
      "Confirmed falls, RULA posture alerts, or ROI Danger Zone breaches trigger Web Audio chimes, browser notifications, SQLite incident logs (17x3 skeleton only), and outbound webhooks.",
    spec: "SSRF-guarded Discord, Slack, Telegram & Generic webhooks",
  },
];

const PRIVACY_SPECS = [
  {
    id: "PRIVACY_WIREFRAME",
    label: "Privacy Wireframe (Default)",
    summary:
      "Draws only the 17-joint strain-colored skeleton and bounding box over a dark obsidian grid. Zero video pixels are painted onto the monitoring canvas.",
    guarantee: "Ideal for care bedrooms, locker corridors, and strict UU PDP / GDPR zones.",
  },
  {
    id: "PRIVACY_SILHOUETTE",
    label: "Privacy Silhouette",
    summary:
      "Renders heavy 24px spatial blur with darkened luminance underneath a solid skeletal mask so room layout remains legible while faces and badges are unreadable.",
    guarantee: "Useful for shared warehouse aisles where doorway/forklift context helps triage.",
  },
  {
    id: "OPERATOR_LIVE",
    label: "Operator Local Preview",
    summary:
      "Displays the local browser video feed beneath the HUD, bounding box, and ROI Danger Zone polygon with an explicit zero-transmission badge.",
    guarantee: "Raw pixels remain strictly inside the operator's browser tab RAM.",
  },
];

export function LandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [audit, setAudit] = useState<AuditReport | null>(null);
  const [samples, setSamples] = useState<SampleClipSummary[]>([]);
  const [selectedClipId, setSelectedClipId] = useState<string>("");
  const [playback, setPlayback] = useState<SamplePlaybackResponse | null>(null);
  const [frameIdx, setFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [activePrivacyTab, setActivePrivacyTab] = useState<string>("PRIVACY_WIREFRAME");

  useEffect(() => {
    fetchHealth().then(setHealth).catch(() => {});
    fetchAudit().then(setAudit).catch(() => {});
    fetchSamples()
      .then((list) => {
        setSamples(list);
        const firstFall = list.find((c) => c.true_label === "fall") ?? list[0];
        if (firstFall) {
          setSelectedClipId(firstFall.clip_id);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedClipId) return;
    fetchSamplePlayback(selectedClipId)
      .then((pb) => {
        setPlayback(pb);
        setFrameIdx(0);
        setPlaying(true);
      })
      .catch(() => {});
  }, [selectedClipId]);

  useEffect(() => {
    if (!playing || !playback || playback.frames.length === 0) return;
    const ms = Math.max(28, Math.round(1000 / Math.max(10, playback.fps)));
    const id = setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % playback.frames.length);
    }, ms);
    return () => clearInterval(id);
  }, [playing, playback]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileMenuOpen]);

  const curFrame = playback?.frames[frameIdx] ?? null;
  const fallClip = samples.find((s) => s.true_label === "fall");
  const adlClip = samples.find((s) => s.true_label === "adl");
  const activePrivacySpec =
    PRIVACY_SPECS.find((p) => p.id === activePrivacyTab) ?? PRIVACY_SPECS[0];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Sticky Navigation */}
      <header className="sticky top-0 z-40 border-b border-slate-800/90 bg-slate-950/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/35">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <span className="font-display text-base font-bold tracking-tight text-white">
                ErgoSkeleton
              </span>
              <span className="ml-2 hidden font-mono text-[11px] text-slate-400 sm:inline">
                Privacy-First AI CCTV
              </span>
            </div>
          </Link>

          <nav aria-label="Primary navigation" className="hidden items-center gap-6 text-xs font-medium text-slate-300 md:flex">
            <a href="#features" className="transition hover:text-white">
              Features
            </a>
            <a href="#pipeline" className="transition hover:text-white">
              Architecture
            </a>
            <a href="#use-cases" className="transition hover:text-white">
              Use Cases
            </a>
            <a href="#pricing" className="transition hover:text-white">
              Pricing
            </a>
            <a href="/docs" className="transition hover:text-cyan-300">
              API Docs
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <Link
              to="/app"
              className="hidden min-h-10 items-center rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400 sm:inline-flex"
            >
              Open Live Console
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-200 md:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-slate-800 bg-slate-950 px-4 py-4 md:hidden">
            <nav aria-label="Mobile navigation" className="flex flex-col gap-2 text-sm font-medium text-slate-200">
              <a
                href="#features"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-11 items-center rounded-lg px-3 hover:bg-slate-900"
              >
                Features
              </a>
              <a
                href="#pipeline"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-11 items-center rounded-lg px-3 hover:bg-slate-900"
              >
                Architecture
              </a>
              <a
                href="#use-cases"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-11 items-center rounded-lg px-3 hover:bg-slate-900"
              >
                Use Cases
              </a>
              <a
                href="#pricing"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-11 items-center rounded-lg px-3 hover:bg-slate-900"
              >
                Pricing
              </a>
              <a
                href="/docs"
                className="flex min-h-11 items-center rounded-lg px-3 hover:bg-slate-900"
              >
                API Docs
              </a>
              <Link
                to="/app"
                className="mt-2 flex min-h-11 items-center justify-center rounded-lg bg-cyan-500 px-4 font-semibold text-slate-950"
              >
                Open Live Console
              </Link>
            </nav>
          </div>
        )}
      </header>

      <main>
        {/* Hero Section */}
        <section className="border-b border-slate-800/80 py-12 sm:py-16 lg:py-20">
          <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-6">
              <div className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-1.5 font-mono text-[11px] text-slate-300">
                <span
                  className={`h-2 w-2 rounded-full ${
                    health?.status === "ok" ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                />
                <span>
                  {health
                    ? `EDGE ENGINE ONLINE · ${health.privacy_mode} · AUDIT ${health.audit_verdict}`
                    : "CHECKING EDGE ENGINE STATUS..."}
                </span>
              </div>

              <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-5xl sm:leading-[1.08]">
                AI CCTV Fall Detection Without Recording a Single Pixel
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-slate-300">
                Browser-side MediaPipe 3D pose extraction reduces webcam, video upload, or RTSP tab
                feeds into a 17-joint skeleton in RAM, then evaluates fall risk and RULA/REBA posture
                with a {audit ? `${audit.vps_suitability.onnx_size_kb} KB` : "367 KB"} ONNX ST-GCN
                engine on CPU.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to="/app"
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400"
                >
                  <Activity className="h-4 w-4" aria-hidden="true" />
                  Launch Live Console
                </Link>
                <Link
                  to="/app?autostart=webcam"
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-5 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-slate-600 hover:bg-slate-800"
                >
                  <Camera className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  Start Webcam Demo
                </Link>
              </div>

              <p className="font-mono text-xs text-slate-400">
                UU PDP (Law No. 27/2022) &amp; GDPR Art. 5(1)(c) data minimization: 0 bytes of raw
                imagery touch disk or object storage.
              </p>
            </div>

            {/* Interactive 3D Wireframe CCTV Preview Widget */}
            <div className="space-y-3 lg:col-span-6">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {fallClip && (
                      <button
                        type="button"
                        onClick={() => setSelectedClipId(fallClip.clip_id)}
                        className={`min-h-9 rounded-lg px-3 py-1 text-xs font-medium ring-1 transition ${
                          selectedClipId === fallClip.clip_id
                            ? "bg-rose-500/20 text-rose-200 ring-rose-500/50"
                            : "bg-slate-950 text-slate-300 ring-slate-800 hover:bg-slate-800"
                        }`}
                      >
                        Preview Fall ({fallClip.display_name})
                      </button>
                    )}
                    {adlClip && (
                      <button
                        type="button"
                        onClick={() => setSelectedClipId(adlClip.clip_id)}
                        className={`min-h-9 rounded-lg px-3 py-1 text-xs font-medium ring-1 transition ${
                          selectedClipId === adlClip.clip_id
                            ? "bg-emerald-500/20 text-emerald-200 ring-emerald-500/50"
                            : "bg-slate-950 text-slate-300 ring-slate-800 hover:bg-slate-800"
                        }`}
                      >
                        Preview Normal ADL ({adlClip.display_name})
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setPlaying((v) => !v)}
                    aria-label={playing ? "Pause preview playback" : "Play preview playback"}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-slate-950 px-3 py-1 font-mono text-xs text-cyan-300 ring-1 ring-slate-800 hover:bg-slate-800"
                  >
                    {playing ? (
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {playing ? "Pause" : "Play"}
                  </button>
                </div>

                <Avatar3DCanvas
                  pts={curFrame?.pts ?? []}
                  strain={curFrame?.kinematics.joint_strain ?? []}
                  boneEdges={playback?.bone_edges ?? DEFAULT_EDGES}
                  fallAlert={curFrame?.post_fall_alert ?? false}
                  fpsLabel={`${playback?.fps ?? 30} FPS Holdout`}
                  payloadBytes={2448}
                  title="Live URFD 3D CCTV Preview"
                  heightClass="h-[290px]"
                />

                <div className="grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
                  <div className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2">
                    <div className="text-[10px] text-slate-400">CLASSIFICATION</div>
                    <div
                      className={`mt-0.5 font-bold ${
                        curFrame?.post_fall_alert ? "text-rose-400" : "text-emerald-400"
                      }`}
                    >
                      {curFrame?.predicted_class ?? "LOADING"}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2">
                    <div className="text-[10px] text-slate-400">FALL PROBABILITY</div>
                    <div className="mt-0.5 font-bold text-white">
                      {curFrame ? `${Math.round(curFrame.fall_prob * 100)}%` : "0%"}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2">
                    <div className="text-[10px] text-slate-400">RULA / TRUNK</div>
                    <div className="mt-0.5 font-bold text-cyan-300">
                      {curFrame
                        ? `RULA ${curFrame.kinematics.rula_score} · ${curFrame.kinematics.trunk_flexion_deg.toFixed(0)}°`
                        : "RULA 1"}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Live Audited Proof Strip */}
        <section aria-label="Audited model benchmarks" className="border-b border-slate-800/80 bg-slate-900/35 py-8">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                <div className="font-mono text-[11px] text-slate-400">URFD HOLDOUT ROC-AUC</div>
                <div className="mt-1 font-display text-2xl font-bold text-emerald-400 tabular-nums">
                  {audit ? audit.urfd_benchmark.stgcn_roc_auc.toFixed(4) : "Loading..."}
                </div>
                <div className="mt-1 text-xs text-slate-400">
                  {audit
                    ? `vs ${audit.urfd_benchmark.kinematic_baseline_roc_auc.toFixed(4)} kinematic baseline`
                    : "Reading /api/v1/audit"}
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                <div className="font-mono text-[11px] text-slate-400">GATED ADL FALSE POSITIVE RATE</div>
                <div className="mt-1 font-display text-2xl font-bold text-cyan-400 tabular-nums">
                  {audit
                    ? `${(audit.urfd_benchmark.stgcn_gated_fpr_adl * 100).toFixed(2)}%`
                    : "Loading..."}
                </div>
                <div className="mt-1 text-xs text-slate-400">
                  {audit
                    ? `${audit.urfd_benchmark.unseen_holdout_clips_accuracy} unseen clips accuracy`
                    : "Post-fall kinematic gate"}
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                <div className="font-mono text-[11px] text-slate-400">ONNX CPU FOOTPRINT</div>
                <div className="mt-1 font-display text-2xl font-bold text-white tabular-nums">
                  {audit ? `${audit.vps_suitability.onnx_size_kb} KB` : "Loading..."}
                </div>
                <div className="mt-1 text-xs text-slate-400">
                  {audit
                    ? `${audit.vps_suitability.cpu_median_ms} ms median / ${audit.vps_suitability.cpu_p95_ms} ms p95`
                    : "CPU inference latency"}
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                <div className="font-mono text-[11px] text-slate-400">RAW VIDEO PERSISTED</div>
                <div className="mt-1 font-display text-2xl font-bold text-amber-300 tabular-nums">
                  0 Bytes
                </div>
                <div className="mt-1 text-xs text-slate-400">
                  Only 17-joint 3D skeletal tensors cross the network
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Problem vs Solution + 3-Step Pipeline */}
        <section id="pipeline" className="border-b border-slate-800/80 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-12">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-5">
                <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">
                  Decouple Perception From Classification
                </h2>
                <p className="text-sm leading-relaxed text-slate-300">
                  Conventional AI CCTV ships full HD video streams to central GPU servers. That
                  burns upload bandwidth, exposes private rooms and worker faces, and creates
                  biometric storage liabilities under UU PDP and GDPR.
                </p>
                <p className="text-sm leading-relaxed text-slate-300">
                  ErgoSkeleton performs pose estimation inside the operator browser or edge node
                  memory. The backend receives only torso-normalized 17x3 coordinates (~3 KB per
                  45-frame window) and executes ST-GCN inference on standard CPU hardware.
                </p>
              </div>

              <div className="space-y-4 lg:col-span-7">
                {PIPELINE_STEPS.map((step) => (
                  <div
                    key={step.code}
                    className="rounded-xl border border-slate-800 bg-slate-900/50 p-5"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xs font-bold text-cyan-400">
                          STEP {step.code}
                        </span>
                        <h3 className="font-display text-base font-semibold text-white">
                          {step.title}
                        </h3>
                      </div>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-slate-300">{step.detail}</p>
                    <div className="mt-3 font-mono text-[11px] text-emerald-300">{step.spec}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Feature Explorer: 3 Privacy Modes & 4 Real Input Sources */}
        <section id="features" className="border-b border-slate-800/80 bg-slate-900/25 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-10">
            <div className="max-w-2xl space-y-2">
              <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">
                Built for Real Browser CCTV Feeds
              </h2>
              <p className="text-sm text-slate-300">
                Connect a USB webcam, analyze recorded MP4/WebM footage locally, capture any RTSP
                or VMS browser tab, or replay unseen URFD benchmark clips across three privacy
                render modes.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-7">
                <div className="flex flex-wrap gap-2" role="tablist" aria-label="Privacy render modes">
                  {PRIVACY_SPECS.map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      role="tab"
                      aria-selected={activePrivacyTab === mode.id}
                      onClick={() => setActivePrivacyTab(mode.id)}
                      className={`min-h-10 rounded-lg px-3.5 py-2 font-mono text-xs font-semibold ring-1 transition ${
                        activePrivacyTab === mode.id
                          ? "bg-cyan-500/20 text-cyan-200 ring-cyan-500/50"
                          : "bg-slate-950 text-slate-300 ring-slate-800 hover:bg-slate-900"
                      }`}
                    >
                      {mode.id}
                    </button>
                  ))}
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950 p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-lg font-semibold text-white">
                      {activePrivacySpec.label}
                    </h3>
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-emerald-300">
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" /> 0B Server Video
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-300">
                    {activePrivacySpec.summary}
                  </p>
                  <p className="rounded-lg border border-slate-800 bg-slate-900/70 px-4 py-3 font-mono text-xs text-cyan-300">
                    {activePrivacySpec.guarantee}
                  </p>
                  <div className="pt-1">
                    <Link
                      to="/app"
                      className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white ring-1 ring-slate-700 hover:bg-slate-800"
                    >
                      Test {activePrivacySpec.id} in Live Monitor
                    </Link>
                  </div>
                </div>
              </div>

              <div className="space-y-3 lg:col-span-5">
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-5 space-y-4">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                    <Sliders className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                    Supported Input Streams
                  </div>
                  <ul className="space-y-3 text-sm text-slate-300">
                    <li className="border-b border-slate-800/80 pb-2.5">
                      <span className="font-semibold text-white">Live Webcam CCTV:</span> Device
                      selector, 640x480 / 1280x720 resolution, mirror toggle, and automatic MediaPipe
                      CPU fallback.
                    </li>
                    <li className="border-b border-slate-800/80 pb-2.5">
                      <span className="font-semibold text-white">CCTV Video Upload:</span> Local
                      MP4/WebM/MOV playback via object URL with scrubber, loop toggle, and zero
                      server upload.
                    </li>
                    <li className="border-b border-slate-800/80 pb-2.5">
                      <span className="font-semibold text-white">Screen / RTSP Tab Capture:</span>{" "}
                      Monitor any browser VMS or IP camera player tab via{" "}
                      <code className="font-mono text-xs text-cyan-300">getDisplayMedia</code>.
                    </li>
                    <li>
                      <span className="font-semibold text-white">URFD Holdout Edge Stream:</span>{" "}
                      Replay all 8 unseen benchmark clips with frame-by-frame 3D twin sync.
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Real-World Use Cases */}
        <section id="use-cases" className="border-b border-slate-800/80 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
            <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">
              Operational Use Cases
            </h2>

            <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-900/40">
              <div className="grid grid-cols-1 gap-4 p-6 md:grid-cols-12 md:items-center">
                <div className="font-mono text-xs font-semibold text-emerald-400 md:col-span-3">
                  ELDERLY CARE &amp; WARDS
                </div>
                <div className="text-sm text-slate-200 md:col-span-6">
                  Detect bedroom and corridor falls in real time without exposing residents to
                  recorded camera footage. Wireframe and silhouette modes protect dignity while
                  delivering instant audio and Discord/Slack/Telegram alerts.
                </div>
                <div className="font-mono text-xs text-slate-400 md:col-span-3 md:text-right">
                  Mode: PRIVACY_WIREFRAME
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 p-6 md:grid-cols-12 md:items-center">
                <div className="font-mono text-xs font-semibold text-amber-300 md:col-span-3">
                  INDUSTRIAL K3 &amp; WAREHOUSES
                </div>
                <div className="text-sm text-slate-200 md:col-span-6">
                  Track heavy-lift trunk flexion via REBA_FULLBODY, detect sudden collapses, and
                  draw custom ROI Danger Zone polygons around forklifts or machinery perimeters to
                  trigger ZONE_BREACH incidents.
                </div>
                <div className="font-mono text-xs text-slate-400 md:col-span-3 md:text-right">
                  Mode: REBA_FULLBODY + ROI
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 p-6 md:grid-cols-12 md:items-center">
                <div className="font-mono text-xs font-semibold text-cyan-300 md:col-span-3">
                  CONTROL ROOMS &amp; DESKS
                </div>
                <div className="text-sm text-slate-200 md:col-span-6">
                  When desks occlude knees and ankles (joint visibility below 0.5), the occlusion
                  guard switches from REBA_FULLBODY to RULA_DESK automatically and logs neck/trunk
                  flexion for K3 ergonomic reports.
                </div>
                <div className="font-mono text-xs text-slate-400 md:col-span-3 md:text-right">
                  Mode: RULA_DESK Fallback
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing Tiers */}
        <section id="pricing" className="border-b border-slate-800/80 bg-slate-900/25 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
            <div className="max-w-xl space-y-2">
              <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">
                Deployment &amp; Licensing Tiers
              </h2>
              <p className="text-sm text-slate-300">
                Run the edge engine locally for free or deploy across multi-camera facilities with
                webhook alerting and printable K3 compliance reports.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Community Edge */}
              <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950 p-6 space-y-6">
                <div className="space-y-3">
                  <div className="font-mono text-xs font-semibold text-slate-400">COMMUNITY EDGE</div>
                  <div className="font-display text-3xl font-bold text-white">Free</div>
                  <p className="text-xs text-slate-400">
                    For evaluators, researchers, and single-workstation K3 checks.
                  </p>
                  <ul className="space-y-2 pt-2 text-xs text-slate-300">
                    <li className="flex items-start gap-2">
                      <Check className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                      Up to 2 browser or edge nodes
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                      All 4 input sources &amp; 3 privacy render modes
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                      Local SQLite incident log &amp; CSV export
                    </li>
                  </ul>
                </div>
                <Link
                  to="/app"
                  className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Launch Community Console
                </Link>
              </div>

              {/* Pro Facility */}
              <div className="flex flex-col justify-between rounded-xl border border-cyan-500/60 bg-slate-950 p-6 space-y-6">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-cyan-400">PRO FACILITY</span>
                    <span className="rounded bg-cyan-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-cyan-300">
                      MULTI-CAM SAAS
                    </span>
                  </div>
                  <div className="font-display text-3xl font-bold text-white">
                    $49 <span className="text-sm font-normal text-slate-400">/ month</span>
                  </div>
                  <p className="text-xs text-slate-400">
                    For clinics, care homes, and warehouse safety teams.
                  </p>
                  <ul className="space-y-2 pt-2 text-xs text-slate-300">
                    <li className="flex items-start gap-2">
                      <Check className="h-4 w-4 shrink-0 text-cyan-400" aria-hidden="true" />
                      Up to 16 CCTV nodes &amp; 2x2 Camera Wall
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="h-4 w-4 shrink-0 text-cyan-400" aria-hidden="true" />
                      Discord, Slack, Telegram &amp; Generic webhooks
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="h-4 w-4 shrink-0 text-cyan-400" aria-hidden="true" />
                      ROI Danger Zone polygons &amp; printable K3 PDF reports
                    </li>
                  </ul>
                </div>
                <Link
                  to="/app/cameras"
                  className="inline-flex min-h-11 items-center justify-center rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
                >
                  Configure Facility Cameras
                </Link>
              </div>

              {/* Enterprise On-Prem */}
              <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950 p-6 space-y-6">
                <div className="space-y-3">
                  <div className="font-mono text-xs font-semibold text-slate-400">
                    ENTERPRISE ON-PREM
                  </div>
                  <div className="font-display text-3xl font-bold text-white">Custom</div>
                  <p className="text-xs text-slate-400">
                    For factory networks, hospitals, and air-gapped infrastructure.
                  </p>
                  <ul className="space-y-2 pt-2 text-xs text-slate-300">
                    <li className="flex items-start gap-2">
                      <Check className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                      Unlimited edge nodes on Docker / Kubernetes
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                      Edge API key rotation &amp; custom ST-GCN thresholds
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                      UU PDP &amp; GDPR data minimization documentation
                    </li>
                  </ul>
                </div>
                <Link
                  to="/app/settings"
                  className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Inspect Edge API &amp; Settings
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Footer */}
      <footer className="bg-slate-950 py-10">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 px-4 sm:px-6 md:flex-row md:items-center">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-display text-sm font-bold text-white">
              <Cpu className="h-4 w-4 text-cyan-400" aria-hidden="true" />
              ErgoSkeleton Edge AI
            </div>
            <p className="text-xs text-slate-400">
              Zero raw video persistence. Browser MediaPipe WASM + CPU ST-GCN ONNX.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs text-slate-300">
            <Link to="/app" className="hover:text-white">
              Live Monitor
            </Link>
            <Link to="/app/cameras" className="hover:text-white">
              Camera Wall
            </Link>
            <Link to="/app/incidents" className="hover:text-white">
              Incidents
            </Link>
            <Link to="/app/analytics" className="hover:text-white">
              Analytics
            </Link>
            <a href="/docs" className="hover:text-cyan-300">
              API Docs
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
