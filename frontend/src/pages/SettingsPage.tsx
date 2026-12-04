import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  Compass,
  Copy,
  KeyRound,
  Moon,
  Plus,
  RefreshCw,
  Send,
  Sun,
  Trash2,
  Volume2,
} from "lucide-react";
import { useTheme } from "../context/ThemeContext";
import { useWorkspace } from "../context/WorkspaceContext";
import {
  createWebhook,
  deleteWebhook,
  fetchWebhookLogs,
  fetchWebhooks,
  rotateWorkspaceApiKey,
  testWebhook,
  updateWebhook,
  updateWorkspaceSettings,
} from "../lib/api";
import { playTestChime, unlockAudioContext } from "../lib/audioAlarm";
import { humanPrivacyMode, humanProviderName, humanSensitivityLabel } from "../lib/labels";
import type {
  PrivacyRenderMode,
  WebhookItem,
  WebhookLogItem,
  WebhookProvider,
} from "../types/ergoskeleton";

type SettingsTab = "workspace" | "channels" | "developer";

const PROVIDERS: WebhookProvider[] = ["TELEGRAM", "SLACK", "DISCORD", "GENERIC"];
const PRIVACY_MODES: PrivacyRenderMode[] = [
  "PRIVACY_WIREFRAME",
  "PRIVACY_SILHOUETTE",
  "OPERATOR_LIVE",
];

const SENSITIVITY_OPTIONS = [
  { label: "High (40%)", value: 0.4 },
  { label: "Balanced (55%)", value: 0.55 },
  { label: "Strict (70%)", value: 0.7 },
];

const PROVIDER_HINTS: Record<WebhookProvider, { placeholder: string; hint: string }> = {
  TELEGRAM: {
    placeholder: "https://api.telegram.org/bot<TOKEN>/sendMessage",
    hint: "Paste your Telegram Bot API sendMessage URL and enter your group or chat ID below.",
  },
  SLACK: {
    placeholder: "https://hooks.slack.com/services/T000/B000/XXXX",
    hint: "Paste an Incoming Webhook URL from your Slack app settings.",
  },
  DISCORD: {
    placeholder: "https://discord.com/api/webhooks/...",
    hint: "Open Channel Settings -> Integrations -> Webhooks in Discord and copy the URL.",
  },
  GENERIC: {
    placeholder: "https://your-service.example.com/alerts",
    hint: "Receives a clean JSON safety alert payload over public HTTPS or HTTP.",
  },
};

export function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { workspace, refreshWorkspace, openOnboarding } = useWorkspace();

  const [activeTab, setActiveTab] = useState<SettingsTab>("workspace");

  const [webhooks, setWebhooks] = useState<WebhookItem[]>([]);
  const [logs, setLogs] = useState<WebhookLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [webhookError, setWebhookError] = useState<string | null>(null);
  const [webhookSuccess, setWebhookSuccess] = useState<string | null>(null);

  const [whName, setWhName] = useState("");
  const [whProvider, setWhProvider] = useState<WebhookProvider>("TELEGRAM");
  const [whUrl, setWhUrl] = useState("");
  const [whChatId, setWhChatId] = useState("");
  const [creatingWh, setCreatingWh] = useState(false);

  const [wsName, setWsName] = useState("");
  const [wsOperator, setWsOperator] = useState("");
  const [wsPrivacy, setWsPrivacy] = useState<PrivacyRenderMode>("PRIVACY_WIREFRAME");
  const [wsThreshold, setWsThreshold] = useState(0.55);
  const [wsAudio, setWsAudio] = useState(true);
  const [wsNotif, setWsNotif] = useState(false);
  const [savingWs, setSavingWs] = useState(false);
  const [wsMessage, setWsMessage] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  const loadWebhooksAndLogs = useCallback(async () => {
    setLoading(true);
    try {
      const [whList, logList] = await Promise.all([fetchWebhooks(), fetchWebhookLogs()]);
      setWebhooks(whList);
      setLogs(logList);
    } catch (err) {
      setWebhookError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWebhooksAndLogs();
  }, [loadWebhooksAndLogs]);

  useEffect(() => {
    if (!workspace) return;
    setWsName(workspace.workspace_name);
    setWsOperator(workspace.operator_name);
    setWsPrivacy(workspace.default_privacy_mode);
    setWsThreshold(workspace.default_fall_threshold);
    setWsAudio(workspace.audio_alarm_enabled);
    setWsNotif(workspace.browser_notifications_enabled);
  }, [workspace]);

  const handleAddWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    setWebhookError(null);
    setWebhookSuccess(null);
    setCreatingWh(true);
    try {
      await createWebhook({
        name: whName.trim(),
        provider: whProvider,
        target_url: whUrl.trim(),
        telegram_chat_id: whProvider === "TELEGRAM" ? whChatId.trim() || null : null,
        enabled: true,
        events: ["FALL_DETECTED", "ZONE_BREACH"],
      });
      setWhName("");
      setWhUrl("");
      setWhChatId("");
      setWebhookSuccess("Alert channel added.");
      await loadWebhooksAndLogs();
    } catch (err) {
      setWebhookError(err instanceof Error ? err.message : String(err));
    } finally {
      setCreatingWh(false);
    }
  };

  const handleTestFire = async (wh: WebhookItem) => {
    setWebhookError(null);
    setWebhookSuccess(null);
    try {
      const res = await testWebhook(wh.webhook_id);
      setWebhookSuccess(
        res.success
          ? `Test alert delivered to ${wh.name} (HTTP ${res.status_code ?? 200}).`
          : `Test alert failed for ${wh.name}: ${res.response_preview}`
      );
      await loadWebhooksAndLogs();
    } catch (err) {
      setWebhookError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleToggleWebhook = async (wh: WebhookItem) => {
    setWebhookError(null);
    try {
      const updated = await updateWebhook(wh.webhook_id, { enabled: !wh.enabled });
      setWebhooks((prev) =>
        prev.map((item) => (item.webhook_id === updated.webhook_id ? updated : item))
      );
    } catch (err) {
      setWebhookError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteWebhook = async (wh: WebhookItem) => {
    setWebhookError(null);
    try {
      await deleteWebhook(wh.webhook_id);
      setWebhooks((prev) => prev.filter((item) => item.webhook_id !== wh.webhook_id));
    } catch (err) {
      setWebhookError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSaveWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingWs(true);
    setWsMessage(null);
    try {
      await updateWorkspaceSettings({
        workspace_name: wsName.trim(),
        operator_name: wsOperator.trim(),
        default_privacy_mode: wsPrivacy,
        default_fall_threshold: wsThreshold,
        audio_alarm_enabled: wsAudio,
        browser_notifications_enabled: wsNotif,
      });
      await refreshWorkspace();
      setWsMessage("Workspace preferences saved.");
    } catch (err) {
      setWsMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingWs(false);
    }
  };

  const handleRotateKey = async () => {
    setWsMessage(null);
    try {
      await rotateWorkspaceApiKey();
      await refreshWorkspace();
      setWsMessage("Developer API key rotated.");
    } catch (err) {
      setWsMessage(err instanceof Error ? err.message : String(err));
    }
  };

  const handleCopyKey = async () => {
    if (!workspace?.edge_api_key) return;
    try {
      await navigator.clipboard.writeText(workspace.edge_api_key);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-bold text-[var(--ink)]">
          Settings &amp; Alerts
        </h1>
        <p className="text-sm text-[var(--ink-muted)]">
          Adjust workspace defaults, Daylight or Night-Shift appearance, team alert channels, and
          developer keys.
        </p>
      </div>

      {/* Three Clean Tabs */}
      <div
        role="tablist"
        aria-label="Settings sections"
        className="inline-flex flex-wrap gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg-inset)] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "workspace"}
          onClick={() => setActiveTab("workspace")}
          className={`min-h-10 rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
            activeTab === "workspace"
              ? "bg-[var(--bg-surface)] text-[var(--primary-text)] shadow-sm"
              : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
          }`}
        >
          Workspace &amp; Appearance
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "channels"}
          onClick={() => setActiveTab("channels")}
          className={`min-h-10 rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
            activeTab === "channels"
              ? "bg-[var(--bg-surface)] text-[var(--primary-text)] shadow-sm"
              : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
          }`}
        >
          Alert Channels
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "developer"}
          onClick={() => setActiveTab("developer")}
          className={`min-h-10 rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
            activeTab === "developer"
              ? "bg-[var(--bg-surface)] text-[var(--primary-text)] shadow-sm"
              : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
          }`}
        >
          Developer Access
        </button>
      </div>

      {activeTab === "workspace" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="surface-card space-y-5 p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-[var(--ink)]">
                Workspace Defaults
              </h2>
              <button
                type="button"
                onClick={async () => {
                  await unlockAudioContext();
                  playTestChime();
                }}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-ground)] px-3 py-1.5 text-xs font-medium text-[var(--primary-text)] hover:bg-[var(--bg-inset)]"
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                Test Alert Sound
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveWorkspace(e)} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="ws-name" className="block font-medium text-[var(--ink)]">
                    Space / Facility Name
                  </label>
                  <input
                    id="ws-name"
                    required
                    value={wsName}
                    onChange={(e) => setWsName(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-ground)] px-3 py-2.5 text-[var(--ink)]"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="ws-operator" className="block font-medium text-[var(--ink)]">
                    Lead Coordinator
                  </label>
                  <input
                    id="ws-operator"
                    required
                    value={wsOperator}
                    onChange={(e) => setWsOperator(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-ground)] px-3 py-2.5 text-[var(--ink)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="ws-privacy" className="block font-medium text-[var(--ink)]">
                    Default Privacy Shield
                  </label>
                  <select
                    id="ws-privacy"
                    value={wsPrivacy}
                    onChange={(e) => setWsPrivacy(e.target.value as PrivacyRenderMode)}
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-ground)] px-3 py-2.5 text-[var(--ink)]"
                  >
                    {PRIVACY_MODES.map((m) => (
                      <option key={m} value={m}>
                        {humanPrivacyMode(m)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="ws-threshold" className="block font-medium text-[var(--ink)]">
                    Default Alert Sensitivity ({humanSensitivityLabel(wsThreshold)})
                  </label>
                  <select
                    id="ws-threshold"
                    value={
                      SENSITIVITY_OPTIONS.find((o) => Math.abs(o.value - wsThreshold) < 0.08)
                        ?.value ?? 0.55
                    }
                    onChange={(e) => setWsThreshold(Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-ground)] px-3 py-2.5 text-[var(--ink)]"
                  >
                    {SENSITIVITY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 pt-1">
                <label className="inline-flex items-center gap-2.5 text-[var(--ink)]">
                  <input
                    type="checkbox"
                    checked={wsAudio}
                    onChange={(e) => setWsAudio(e.target.checked)}
                    className="accent-[var(--primary)]"
                  />
                  Play an audible alert chime when a fall is confirmed
                </label>

                <label className="inline-flex items-center gap-2.5 text-[var(--ink)]">
                  <input
                    type="checkbox"
                    checked={wsNotif}
                    onChange={(e) => setWsNotif(e.target.checked)}
                    className="accent-[var(--primary)]"
                  />
                  Send desktop notifications when this tab is in the background
                </label>
              </div>

              <button
                type="submit"
                disabled={savingWs}
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--primary)] px-5 py-2.5 text-xs font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)] disabled:opacity-50"
              >
                {savingWs ? "Saving..." : "Save Workspace Preferences"}
              </button>
            </form>

            {wsMessage && (
              <div className="rounded-xl border border-[var(--safe)] bg-[var(--safe-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--safe)]">
                {wsMessage}
              </div>
            )}
          </section>

          <section className="surface-card space-y-5 p-6 lg:col-span-5">
            <div className="space-y-1">
              <h2 className="font-display text-base font-semibold text-[var(--ink)]">
                Appearance &amp; Setup
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Switch between Daylight Architectural Safety and Night-Shift Dark Mode for overnight
                nurse stations.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setTheme("light")}
                aria-pressed={theme === "light"}
                className={`flex flex-col items-start gap-2 rounded-xl border p-4 text-left ${
                  theme === "light"
                    ? "border-[var(--primary)] bg-[var(--primary-soft)]"
                    : "border-[var(--border)] bg-[var(--bg-ground)] hover:bg-[var(--bg-inset)]"
                }`}
              >
                <Sun className="h-4 w-4 text-[var(--caution)]" aria-hidden="true" />
                <div className="text-xs font-semibold text-[var(--ink)]">Daylight</div>
                <div className="text-[11px] text-[var(--ink-muted)]">Warm alabaster surfaces</div>
              </button>

              <button
                type="button"
                onClick={() => setTheme("dark")}
                aria-pressed={theme === "dark"}
                className={`flex flex-col items-start gap-2 rounded-xl border p-4 text-left ${
                  theme === "dark"
                    ? "border-[var(--primary)] bg-[var(--primary-soft)]"
                    : "border-[var(--border)] bg-[var(--bg-ground)] hover:bg-[var(--bg-inset)]"
                }`}
              >
                <Moon className="h-4 w-4 text-[var(--primary-text)]" aria-hidden="true" />
                <div className="text-xs font-semibold text-[var(--ink)]">Night-Shift Dark</div>
                <div className="text-[11px] text-[var(--ink-muted)]">Low-glare overnight theme</div>
              </button>
            </div>

            <div className="border-t border-[var(--border)] pt-4 space-y-2">
              <div className="text-xs font-semibold text-[var(--ink)]">First-Run Guided Setup</div>
              <p className="text-xs text-[var(--ink-muted)]">
                Re-open the 3-step setup wizard to pick a space preset, privacy shield, and camera
                source.
              </p>
              <button
                type="button"
                onClick={openOnboarding}
                className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-ground)] px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--bg-inset)]"
              >
                <Compass className="h-4 w-4 text-[var(--primary-text)]" aria-hidden="true" />
                Run Setup Wizard
              </button>
            </div>
          </section>
        </div>
      )}

      {activeTab === "channels" && (
        <div className="space-y-6">
          <div className="surface-card space-y-5 p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--ink)]">
                  Team Alert Channels
                </h2>
                <p className="text-xs text-[var(--ink-muted)]">
                  Send instant fall and danger-zone notifications to Telegram, Slack, Discord, or
                  any public HTTPS endpoint. Private network and local addresses are blocked
                  automatically for security.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadWebhooksAndLogs()}
                aria-label="Refresh alert channels"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-ground)] text-[var(--ink)] hover:bg-[var(--bg-inset)]"
              >
                <RefreshCw
                  className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
              </button>
            </div>

            {webhookError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[var(--alert)] bg-[var(--alert-soft)] px-4 py-3 text-xs font-medium text-[var(--alert-text)]"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{webhookError}</span>
              </div>
            )}

            {webhookSuccess && (
              <div className="rounded-xl border border-[var(--safe)] bg-[var(--safe-soft)] px-4 py-3 text-xs font-medium text-[var(--safe)]">
                {webhookSuccess}
              </div>
            )}

            <form
              onSubmit={(e) => void handleAddWebhook(e)}
              className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-12"
            >
              <div className="space-y-1 sm:col-span-4">
                <label htmlFor="wh-name" className="block font-medium text-[var(--ink)]">
                  Channel Name
                </label>
                <input
                  id="wh-name"
                  required
                  value={whName}
                  onChange={(e) => setWhName(e.target.value)}
                  placeholder="Care Team Telegram"
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-ground)] px-3 py-2.5 text-[var(--ink)]"
                />
              </div>

              <div className="space-y-1 sm:col-span-3">
                <label htmlFor="wh-provider" className="block font-medium text-[var(--ink)]">
                  Provider
                </label>
                <select
                  id="wh-provider"
                  value={whProvider}
                  onChange={(e) => setWhProvider(e.target.value as WebhookProvider)}
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-ground)] px-3 py-2.5 text-[var(--ink)]"
                >
                  {PROVIDERS.map((p) => (
                    <option key={p} value={p}>
                      {humanProviderName(p)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1 sm:col-span-5">
                <label htmlFor="wh-url" className="block font-medium text-[var(--ink)]">
                  Destination URL
                </label>
                <input
                  id="wh-url"
                  required
                  type="url"
                  value={whUrl}
                  onChange={(e) => setWhUrl(e.target.value)}
                  placeholder={PROVIDER_HINTS[whProvider].placeholder}
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-ground)] px-3 py-2.5 text-[var(--ink)]"
                />
              </div>

              <div className="sm:col-span-12">
                <p className="text-[11px] text-[var(--ink-muted)]">
                  {PROVIDER_HINTS[whProvider].hint}
                </p>
              </div>

              {whProvider === "TELEGRAM" && (
                <div className="space-y-1 sm:col-span-6">
                  <label htmlFor="wh-chatid" className="block font-medium text-[var(--ink)]">
                    Telegram Chat ID
                  </label>
                  <input
                    id="wh-chatid"
                    value={whChatId}
                    onChange={(e) => setWhChatId(e.target.value)}
                    placeholder="-1001234567890"
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-ground)] px-3 py-2.5 text-[var(--ink)]"
                  />
                </div>
              )}

              <div className="flex items-end sm:col-span-12">
                <button
                  type="submit"
                  disabled={creatingWh}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)] disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  {creatingWh ? "Checking URL..." : "Add Alert Channel"}
                </button>
              </div>
            </form>

            {/* Configured Channels List */}
            <div className="space-y-2.5 border-t border-[var(--border)] pt-4">
              {webhooks.length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)]">
                  No alert channels added yet. Add Telegram, Slack, Discord, or a custom webhook
                  above.
                </p>
              ) : (
                webhooks.map((wh) => (
                  <div
                    key={wh.webhook_id}
                    className="inset-panel flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[var(--ink)]">{wh.name}</span>
                        <span className="rounded-full bg-[var(--primary-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--primary-text)]">
                          {humanProviderName(wh.provider)}
                        </span>
                      </div>
                      <div className="truncate font-mono text-[11px] text-[var(--ink-muted)]">
                        {wh.target_url}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleToggleWebhook(wh)}
                        className={`min-h-9 rounded-lg px-3 py-1 text-[11px] font-semibold ${
                          wh.enabled
                            ? "bg-[var(--safe-soft)] text-[var(--safe)]"
                            : "bg-[var(--bg-surface)] text-[var(--ink-muted)] border border-[var(--border)]"
                        }`}
                      >
                        {wh.enabled ? "Active" : "Paused"}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleTestFire(wh)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[var(--primary-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--primary-text)] hover:opacity-90"
                      >
                        <Send className="h-3 w-3" aria-hidden="true" />
                        Test Alert
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDeleteWebhook(wh)}
                        aria-label={`Remove channel ${wh.name}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--alert-text)] hover:bg-[var(--alert-soft)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Delivery Logs */}
          <div className="surface-card space-y-3 p-6">
            <h3 className="font-display text-sm font-semibold text-[var(--ink)]">
              Recent Alert Deliveries
            </h3>
            {logs.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)]">
                No alert deliveries recorded yet. Click Test Alert on a channel or Run Alert Drill
                to inspect delivery status.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--border)] text-[11px] font-semibold text-[var(--ink-muted)]">
                    <tr>
                      <th className="py-2 pr-3">Result</th>
                      <th className="py-2 pr-3">Channel</th>
                      <th className="py-2 pr-3">HTTP</th>
                      <th className="py-2 pr-3">Details</th>
                      <th className="py-2">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)] font-mono text-[11px] tabular-nums">
                    {logs.map((log) => (
                      <tr key={log.log_id}>
                        <td className="py-2.5 pr-3 font-sans">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              log.success
                                ? "bg-[var(--safe-soft)] text-[var(--safe)]"
                                : "bg-[var(--alert-soft)] text-[var(--alert-text)]"
                            }`}
                          >
                            {log.success ? "Delivered" : "Failed"}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 text-[var(--ink)]">{log.webhook_id}</td>
                        <td className="py-2.5 pr-3 text-[var(--ink-muted)]">
                          {log.status_code ?? "-"}
                        </td>
                        <td className="max-w-xs truncate py-2.5 pr-3 text-[var(--ink-muted)]">
                          {log.response_preview}
                        </td>
                        <td className="py-2.5 text-[var(--ink-muted)]">
                          {new Date(log.created_at).toLocaleTimeString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === "developer" && (
        <div className="surface-card max-w-2xl space-y-5 p-6">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-[var(--ink)]">
              Edge Device API Key
            </h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Authenticate headless mini-PCs, Raspberry Pi gateways, or external VMS scripts posting
              17-joint posture windows to <code className="font-mono">/api/v1/infer-window</code>.
            </p>
          </div>

          <div className="inset-panel flex items-center gap-2 px-3.5 py-2.5 font-mono text-xs text-[var(--primary-text)]">
            <span className="min-w-0 flex-1 truncate">
              {workspace?.edge_api_key ?? "Loading..."}
            </span>
            <button
              type="button"
              onClick={() => void handleCopyKey()}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink)] hover:bg-[var(--bg-inset)]"
            >
              {copiedKey ? (
                <Check className="h-3 w-3 text-[var(--safe)]" aria-hidden="true" />
              ) : (
                <Copy className="h-3 w-3" aria-hidden="true" />
              )}
              {copiedKey ? "Copied" : "Copy"}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void handleRotateKey()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--caution)] bg-[var(--caution-soft)] px-4 py-2 text-xs font-semibold text-[var(--caution)] hover:opacity-90"
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              Rotate Edge API Key
            </button>
            <a
              href="/docs"
              className="inline-flex min-h-10 items-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-ground)] px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--bg-inset)]"
            >
              Open Swagger API Docs
            </a>
          </div>

          {wsMessage && (
            <div className="rounded-xl border border-[var(--safe)] bg-[var(--safe-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--safe)]">
              {wsMessage}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
