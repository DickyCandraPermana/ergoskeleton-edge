import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Bell,
  BellOff,
  Camera,
  ChevronLeft,
  ChevronRight,
  Compass,
  Grid2x2,
  Menu,
  Moon,
  Settings,
  ShieldCheck,
  Siren,
  Sun,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useTheme } from "../context/ThemeContext";
import { useWorkspace } from "../context/WorkspaceContext";
import { humanEventType } from "../lib/labels";
import { BrandLockup, BrandMark } from "./BrandMark";
import { OnboardingModal } from "./OnboardingModal";

interface NavItem {
  to: string;
  label: string;
  icon: typeof Activity;
  end?: boolean;
  badge?: number;
}

export function AppShell() {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const {
    workspace,
    openIncidentsCount,
    audioMuted,
    browserNotifEnabled,
    lastBannerIncident,
    openOnboarding,
    dismissBannerIncident,
    toggleAudioMute,
    toggleBrowserNotifications,
    triggerSimulateAlert,
  } = useWorkspace();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const navGroups: { group: string; items: NavItem[] }[] = [
    {
      group: "Monitoring",
      items: [
        { to: "/app", label: "Live Monitor", icon: Activity, end: true },
        { to: "/app/cameras", label: "Rooms & Cameras", icon: Grid2x2 },
      ],
    },
    {
      group: "Safety Log",
      items: [
        {
          to: "/app/incidents",
          label: "Safety Alerts",
          icon: AlertTriangle,
          badge: openIncidentsCount,
        },
        { to: "/app/analytics", label: "Reports & Insights", icon: BarChart3 },
      ],
    },
    {
      group: "Workspace",
      items: [{ to: "/app/settings", label: "Settings & Alerts", icon: Settings }],
    },
  ];

  const handleSimulate = async () => {
    setSimError(null);
    setSimulating(true);
    try {
      await triggerSimulateAlert();
    } catch (err) {
      setSimError(err instanceof Error ? err.message : String(err));
    } finally {
      setSimulating(false);
    }
  };

  const renderSidebarLinks = (isMobile = false) => (
    <div className="flex flex-1 flex-col justify-between gap-4 overflow-y-auto px-3 py-4">
      <div className="space-y-5">
        {navGroups.map((grp) => (
          <div key={grp.group} className="space-y-1">
            {(!collapsed || isMobile) && (
              <div className="px-2.5 text-[11px] font-semibold text-[var(--ink-muted)]">
                {grp.group}
              </div>
            )}
            <nav aria-label={grp.group} className="space-y-1">
              {grp.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    aria-label={item.label}
                    onClick={() => {
                      if (isMobile) setMobileOpen(false);
                    }}
                    className={({ isActive }) =>
                      `group flex min-h-11 items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-colors ${
                        isActive
                          ? "bg-[var(--primary-soft)] font-semibold text-[var(--primary-text)]"
                          : "text-[var(--ink-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              isActive ? "text-[var(--primary-text)]" : "text-[var(--ink-muted)]"
                            }`}
                            aria-hidden="true"
                          />
                          {(!collapsed || isMobile) && (
                            <span className="truncate">{item.label}</span>
                          )}
                        </span>
                        {typeof item.badge === "number" && item.badge > 0 && (
                          <span className="inline-flex min-w-5 items-center justify-center rounded-md bg-[var(--alert-soft)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--alert-text)] tabular-nums">
                            {item.badge}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </nav>
          </div>
        ))}
      </div>

      <div className="space-y-1 border-t border-[var(--border)] pt-3">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Switch to Daylight theme" : "Switch to Night-Shift dark theme"}
          className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-[var(--ink-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4 shrink-0 text-[var(--caution)]" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          {(!collapsed || isMobile) && (
            <span className="truncate">
              {theme === "dark" ? "Daylight Mode" : "Night-Shift Dark"}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            if (isMobile) setMobileOpen(false);
            openOnboarding();
          }}
          aria-label="Open setup wizard"
          className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-[var(--ink-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
        >
          <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />
          {(!collapsed || isMobile) && <span className="truncate">Setup Wizard</span>}
        </button>

        <Link
          to="/"
          className="flex min-h-11 items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-[var(--ink-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
          aria-label="Back to Siluet Home"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          {(!collapsed || isMobile) && <span className="truncate">Back to Home</span>}
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg-ground)] text-[var(--ink)]">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`no-print hidden shrink-0 flex-col border-r border-[var(--border)] bg-[var(--bg-surface)] transition-all duration-150 lg:flex ${
          collapsed ? "w-[72px]" : "w-64"
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-[var(--border)] px-3.5">
          <Link to="/" className="flex items-center overflow-hidden" aria-label="Siluet home">
            {collapsed ? <BrandMark size={30} /> : <BrandLockup showSubtitle size={30} />}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
        {renderSidebarLinks(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/55"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-[var(--border)] bg-[var(--bg-surface)]">
            <div className="flex h-16 items-center justify-between border-b border-[var(--border)] px-4">
              <Link
                to="/"
                onClick={() => setMobileOpen(false)}
                aria-label="Siluet home"
              >
                <BrandLockup showSubtitle size={28} />
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            {renderSidebarLinks(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Operational Top Bar */}
        <header className="no-print sticky top-0 z-30 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg-surface)] px-4 py-2.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg-ground)] text-[var(--ink)] lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="truncate font-display text-sm font-semibold text-[var(--ink)] sm:text-base">
                  {workspace?.workspace_name ?? "Siluet Safety Workspace"}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--safe-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--safe)]">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  On-device privacy active
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void toggleAudioMute()}
              aria-pressed={!audioMuted}
              aria-label={audioMuted ? "Unmute alert sound" : "Mute alert sound"}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium ${
                audioMuted
                  ? "border-[var(--border)] bg-[var(--bg-ground)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  : "border-[var(--safe)] bg-[var(--safe-soft)] text-[var(--safe)]"
              }`}
            >
              {audioMuted ? (
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{audioMuted ? "Sound Off" : "Sound On"}</span>
            </button>

            <button
              type="button"
              onClick={() => void toggleBrowserNotifications()}
              aria-pressed={browserNotifEnabled}
              aria-label={
                browserNotifEnabled
                  ? "Disable desktop notifications"
                  : "Enable desktop notifications"
              }
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium ${
                browserNotifEnabled
                  ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-text)]"
                  : "border-[var(--border)] bg-[var(--bg-ground)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
              }`}
            >
              {browserNotifEnabled ? (
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="hidden md:inline">
                {browserNotifEnabled ? "Alerts On" : "Desktop Alerts"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleSimulate()}
              disabled={simulating}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--caution)] bg-[var(--caution-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--caution)] hover:opacity-90 disabled:opacity-50"
            >
              <Siren className="h-3.5 w-3.5" aria-hidden="true" />
              {simulating ? "Running Drill..." : "Run Alert Drill"}
            </button>

            <button
              type="button"
              onClick={() => navigate("/app?source=webcam")}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)]"
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              Start Webcam
            </button>
          </div>
        </header>

        {simError && (
          <div
            role="alert"
            className="no-print flex items-center justify-between border-b border-[var(--alert)] bg-[var(--alert-soft)] px-4 py-2 text-xs text-[var(--alert-text)] sm:px-6"
          >
            <span>Could not run alert drill: {simError}</span>
            <button
              type="button"
              onClick={() => setSimError(null)}
              aria-label="Dismiss error"
              className="rounded p-1 hover:bg-black/10"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {lastBannerIncident && (
          <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[var(--alert)] bg-[var(--alert-soft)] px-4 py-2.5 text-xs text-[var(--ink)] sm:px-6">
            <div className="flex items-center gap-2">
              <AlertTriangle
                className="h-4 w-4 shrink-0 text-[var(--alert-text)]"
                aria-hidden="true"
              />
              <span>
                <strong className="text-[var(--alert-text)]">
                  {humanEventType(lastBannerIncident.event_type)}
                </strong>{" "}
                in <span className="font-semibold">{lastBannerIncident.camera_name}</span> (
                {Math.round(lastBannerIncident.fall_prob * 100)}% confidence)
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <Link
                to="/app/incidents"
                className="rounded-lg bg-[var(--alert)] px-3 py-1.5 font-semibold text-white hover:opacity-90"
              >
                Review Alert
              </Link>
              <button
                type="button"
                onClick={dismissBannerIncident}
                aria-label="Dismiss alert banner"
                className="rounded p-1 text-[var(--ink-muted)] hover:text-[var(--ink)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>

      <OnboardingModal />
    </div>
  );
}
