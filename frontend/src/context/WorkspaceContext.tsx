import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  fetchIncidents,
  fetchWorkspaceSettings,
  simulateFallIncident,
  updateWorkspaceSettings,
} from "../lib/api";
import {
  playFallAlertChime,
  requestBrowserNotificationPermission,
  sendFallBrowserNotification,
  unlockAudioContext,
} from "../lib/audioAlarm";
import type { IncidentItem, WorkspaceSettings } from "../types/ergoskeleton";

interface WorkspaceContextValue {
  workspace: WorkspaceSettings | null;
  openIncidentsCount: number;
  audioMuted: boolean;
  browserNotifEnabled: boolean;
  lastBannerIncident: IncidentItem | null;
  dismissBannerIncident: () => void;
  setBannerIncident: (inc: IncidentItem) => void;
  refreshWorkspace: () => Promise<void>;
  refreshOpenIncidents: () => Promise<void>;
  toggleAudioMute: () => Promise<void>;
  toggleBrowserNotifications: () => Promise<void>;
  triggerSimulateAlert: (cameraId?: string) => Promise<IncidentItem>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [workspace, setWorkspace] = useState<WorkspaceSettings | null>(null);
  const [openIncidentsCount, setOpenIncidentsCount] = useState(0);
  const [audioMuted, setAudioMuted] = useState(false);
  const [browserNotifEnabled, setBrowserNotifEnabled] = useState(false);
  const [lastBannerIncident, setLastBannerIncident] = useState<IncidentItem | null>(null);

  const refreshWorkspace = useCallback(async () => {
    try {
      const ws = await fetchWorkspaceSettings();
      setWorkspace(ws);
      setAudioMuted(!ws.audio_alarm_enabled);
      const granted =
        typeof window !== "undefined" &&
        "Notification" in window &&
        Notification.permission === "granted";
      setBrowserNotifEnabled(ws.browser_notifications_enabled && granted);
    } catch {
      // Backend might be restarting during local dev; keep defaults
    }
  }, []);

  const refreshOpenIncidents = useCallback(async () => {
    try {
      const openList = await fetchIncidents({ status: "OPEN" });
      setOpenIncidentsCount(openList.length);
    } catch {
      // Ignore transient poll error
    }
  }, []);

  useEffect(() => {
    void refreshWorkspace();
    void refreshOpenIncidents();
  }, [refreshWorkspace, refreshOpenIncidents]);

  const toggleAudioMute = useCallback(async () => {
    await unlockAudioContext();
    const nextMuted = !audioMuted;
    setAudioMuted(nextMuted);
    try {
      const updated = await updateWorkspaceSettings({ audio_alarm_enabled: !nextMuted });
      setWorkspace(updated);
    } catch {
      // Keep local state even if backend call fails
    }
  }, [audioMuted]);

  const toggleBrowserNotifications = useCallback(async () => {
    const nextEnabled = !browserNotifEnabled;
    if (nextEnabled) {
      const perm = await requestBrowserNotificationPermission();
      const allowed = perm === "granted";
      setBrowserNotifEnabled(allowed);
      try {
        const updated = await updateWorkspaceSettings({
          browser_notifications_enabled: allowed,
        });
        setWorkspace(updated);
      } catch {
        // Ignore
      }
      return;
    }
    setBrowserNotifEnabled(false);
    try {
      const updated = await updateWorkspaceSettings({ browser_notifications_enabled: false });
      setWorkspace(updated);
    } catch {
      // Ignore
    }
  }, [browserNotifEnabled]);

  const triggerSimulateAlert = useCallback(
    async (cameraId?: string) => {
      await unlockAudioContext();
      const inc = await simulateFallIncident(cameraId);
      setLastBannerIncident(inc);
      playFallAlertChime({ muted: audioMuted, force: true });
      if (browserNotifEnabled) {
        sendFallBrowserNotification(
          `Fall Alert: ${inc.camera_name}`,
          `${inc.event_type} (${Math.round(inc.fall_prob * 100)}% confidence, RULA ${inc.rula_score})`
        );
      }
      await refreshOpenIncidents();
      return inc;
    },
    [audioMuted, browserNotifEnabled, refreshOpenIncidents]
  );

  return (
    <WorkspaceContext.Provider
      value={{
        workspace,
        openIncidentsCount,
        audioMuted,
        browserNotifEnabled,
        lastBannerIncident,
        dismissBannerIncident: () => setLastBannerIncident(null),
        setBannerIncident: (inc) => setLastBannerIncident(inc),
        refreshWorkspace,
        refreshOpenIncidents,
        toggleAudioMute,
        toggleBrowserNotifications,
        triggerSimulateAlert,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider");
  }
  return ctx;
}
