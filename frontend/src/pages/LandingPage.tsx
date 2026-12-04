import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  Camera,
  Check,
  Cpu,
  EyeOff,
  Film,
  Lock,
  Menu,
  Monitor,
  Pause,
  Play,
  ShieldCheck,
  X,
} from "lucide-react";
import { Avatar3DCanvas } from "../components/Avatar3DCanvas";
import { BrandLockup } from "../components/BrandMark";
import { fetchAudit, fetchHealth, fetchSamplePlayback, fetchSamples } from "../lib/api";
import { humanActivityState, humanSampleName } from "../lib/labels";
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

const CONNECTION_METHODS = [
  {
    id: "webcam",
    title: "Webcam",
    detail:
      "Plug in a USB webcam or use a laptop camera for instant room, desk, or bedside monitoring.",
    icon: Camera,
  },
  {
    id: "video",
    title: "Video File",
    detail:
      "Drop in an MP4, WebM, or MOV clip to test fall sensitivity locally without uploading video to any server.",
    icon: Film,
  },
  {
    id: "screen",
    title: "Screen / CCTV Tab",
    detail:
      "Share any browser tab running an existing NVR, camera web player, or live stream.",
    icon: Monitor,
  },
  {
    id: "api",
    title: "Edge Device API",
    detail:
      "Send anonymous 17-joint posture windows from dedicated mini-PCs or room gateways with a workspace key.",
    icon: Cpu,
  },
];

const SPACES_SHOWCASE = [
  {
    id: "senior-care",
    label: "Senior Care",
    headline: "Fall protection without cameras watching residents",
    body: "Monitor hallways and shared lounges in Skeleton Only or Privacy Blur mode. Families and residents keep their privacy, while care staff get immediate fall alerts and 3D posture replay for shift handoffs.",
    note: "Recommended shield: Skeleton Only",
    image: "/brand/hero-care-room.png",
    imageAlt: "Sunlit senior care hallway with natural timber seating and warm plaster walls",
  },
  {
    id: "clinics",
    label: "Clinics & Wards",
    headline: "Calm triage for busy daytime rounds and quiet night shifts",
    body: "Switch to Night-Shift dark mode at dim nursing stations. Every confirmed fall logs a Needs Review alert that staff can acknowledge, annotate, and resolve across shift changes.",
    note: "Recommended mode: Daylight & Night-Shift toggle",
    image: "/brand/hero-care-room.png",
    imageAlt: "Bright clinic corridor designed for calm, non-intrusive patient safety",
  },
  {
    id: "warehouses",
    label: "Warehouses & Safety",
    headline: "Spot slips, heavy lifting strain, and restricted zone entries",
    body: "Draw a custom Danger Zone around forklifts or machinery bays. Track full-body lifting posture without turning the warehouse floor into a surveillance feed.",
    note: "Includes custom Danger Zone alerts",
    image: "/brand/usecase-warehouse.png",
    imageAlt: "Bright modern industrial warehouse floor with clearly marked green and yellow safety walkways",
  },
  {
    id: "offices",
    label: "Ergonomic Offices",
    headline: "Posture checks that adapt when desks block the camera",
    body: "When a desk hides knees and ankles, Siluet automatically switches to Seated Desk Mode so neck tilt and upper-back strain readings stay accurate.",
    note: "Automatic seated posture adaptation",
    image: "/brand/usecase-warehouse.png",
    imageAlt: "Clean industrial workbench and seated inspection stations in bright daylight",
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

  const [heroView, setHeroView] = useState<"privacy" | "room">("privacy");
  const [activeSpaceId, setActiveSpaceId] = useState<string>("senior-care");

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
    if (!playing || !playback || playback.frames.length === 0 || heroView !== "privacy") return;
    const ms = Math.max(28, Math.round(1000 / Math.max(10, playback.fps)));
    const id = setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % playback.frames.length);
    }, ms);
    return () => clearInterval(id);
  }, [playing, playback, heroView]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileMenuOpen]);

  const curFrame = playback?.frames[frameIdx] ?? null;
  const fallClip = samples.find((s) => s.clip_id === "fall-16-cam0") ?? samples.find((s) => s.true_label === "fall");
  const adlClip = samples.find((s) => s.clip_id === "adl-21-cam0") ?? samples.find((s) => s.true_label === "adl");
  const activeSpace = SPACES_SHOWCASE.find((s) => s.id === activeSpaceId) ?? SPACES_SHOWCASE[0];

  const falseAlarmDisplay = audit
    ? `${(audit.urfd_benchmark.stgcn_gated_fpr_adl * 100).toFixed(0)}%`
    : "0%";
  const speedDisplay = audit
    ? `~${Math.max(1, Math.round(audit.vps_suitability.cpu_median_ms))} ms`
    : "~1 ms";
  const accuracyDisplay = audit
    ? `${(audit.urfd_benchmark.stgcn_roc_auc * 100).toFixed(1)}%`
    : "86.4%";

  return (
    <div className="min-h-screen bg-[var(--bg-ground)] text-[var(--ink)]">
      {/* Sticky Header */}
      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link to="/" aria-label="Siluet home">
            <BrandLockup size={30} />
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-7 text-sm font-medium text-[var(--ink-muted)] md:flex"
          >
            <a href="#privacy" className="transition-colors hover:text-[var(--ink)]">
              How it works
            </a>
            <a href="#spaces" className="transition-colors hover:text-[var(--ink)]">
              Spaces
            </a>
            <a href="#pricing" className="transition-colors hover:text-[var(--ink)]">
              Pricing
            </a>
            <a href="#privacy" className="transition-colors hover:text-[var(--ink)]">
              Privacy
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <Link
              to="/app"
              className="hidden min-h-10 items-center rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)] sm:inline-flex"
            >
              Open Safety Monitor
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg-ground)] text-[var(--ink)] md:hidden"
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
          <div className="border-t border-[var(--border)] bg-[var(--bg-surface)] px-4 py-4 md:hidden">
            <nav aria-label="Mobile navigation" className="flex flex-col gap-1.5 text-sm font-medium">
              <a
                href="#privacy"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-11 items-center rounded-xl px-3 text-[var(--ink)] hover:bg-[var(--bg-inset)]"
              >
                How it works
              </a>
              <a
                href="#spaces"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-11 items-center rounded-xl px-3 text-[var(--ink)] hover:bg-[var(--bg-inset)]"
              >
                Spaces
              </a>
              <a
                href="#pricing"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-11 items-center rounded-xl px-3 text-[var(--ink)] hover:bg-[var(--bg-inset)]"
              >
                Pricing
              </a>
              <a
                href="#privacy"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-11 items-center rounded-xl px-3 text-[var(--ink)] hover:bg-[var(--bg-inset)]"
              >
                Privacy
              </a>
              <Link
                to="/app"
                onClick={() => setMobileMenuOpen(false)}
                className="mt-2 flex min-h-11 items-center justify-center rounded-xl bg-[var(--primary)] px-4 font-semibold text-[var(--primary-ink)]"
              >
                Open Safety Monitor
              </Link>
            </nav>
          </div>
        )}
      </header>

      <main>
        {/* Asymmetric Editorial Hero */}
        <section className="border-b border-[var(--border)] py-12 sm:py-16 lg:py-20">
          <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-6">
              <h1
                className="font-display font-bold tracking-tight text-[var(--ink)]"
                style={{
                  fontSize: "clamp(2.25rem, 4.2vw, 3.6rem)",
                  lineHeight: 1.06,
                  textWrap: "balance",
                }}
              >
                Catch falls in seconds. Never record a face.
              </h1>

              <p className="max-w-[62ch] text-base leading-relaxed text-[var(--ink-muted)] sm:text-[17px]">
                Siluet turns any webcam, video file, or browser CCTV tab into a real-time fall and
                posture monitor. Video stays inside your browser memory and disappears frame by
                frame, while only anonymous posture coordinates are checked for safety alerts.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to="/app"
                  className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[var(--primary)] px-6 py-3 text-sm font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)]"
                >
                  <Activity className="h-4 w-4" aria-hidden="true" />
                  Start Monitoring Free
                </Link>
                <Link
                  to="/app?source=webcam"
                  className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-3 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--bg-inset)]"
                >
                  <Camera className="h-4 w-4 text-[var(--primary-text)]" aria-hidden="true" />
                  Try Live Webcam
                </Link>
              </div>

              <div className="pt-1">
                <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink-muted)]">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      health?.status === "ok" ? "bg-[var(--safe)]" : "bg-[var(--caution)]"
                    }`}
                  />
                  <span>
                    {health?.status === "ok"
                      ? "System ready · Private on-device processing"
                      : "Checking on-device safety engine..."}
                  </span>
                </div>
              </div>
            </div>

            {/* Right-Hand Interactive Privacy Switcher Monitor */}
            <div className="lg:col-span-6">
              <div className="surface-card space-y-3.5 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div
                    role="tablist"
                    aria-label="Hero privacy comparison"
                    className="inline-flex rounded-full border border-[var(--border)] bg-[var(--bg-inset)] p-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={heroView === "privacy"}
                      onClick={() => setHeroView("privacy")}
                      className={`min-h-9 rounded-full px-3.5 py-1 text-xs font-semibold transition-colors ${
                        heroView === "privacy"
                          ? "bg-[var(--primary)] text-[var(--primary-ink)]"
                          : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                      }`}
                    >
                      Privacy View
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={heroView === "room"}
                      onClick={() => setHeroView("room")}
                      className={`min-h-9 rounded-full px-3.5 py-1 text-xs font-semibold transition-colors ${
                        heroView === "room"
                          ? "bg-[var(--primary)] text-[var(--primary-ink)]"
                          : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                      }`}
                    >
                      Room Context
                    </button>
                  </div>

                  {heroView === "privacy" && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {fallClip && (
                        <button
                          type="button"
                          onClick={() => setSelectedClipId(fallClip.clip_id)}
                          aria-pressed={selectedClipId === fallClip.clip_id}
                          className={`min-h-9 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                            selectedClipId === fallClip.clip_id
                              ? "border-[var(--alert)] bg-[var(--alert-soft)] text-[var(--alert-text)]"
                              : "border-[var(--border)] bg-[var(--bg-ground)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                          }`}
                        >
                          {humanSampleName(fallClip.clip_id, fallClip.true_label)}
                        </button>
                      )}
                      {adlClip && (
                        <button
                          type="button"
                          onClick={() => setSelectedClipId(adlClip.clip_id)}
                          aria-pressed={selectedClipId === adlClip.clip_id}
                          className={`min-h-9 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                            selectedClipId === adlClip.clip_id
                              ? "border-[var(--safe)] bg-[var(--safe-soft)] text-[var(--safe)]"
                              : "border-[var(--border)] bg-[var(--bg-ground)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                          }`}
                        >
                          {humanSampleName(adlClip.clip_id, adlClip.true_label)}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPlaying((v) => !v)}
                        aria-label={playing ? "Pause sample playback" : "Play sample playback"}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-ground)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] hover:bg-[var(--bg-inset)]"
                      >
                        {playing ? (
                          <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  )}
                </div>

                {heroView === "privacy" ? (
                  <>
                    <Avatar3DCanvas
                      pts={curFrame?.pts ?? []}
                      strain={curFrame?.kinematics.joint_strain ?? []}
                      boneEdges={playback?.bone_edges ?? DEFAULT_EDGES}
                      fallAlert={curFrame?.post_fall_alert ?? false}
                      fpsLabel={`${playback?.fps ?? 30} FPS sample`}
                      title="What Siluet Checks"
                      heightClass="h-[290px]"
                    />

                    <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                      <div className="inset-panel px-3 py-2">
                        <div className="text-[11px] text-[var(--ink-muted)]">Activity</div>
                        <div
                          className={`mt-0.5 font-semibold ${
                            curFrame?.post_fall_alert ? "text-[var(--alert-text)]" : "text-[var(--safe)]"
                          }`}
                        >
                          {curFrame
                            ? humanActivityState(curFrame.predicted_class, curFrame.post_fall_alert)
                            : "Loading..."}
                        </div>
                      </div>
                      <div className="inset-panel px-3 py-2">
                        <div className="text-[11px] text-[var(--ink-muted)]">Fall Risk</div>
                        <div className="mt-0.5 font-mono font-semibold text-[var(--ink)]">
                          {curFrame ? `${Math.round(curFrame.fall_prob * 100)}%` : "0%"}
                        </div>
                      </div>
                      <div className="inset-panel px-3 py-2">
                        <div className="text-[11px] text-[var(--ink-muted)]">Back Bend</div>
                        <div className="mt-0.5 font-mono font-semibold text-[var(--ink)]">
                          {curFrame
                            ? `${curFrame.kinematics.trunk_flexion_deg.toFixed(0)}°`
                            : "0°"}
                        </div>
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                      What Siluet checks: a 17-point posture skeleton and fall risk score. Zero
                      faces, zero video files.
                    </p>
                  </>
                ) : (
                  <>
                    <div className="relative overflow-hidden rounded-[14px] border border-[#1E2724] bg-[#0B0F0E]">
                      <img
                        src="/brand/hero-care-room.png"
                        alt="Sunlit care hallway where camera pixels remain strictly in browser memory"
                        width={1280}
                        height={720}
                        fetchPriority="high"
                        className="aspect-video w-full object-cover"
                      />
                      {/* Calm architectural posture overlay on top of room */}
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0F0E]/80 via-transparent to-[#0B0F0E]/40" />
                      <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-[#0B0F0E]/85 px-3 py-1 text-[11px] font-semibold text-[#F2F0EB]">
                        <EyeOff className="h-3.5 w-3.5 text-[#56CFA9]" aria-hidden="true" />
                        Stays in browser memory only
                      </div>
                      <div className="absolute right-3 bottom-3 left-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#0B0F0E]/85 px-3.5 py-2.5 text-xs text-[#F2F0EB]">
                        <span>Camera sees the hallway.</span>
                        <span className="font-semibold text-[#56CFA9]">
                          Siluet saves only posture coordinates.
                        </span>
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                      What stays in your room: all camera pixels remain inside your browser tab and
                      are discarded immediately after each frame.
                    </p>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Verified Accuracy & Privacy Strip */}
        <section aria-label="Verified safety and privacy metrics" className="border-b border-[var(--border)] bg-[var(--bg-surface)] py-8">
          <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-4 sm:px-6 lg:grid-cols-4">
            <div>
              <div className="font-display text-2xl font-bold text-[var(--primary-text)] tabular-nums sm:text-3xl">
                0 Bytes
              </div>
              <div className="mt-1 text-xs font-medium text-[var(--ink-muted)]">
                Raw Video Saved
              </div>
            </div>

            <div>
              <div className="font-display text-2xl font-bold text-[var(--safe)] tabular-nums sm:text-3xl">
                {falseAlarmDisplay}
              </div>
              <div className="mt-1 text-xs font-medium text-[var(--ink-muted)]">
                False Alarms in Daily Tests
              </div>
            </div>

            <div>
              <div className="font-display text-2xl font-bold text-[var(--ink)] tabular-nums sm:text-3xl">
                {speedDisplay}
              </div>
              <div className="mt-1 text-xs font-medium text-[var(--ink-muted)]">
                Detection Speed
              </div>
            </div>

            <div>
              <div className="font-display text-2xl font-bold text-[var(--ink)] tabular-nums sm:text-3xl">
                {accuracyDisplay}
              </div>
              <div className="mt-1 text-xs font-medium text-[var(--ink-muted)]">
                Holdout Fall Accuracy
              </div>
            </div>
          </div>
        </section>

        {/* How Privacy Works */}
        <section id="privacy" className="border-b border-[var(--border)] py-16 sm:py-20">
          <div className="mx-auto max-w-7xl space-y-10 px-4 sm:px-6">
            <div className="max-w-2xl space-y-3">
              <h2
                className="font-display font-semibold text-[var(--ink)]"
                style={{ fontSize: "clamp(1.6rem, 2.8vw, 2.25rem)", lineHeight: 1.15 }}
              >
                Built to protect dignity before a byte leaves the room
              </h2>
              <p className="text-sm leading-relaxed text-[var(--ink-muted)] sm:text-base">
                Privacy is enforced by where video lives. Camera frames never touch a hard drive or
                cloud bucket, supporting strict data minimization under UU PDP and GDPR.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="surface-card space-y-3 p-6 sm:p-8">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary-text)]">
                  <Lock className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="font-display text-xl font-semibold text-[var(--ink)]">
                  Stays on your device
                </h3>
                <p className="text-sm leading-relaxed text-[var(--ink-muted)]">
                  Your webcam, uploaded clip, or CCTV browser tab is analyzed directly in local
                  browser memory. Raw frames are discarded immediately after each posture check, so
                  no images or video recordings exist to leak.
                </p>
              </div>

              <div className="surface-card space-y-3 p-6 sm:p-8">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--safe-soft)] text-[var(--safe)]">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="font-display text-xl font-semibold text-[var(--ink)]">
                  Triggers safety alerts
                </h3>
                <p className="text-sm leading-relaxed text-[var(--ink-muted)]">
                  Siluet checks a lightweight sequence of 17 joint positions for falls, danger-zone
                  entry, and back strain. When a fall is confirmed, your team gets an instant alert
                  on Slack, Discord, Telegram, or a custom webhook.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 4 Ways to Connect Any Camera */}
        <section className="border-b border-[var(--border)] bg-[var(--bg-surface)] py-16 sm:py-20">
          <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 sm:px-6 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              <h2
                className="font-display font-semibold text-[var(--ink)]"
                style={{ fontSize: "clamp(1.6rem, 2.8vw, 2.25rem)", lineHeight: 1.15 }}
              >
                Start with the cameras and screens you already have
              </h2>
              <p className="text-sm leading-relaxed text-[var(--ink-muted)] sm:text-base">
                No proprietary radar boxes or camera replacements required. Pick any source below and
                start watching in under a minute.
              </p>
              <div className="pt-2">
                <Link
                  to="/app"
                  className="inline-flex min-h-11 items-center rounded-xl bg-[var(--primary)] px-5 py-2.5 text-sm font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)]"
                >
                  Open Safety Monitor
                </Link>
              </div>
            </div>

            <div className="divide-y divide-[var(--border)] rounded-[14px] border border-[var(--border)] bg-[var(--bg-ground)] lg:col-span-7">
              {CONNECTION_METHODS.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.id} className="flex items-start gap-4 p-5 sm:p-6">
                    <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-surface)] text-[var(--primary-text)] border border-[var(--border)]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="font-display text-base font-semibold text-[var(--ink)]">
                        {item.title}
                      </h3>
                      <p className="text-sm leading-relaxed text-[var(--ink-muted)]">{item.detail}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Built for Real Spaces (Tabbed Showcase) */}
        <section id="spaces" className="border-b border-[var(--border)] py-16 sm:py-20">
          <div className="mx-auto max-w-7xl space-y-8 px-4 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2
                className="font-display font-semibold text-[var(--ink)]"
                style={{ fontSize: "clamp(1.6rem, 2.8vw, 2.25rem)", lineHeight: 1.15 }}
              >
                Built for real spaces
              </h2>

              <div
                role="tablist"
                aria-label="Spaces where Siluet runs"
                className="flex flex-wrap gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-1.5"
              >
                {SPACES_SHOWCASE.map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    role="tab"
                    aria-selected={activeSpaceId === sp.id}
                    onClick={() => setActiveSpaceId(sp.id)}
                    className={`min-h-10 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      activeSpaceId === sp.id
                        ? "bg-[var(--primary)] text-[var(--primary-ink)]"
                        : "text-[var(--ink-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {sp.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="surface-card grid grid-cols-1 items-center gap-8 p-6 sm:p-8 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-6">
                <h3 className="font-display text-2xl font-semibold text-[var(--ink)]">
                  {activeSpace.headline}
                </h3>
                <p className="text-sm leading-relaxed text-[var(--ink-muted)] sm:text-base">
                  {activeSpace.body}
                </p>
                <div className="inline-flex items-center gap-2 rounded-full bg-[var(--primary-soft)] px-3.5 py-1.5 text-xs font-semibold text-[var(--primary-text)]">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {activeSpace.note}
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--bg-inset)]">
                  <img
                    src={activeSpace.image}
                    alt={activeSpace.imageAlt}
                    width={1280}
                    height={720}
                    className="aspect-video w-full object-cover"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Honest Pricing */}
        <section id="pricing" className="border-b border-[var(--border)] bg-[var(--bg-surface)] py-16 sm:py-20">
          <div className="mx-auto max-w-7xl space-y-10 px-4 sm:px-6">
            <div className="max-w-xl space-y-2">
              <h2
                className="font-display font-semibold text-[var(--ink)]"
                style={{ fontSize: "clamp(1.6rem, 2.8vw, 2.25rem)", lineHeight: 1.15 }}
              >
                Simple, transparent pricing
              </h2>
              <p className="text-sm leading-relaxed text-[var(--ink-muted)] sm:text-base">
                Start free on your own device or scale across rooms with team alert routing and
                printable safety reports.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Community */}
              <div className="flex flex-col justify-between space-y-6 rounded-[14px] border border-[var(--border)] bg-[var(--bg-ground)] p-6">
                <div className="space-y-3">
                  <div className="text-xs font-semibold text-[var(--ink-muted)]">Community</div>
                  <div className="font-display text-3xl font-bold text-[var(--ink)]">Free</div>
                  <p className="text-sm text-[var(--ink-muted)]">
                    For home caregivers, safety evaluations, and single-room checks.
                  </p>
                  <ul className="space-y-2.5 pt-2 text-sm text-[var(--ink)]">
                    <li className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--safe)]" aria-hidden="true" />
                      <span>Up to 2 rooms or camera feeds</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--safe)]" aria-hidden="true" />
                      <span>All 4 connection methods and 3 privacy shields</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--safe)]" aria-hidden="true" />
                      <span>Local safety log and CSV export</span>
                    </li>
                  </ul>
                </div>
                <Link
                  to="/app"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--bg-inset)]"
                >
                  Start Free
                </Link>
              </div>

              {/* Facility Pro */}
              <div className="flex flex-col justify-between space-y-6 rounded-[14px] border-2 border-[var(--primary)] bg-[var(--bg-surface)] p-6">
                <div className="space-y-3">
                  <div className="text-xs font-semibold text-[var(--primary-text)]">Facility Pro</div>
                  <div className="font-display text-3xl font-bold text-[var(--ink)] tabular-nums">
                    $49 <span className="text-sm font-normal text-[var(--ink-muted)]">/ mo</span>
                  </div>
                  <p className="text-sm text-[var(--ink-muted)]">
                    For care homes, clinics, and warehouse safety teams.
                  </p>
                  <ul className="space-y-2.5 pt-2 text-sm text-[var(--ink)]">
                    <li className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary-text)]" aria-hidden="true" />
                      <span>Up to 16 monitored rooms</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary-text)]" aria-hidden="true" />
                      <span>Custom Danger Zone boundaries per room</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary-text)]" aria-hidden="true" />
                      <span>Slack, Discord, Telegram, and custom webhook alerts</span>
                    </li>
                  </ul>
                </div>
                <Link
                  to="/app/settings"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--primary)] px-4 py-2.5 text-sm font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)]"
                >
                  Configure Workspace
                </Link>
              </div>

              {/* Enterprise */}
              <div className="flex flex-col justify-between space-y-6 rounded-[14px] border border-[var(--border)] bg-[var(--bg-ground)] p-6">
                <div className="space-y-3">
                  <div className="text-xs font-semibold text-[var(--ink-muted)]">Enterprise</div>
                  <div className="font-display text-3xl font-bold text-[var(--ink)]">Custom</div>
                  <p className="text-sm text-[var(--ink-muted)]">
                    For hospital networks and regulated industrial sites.
                  </p>
                  <ul className="space-y-2.5 pt-2 text-sm text-[var(--ink)]">
                    <li className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--safe)]" aria-hidden="true" />
                      <span>Unlimited rooms with self-hosted Docker deployment</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--safe)]" aria-hidden="true" />
                      <span>Edge Device API keys and key rotation</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--safe)]" aria-hidden="true" />
                      <span>Custom sensitivity profiles and audit reports</span>
                    </li>
                  </ul>
                </div>
                <a
                  href="/docs"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--bg-inset)]"
                >
                  Open API Docs
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-[var(--bg-ground)] py-10">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 px-4 sm:px-6 md:flex-row md:items-center">
          <div className="space-y-1.5">
            <BrandLockup size={26} />
            <p className="text-xs text-[var(--ink-muted)]">
              Private fall detection and posture safety monitoring. Powered by ErgoSkeleton 3D
              Engine.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-[var(--ink-muted)]">
            <Link to="/app" className="hover:text-[var(--ink)]">
              Live Monitor
            </Link>
            <Link to="/app/cameras" className="hover:text-[var(--ink)]">
              Rooms &amp; Cameras
            </Link>
            <Link to="/app/incidents" className="hover:text-[var(--ink)]">
              Safety Alerts
            </Link>
            <Link to="/app/analytics" className="hover:text-[var(--ink)]">
              Reports
            </Link>
            <a href="/docs" className="hover:text-[var(--primary-text)]">
              API Docs
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
