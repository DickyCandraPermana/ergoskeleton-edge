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
  Grid2x2,
  Menu,
  Settings,
  ShieldCheck,
  Siren,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useWorkspace } from "../context/WorkspaceContext";

interface NavItem {
  to: string;
  label: string;
  icon: typeof Activity;
  end?: boolean;
  badge?: number;
}

export function AppShell() {
  const navigate = useNavigate();
  const {
    workspace,
    openIncidentsCount,
    audioMuted,
    browserNotifEnabled,
    lastBannerIncident,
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
        { to: "/app/cameras", label: "CCTV Camera Wall", icon: Grid2x2 },
      ],
    },
    {
      group: "Operations",
      items: [
        {
          to: "/app/incidents",
          label: "Incidents & Alerts",
          icon: AlertTriangle,
          badge: openIncidentsCount,
        },
        { to: "/app/analytics", label: "Analytics & Reports", icon: BarChart3 },
      ],
    },
    {
      group: "System",
      items: [{ to: "/app/settings", label: "Integrations & Settings", icon: Settings }],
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
    <div className="flex flex-1 flex-col justify-between gap-4 overflow-y-auto px-2.5 py-4">
      <div className="space-y-5">
        {navGroups.map((grp) => (
          <div key={grp.group} className="space-y-1">
            {(!collapsed || isMobile) && (
              <div className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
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
                      `group flex min-h-11 items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition ${
                        isActive
                          ? "border-l-2 border-cyan-400 bg-cyan-500/12 text-white"
                          : "border-l-2 border-transparent text-slate-300 hover:bg-slate-900 hover:text-white"
                      }`
                    }
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0 text-cyan-400" aria-hidden="true" />
                      {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                    </span>
                    {typeof item.badge === "number" && item.badge > 0 && (
                      <span className="inline-flex min-w-5 items-center justify-center rounded-md bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-300 ring-1 ring-rose-500/40 tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </nav>
          </div>
        ))}
      </div>

      <div className="border-t border-slate-800/80 pt-3">
        <Link
          to="/"
          className="flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-400 transition hover:bg-slate-900 hover:text-slate-100"
          aria-label="Back to Landing"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          {(!collapsed || isMobile) && <span>Back to Landing</span>}
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`no-print hidden shrink-0 flex-col border-r border-slate-800/90 bg-slate-950 transition-all duration-150 lg:flex ${
          collapsed ? "w-16" : "w-60"
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-slate-800/90 px-3">
          <Link to="/" className="flex items-center gap-2.5 overflow-hidden">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/30">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            {!collapsed && (
              <span className="truncate font-display text-sm font-bold tracking-tight text-white">
                ErgoSkeleton
              </span>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-900 hover:text-white"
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
            className="fixed inset-0 bg-black/75"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-68 max-w-[85vw] flex-col border-r border-slate-800 bg-slate-950">
            <div className="flex h-14 items-center justify-between border-b border-slate-800 px-3.5">
              <Link to="/" className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-cyan-400" aria-hidden="true" />
                <span className="font-display text-sm font-bold text-white">ErgoSkeleton</span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-900"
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
        <header className="no-print sticky top-0 z-30 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 bg-slate-950/95 px-4 py-2.5 backdrop-blur-sm">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-200 lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate font-display text-sm font-semibold text-white">
                  {workspace?.workspace_name ?? "ErgoSkeleton Edge Facility"}
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/12 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300 ring-1 ring-emerald-500/35">
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" /> ZERO RAW VIDEO STORED
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void toggleAudioMute()}
              aria-pressed={!audioMuted}
              aria-label={audioMuted ? "Unmute alert audio" : "Mute alert audio"}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium ring-1 transition ${
                audioMuted
                  ? "bg-slate-900 text-slate-400 ring-slate-800 hover:text-slate-200"
                  : "bg-slate-900 text-emerald-300 ring-emerald-500/35 hover:bg-slate-800"
              }`}
            >
              {audioMuted ? (
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{audioMuted ? "Muted" : "Audio On"}</span>
            </button>

            <button
              type="button"
              onClick={() => void toggleBrowserNotifications()}
              aria-pressed={browserNotifEnabled}
              aria-label={
                browserNotifEnabled
                  ? "Disable browser notifications"
                  : "Enable browser notifications"
              }
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium ring-1 transition ${
                browserNotifEnabled
                  ? "bg-cyan-500/15 text-cyan-200 ring-cyan-500/40"
                  : "bg-slate-900 text-slate-300 ring-slate-800 hover:bg-slate-800"
              }`}
            >
              {browserNotifEnabled ? (
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {browserNotifEnabled ? "Alerts On" : "Desktop Alerts"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleSimulate()}
              disabled={simulating}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 ring-1 ring-amber-500/40 transition hover:bg-amber-500/25 disabled:opacity-50"
            >
              <Siren className="h-3.5 w-3.5" aria-hidden="true" />
              {simulating ? "Simulating..." : "Simulate Alert"}
            </button>

            <button
              type="button"
              onClick={() => navigate("/app?autostart=webcam")}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400"
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              Open Webcam
            </button>
          </div>
        </header>

        {simError && (
          <div className="no-print flex items-center justify-between border-b border-rose-800 bg-rose-950/90 px-4 py-2 text-xs text-rose-200">
            <span>Simulation failed: {simError}</span>
            <button
              type="button"
              onClick={() => setSimError(null)}
              aria-label="Dismiss error"
              className="text-rose-300 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {lastBannerIncident && (
          <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-rose-500/50 bg-rose-950/85 px-4 py-2.5 text-xs text-rose-100">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
              <span>
                <strong>{lastBannerIncident.event_type}</strong> on{" "}
                <span className="font-semibold">{lastBannerIncident.camera_name}</span> (
                {Math.round(lastBannerIncident.fall_prob * 100)}% fall prob, RULA{" "}
                {lastBannerIncident.rula_score})
              </span>
            </div>
            <div className="flex items-center gap-3">
              <Link
                to="/app/incidents"
                className="rounded-md bg-rose-600 px-2.5 py-1 font-semibold text-white hover:bg-rose-500"
              >
                Review Incident
              </Link>
              <button
                type="button"
                onClick={dismissBannerIncident}
                aria-label="Dismiss incident banner"
                className="text-rose-300 hover:text-white"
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
    </div>
  );
}
