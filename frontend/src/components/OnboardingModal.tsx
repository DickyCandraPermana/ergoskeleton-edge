import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Building2,
  Camera,
  Check,
  EyeOff,
  Film,
  HeartHandshake,
  Laptop,
  Monitor,
  PlayCircle,
  Shield,
  Video,
  Warehouse,
  X,
} from "lucide-react";
import { useWorkspace } from "../context/WorkspaceContext";
import { updateWorkspaceSettings } from "../lib/api";
import type { PrivacyRenderMode } from "../types/ergoskeleton";
import { BrandMark } from "./BrandMark";

interface SpaceOption {
  id: string;
  label: string;
  workspaceName: string;
  threshold: number;
  sensitivityLabel: string;
  summary: string;
  icon: typeof HeartHandshake;
}

const SPACE_OPTIONS: SpaceOption[] = [
  {
    id: "home",
    label: "Home & Senior Care",
    workspaceName: "Home Care Workspace",
    threshold: 0.4,
    sensitivityLabel: "High (40%)",
    summary: "Higher sensitivity for bedrooms, living areas, and hallways.",
    icon: HeartHandshake,
  },
  {
    id: "clinic",
    label: "Clinic or Hospital",
    workspaceName: "Care Ward Workspace",
    threshold: 0.55,
    sensitivityLabel: "Balanced (55%)",
    summary: "Balanced alerting for patient rooms, corridors, and nurse stations.",
    icon: Building2,
  },
  {
    id: "warehouse",
    label: "Warehouse Safety",
    workspaceName: "Warehouse Safety Workspace",
    threshold: 0.55,
    sensitivityLabel: "Balanced (55%)",
    summary: "Tracks falls, heavy lifting strain, and restricted zone entry.",
    icon: Warehouse,
  },
  {
    id: "office",
    label: "Ergonomic Office",
    workspaceName: "Office Posture Workspace",
    threshold: 0.7,
    sensitivityLabel: "Strict (70%)",
    summary: "Focuses on seated desk posture while keeping fall alerts strict.",
    icon: Laptop,
  },
];

const SHIELD_OPTIONS: {
  mode: PrivacyRenderMode;
  title: string;
  detail: string;
  icon: typeof Shield;
}[] = [
  {
    mode: "PRIVACY_WIREFRAME",
    title: "Skeleton Only (Recommended)",
    detail: "Hides video completely and shows only a clean stick-figure posture view.",
    icon: EyeOff,
  },
  {
    mode: "PRIVACY_SILHOUETTE",
    title: "Privacy Blur",
    detail: "Keeps the room layout softly visible while obscuring faces and personal details.",
    icon: Shield,
  },
  {
    mode: "OPERATOR_LIVE",
    title: "Local Video + Overlay",
    detail: "Shows your live camera feed locally in this browser tab with posture guides.",
    icon: Video,
  },
];

const FEED_OPTIONS: {
  id: "webcam" | "video" | "screen" | "samples";
  label: string;
  detail: string;
  route: string;
  icon: typeof Camera;
}[] = [
  {
    id: "samples",
    label: "Sample Clips",
    detail: "Replay real fall and walking examples right now with no camera needed.",
    route: "/app?source=samples",
    icon: PlayCircle,
  },
  {
    id: "webcam",
    label: "Webcam",
    detail: "Use your laptop or USB camera immediately.",
    route: "/app?source=webcam",
    icon: Camera,
  },
  {
    id: "video",
    label: "Video File",
    detail: "Test a local MP4, WebM, or MOV video without uploading it.",
    route: "/app?source=video",
    icon: Film,
  },
  {
    id: "screen",
    label: "Screen / CCTV Tab",
    detail: "Monitor an IP camera or NVR already open in another browser tab.",
    route: "/app?source=screen",
    icon: Monitor,
  },
];

export function OnboardingModal() {
  const navigate = useNavigate();
  const { onboardingOpen, closeOnboarding, refreshWorkspace } = useWorkspace();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedSpace, setSelectedSpace] = useState<string>("home");
  const [selectedPrivacy, setSelectedPrivacy] =
    useState<PrivacyRenderMode>("PRIVACY_WIREFRAME");
  const [selectedFeed, setSelectedFeed] = useState<"webcam" | "video" | "screen" | "samples">(
    "samples"
  );
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!onboardingOpen) return;
    setStep(1);
    setErrorMsg(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeOnboarding(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeOnboarding, onboardingOpen]);

  if (!onboardingOpen) return null;

  const chosenSpace = SPACE_OPTIONS.find((s) => s.id === selectedSpace) ?? SPACE_OPTIONS[0];

  const handleFinish = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await updateWorkspaceSettings({
        workspace_name: chosenSpace.workspaceName,
        default_fall_threshold: chosenSpace.threshold,
        default_privacy_mode: selectedPrivacy,
      });
      await refreshWorkspace();
      closeOnboarding(true);
      const targetFeed = FEED_OPTIONS.find((f) => f.id === selectedFeed) ?? FEED_OPTIONS[0];
      navigate(targetFeed.route);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save your workspace setup.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-6 text-[var(--ink)] sm:p-7"
        style={{ boxShadow: "var(--shadow-modal)" }}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
          <div className="flex items-center gap-3">
            <BrandMark size={34} />
            <div>
              <h2 id="onboarding-title" className="font-display text-lg font-bold text-[var(--ink)]">
                Set up your Siluet safety space
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Step {step} of 3 · Everything runs privately on your device
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => closeOnboarding(true)}
            aria-label="Skip setup wizard"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2" aria-hidden="true">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className={`h-1.5 rounded-full transition-colors ${
                step >= n ? "bg-[var(--primary)]" : "bg-[var(--bg-inset)]"
              }`}
            />
          ))}
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-[var(--alert)] bg-[var(--alert-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--alert-text)]"
          >
            {errorMsg}
          </div>
        )}

        <div className="mt-5">
          {step === 1 && (
            <div className="space-y-3">
              <div className="space-y-1">
                <h3 className="font-display text-base font-semibold text-[var(--ink)]">
                  Where are you monitoring today?
                </h3>
                <p className="text-xs text-[var(--ink-muted)]">
                  We will adjust your workspace name and alert sensitivity to match your environment.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {SPACE_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = selectedSpace === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedSpace(opt.id)}
                      aria-pressed={active}
                      className={`flex flex-col items-start gap-1.5 rounded-xl border p-3.5 text-left ${
                        active
                          ? "border-[var(--primary)] bg-[var(--primary-soft)]"
                          : "border-[var(--border)] bg-[var(--bg-surface)] hover:bg-[var(--bg-inset)]"
                      }`}
                    >
                      <div className="flex w-full items-center justify-between">
                        <Icon
                          className={`h-4 w-4 ${
                            active ? "text-[var(--primary-text)]" : "text-[var(--ink-muted)]"
                          }`}
                          aria-hidden="true"
                        />
                        {active && (
                          <Check className="h-4 w-4 text-[var(--primary-text)]" aria-hidden="true" />
                        )}
                      </div>
                      <div className="text-sm font-semibold text-[var(--ink)]">{opt.label}</div>
                      <p className="text-xs leading-relaxed text-[var(--ink-muted)]">{opt.summary}</p>
                      <span className="mt-0.5 text-[11px] font-medium text-[var(--primary-text)]">
                        Sensitivity: {opt.sensitivityLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <div className="space-y-1">
                <h3 className="font-display text-base font-semibold text-[var(--ink)]">
                  How should people appear on screen?
                </h3>
                <p className="text-xs text-[var(--ink-muted)]">
                  Raw video always stays inside your browser. Pick how the live preview looks to operators.
                </p>
              </div>
              <div className="space-y-2.5">
                {SHIELD_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = selectedPrivacy === opt.mode;
                  return (
                    <button
                      key={opt.mode}
                      type="button"
                      onClick={() => setSelectedPrivacy(opt.mode)}
                      aria-pressed={active}
                      className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left ${
                        active
                          ? "border-[var(--primary)] bg-[var(--primary-soft)]"
                          : "border-[var(--border)] bg-[var(--bg-surface)] hover:bg-[var(--bg-inset)]"
                      }`}
                    >
                      <div
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          active
                            ? "bg-[var(--primary)] text-[var(--primary-ink)]"
                            : "bg-[var(--bg-inset)] text-[var(--ink-muted)]"
                        }`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold text-[var(--ink)]">
                            {opt.title}
                          </span>
                          {active && (
                            <span className="text-xs font-semibold text-[var(--primary-text)]">
                              Selected
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs leading-relaxed text-[var(--ink-muted)]">
                          {opt.detail}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <div className="space-y-1">
                <h3 className="font-display text-base font-semibold text-[var(--ink)]">
                  Pick how you want to start
                </h3>
                <p className="text-xs text-[var(--ink-muted)]">
                  You can switch sources anytime from the top bar of the Safety Monitor.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {FEED_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = selectedFeed === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedFeed(opt.id)}
                      aria-pressed={active}
                      className={`flex flex-col items-start gap-1.5 rounded-xl border p-3.5 text-left ${
                        active
                          ? "border-[var(--primary)] bg-[var(--primary-soft)]"
                          : "border-[var(--border)] bg-[var(--bg-surface)] hover:bg-[var(--bg-inset)]"
                      }`}
                    >
                      <div className="flex w-full items-center justify-between">
                        <Icon
                          className={`h-4 w-4 ${
                            active ? "text-[var(--primary-text)]" : "text-[var(--ink-muted)]"
                          }`}
                          aria-hidden="true"
                        />
                        {active && (
                          <Check className="h-4 w-4 text-[var(--primary-text)]" aria-hidden="true" />
                        )}
                      </div>
                      <div className="text-sm font-semibold text-[var(--ink)]">{opt.label}</div>
                      <p className="text-xs leading-relaxed text-[var(--ink-muted)]">{opt.detail}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
          <button
            type="button"
            onClick={() => closeOnboarding(true)}
            className="min-h-10 rounded-lg px-3 py-2 text-xs font-medium text-[var(--ink-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
          >
            Skip setup for now
          </button>

          <div className="flex items-center gap-2">
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                className="min-h-10 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--bg-inset)]"
              >
                Back
              </button>
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
                className="min-h-10 rounded-lg bg-[var(--primary)] px-5 py-2 text-xs font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)]"
              >
                Continue
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleFinish()}
                className="min-h-10 rounded-lg bg-[var(--primary)] px-5 py-2 text-xs font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)] disabled:opacity-50"
              >
                {saving ? "Saving setup..." : "Open Safety Monitor"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
