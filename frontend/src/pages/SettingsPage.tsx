import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  KeyRound,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  Volume2,
} from "lucide-react";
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
import type {
  PrivacyRenderMode,
  WebhookItem,
  WebhookLogItem,
  WebhookProvider,
} from "../types/ergoskeleton";

const PROVIDERS: WebhookProvider[] = ["DISCORD", "SLACK", "TELEGRAM", "GENERIC"];
const PRIVACY_MODES: PrivacyRenderMode[] = [
  "PRIVACY_WIREFRAME",
  "PRIVACY_SILHOUETTE",
  "OPERATOR_LIVE",
];

export function SettingsPage() {
  const { workspace, refreshWorkspace } = useWorkspace();

  const [webhooks, setWebhooks] = useState<WebhookItem[]>([]);
  const [logs, setLogs] = useState<WebhookLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [webhookError, setWebhookError] = useState<string | null>(null);
  const [webhookSuccess, setWebhookSuccess] = useState<string | null>(null);

  // Add Webhook form
  const [whName, setWhName] = useState("");
  const [whProvider, setWhProvider] = useState<WebhookProvider>("DISCORD");
  const [whUrl, setWhUrl] = useState("");
  const [whChatId, setWhChatId] = useState("");
  const [creatingWh, setCreatingWh] = useState(false);

  // Workspace Settings form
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
      setWebhookSuccess("Webhook endpoint saved.");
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
          ? `Test webhook delivered to ${wh.name} (HTTP ${res.status_code ?? 200}).`
          : `Test webhook failed for ${wh.name}: ${res.response_preview}`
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
      setWebhooks((prev) => prev.map((item) => (item.webhook_id === updated.webhook_id ? updated : item)));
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
      setWsMessage("Workspace settings saved.");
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
      setWsMessage("Edge API key rotated.");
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
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Integrations &amp; Settings</h1>
        <p className="text-xs text-slate-400">
          Configure SSRF-guarded outbound webhooks, workspace safety defaults, and Edge API keys.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Workspace Settings & API Key */}
        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-white">Workspace Defaults</h2>
            <button
              type="button"
              onClick={async () => {
                await unlockAudioContext();
                playTestChime();
              }}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-medium text-emerald-300 hover:bg-slate-800"
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              Test Alarm Chime
            </button>
          </div>

          <form onSubmit={(e) => void handleSaveWorkspace(e)} className="space-y-3 text-xs">
            <div className="space-y-1">
              <label htmlFor="ws-name" className="block font-medium text-slate-300">
                Facility / Workspace Name
              </label>
              <input
                id="ws-name"
                required
                value={wsName}
                onChange={(e) => setWsName(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="ws-operator" className="block font-medium text-slate-300">
                Lead Safety Operator
              </label>
              <input
                id="ws-operator"
                required
                value={wsOperator}
                onChange={(e) => setWsOperator(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="ws-privacy" className="block font-medium text-slate-300">
                  Default Privacy Mode
                </label>
                <select
                  id="ws-privacy"
                  value={wsPrivacy}
                  onChange={(e) => setWsPrivacy(e.target.value as PrivacyRenderMode)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-100"
                >
                  {PRIVACY_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="ws-threshold" className="block font-medium text-slate-300">
                  Default Fall Threshold
                </label>
                <input
                  id="ws-threshold"
                  type="number"
                  min={0.1}
                  max={0.95}
                  step={0.05}
                  value={wsThreshold}
                  onChange={(e) => setWsThreshold(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <label className="inline-flex items-center gap-2 text-slate-200">
                <input
                  type="checkbox"
                  checked={wsAudio}
                  onChange={(e) => setWsAudio(e.target.checked)}
                  className="accent-cyan-400"
                />
                Enable synthesized Web Audio fall alarm
              </label>

              <label className="inline-flex items-center gap-2 text-slate-200">
                <input
                  type="checkbox"
                  checked={wsNotif}
                  onChange={(e) => setWsNotif(e.target.checked)}
                  className="accent-cyan-400"
                />
                Enable browser notifications when tab is backgrounded
              </label>
            </div>

            <button
              type="submit"
              disabled={savingWs}
              className="mt-2 inline-flex min-h-10 w-full items-center justify-center rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              {savingWs ? "Saving..." : "Save Workspace Settings"}
            </button>
          </form>

          {wsMessage && (
            <div className="rounded-lg border border-cyan-500/40 bg-cyan-950/40 px-3 py-2 text-xs text-cyan-200">
              {wsMessage}
            </div>
          )}

          {/* Edge API Key */}
          <div className="space-y-2 border-t border-slate-800 pt-4">
            <div className="text-xs font-semibold text-slate-200">Edge API Key</div>
            <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 font-mono text-xs text-emerald-300">
              <span className="min-w-0 flex-1 truncate">
                {workspace?.edge_api_key ?? "Loading..."}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyKey()}
                className="inline-flex shrink-0 items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
              >
                {copiedKey ? (
                  <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Copy className="h-3 w-3" aria-hidden="true" />
                )}
                {copiedKey ? "Copied" : "Copy"}
              </button>
            </div>
            <button
              type="button"
              onClick={() => void handleRotateKey()}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              Rotate Edge API Key
            </button>
          </div>
        </section>

        {/* Right: Outbound Webhooks CRUD + Delivery Logs */}
        <section className="space-y-5 lg:col-span-7">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  Outbound Alert Webhooks
                </h2>
                <p className="text-xs text-slate-400">
                  Public HTTPS/HTTP targets only. Loopback, RFC1918, and cloud metadata IPs are
                  blocked by the SSRF guard.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadWebhooksAndLogs()}
                aria-label="Refresh webhooks"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              </button>
            </div>

            {webhookError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-500/60 bg-rose-950/70 px-3.5 py-2.5 text-xs text-rose-200"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
                <span>{webhookError}</span>
              </div>
            )}

            {webhookSuccess && (
              <div className="rounded-lg border border-emerald-500/50 bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-200">
                {webhookSuccess}
              </div>
            )}

            <form onSubmit={(e) => void handleAddWebhook(e)} className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-12">
              <div className="space-y-1 sm:col-span-4">
                <label htmlFor="wh-name" className="block font-medium text-slate-300">
                  Webhook Name
                </label>
                <input
                  id="wh-name"
                  required
                  value={whName}
                  onChange={(e) => setWhName(e.target.value)}
                  placeholder="Ward Nurse Discord"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                />
              </div>

              <div className="space-y-1 sm:col-span-3">
                <label htmlFor="wh-provider" className="block font-medium text-slate-300">
                  Provider
                </label>
                <select
                  id="wh-provider"
                  value={whProvider}
                  onChange={(e) => setWhProvider(e.target.value as WebhookProvider)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-100"
                >
                  {PROVIDERS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1 sm:col-span-5">
                <label htmlFor="wh-url" className="block font-medium text-slate-300">
                  Target URL
                </label>
                <input
                  id="wh-url"
                  required
                  type="url"
                  value={whUrl}
                  onChange={(e) => setWhUrl(e.target.value)}
                  placeholder="https://discord.com/api/webhooks/..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                />
              </div>

              {whProvider === "TELEGRAM" && (
                <div className="space-y-1 sm:col-span-6">
                  <label htmlFor="wh-chatid" className="block font-medium text-slate-300">
                    Telegram Chat ID
                  </label>
                  <input
                    id="wh-chatid"
                    value={whChatId}
                    onChange={(e) => setWhChatId(e.target.value)}
                    placeholder="-1001234567890"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                  />
                </div>
              )}

              <div className="flex items-end sm:col-span-12">
                <button
                  type="submit"
                  disabled={creatingWh}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  {creatingWh ? "Validating..." : "Add Webhook"}
                </button>
              </div>
            </form>

            {/* Configured Webhooks List */}
            <div className="space-y-2 border-t border-slate-800 pt-4">
              {webhooks.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No outbound webhooks configured yet. Add a Discord, Slack, Telegram, or generic
                  endpoint above.
                </p>
              ) : (
                webhooks.map((wh) => (
                  <div
                    key={wh.webhook_id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white">{wh.name}</span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                          {wh.provider}
                        </span>
                      </div>
                      <div className="truncate font-mono text-[11px] text-slate-400">
                        {wh.target_url}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleToggleWebhook(wh)}
                        className={`min-h-8 rounded-md px-2.5 py-1 font-mono text-[10px] font-semibold ring-1 ${
                          wh.enabled
                            ? "bg-emerald-500/15 text-emerald-300 ring-emerald-500/40"
                            : "bg-slate-900 text-slate-400 ring-slate-700"
                        }`}
                      >
                        {wh.enabled ? "ENABLED" : "PAUSED"}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleTestFire(wh)}
                        className="inline-flex min-h-8 items-center gap-1 rounded-md bg-cyan-500/15 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 ring-1 ring-cyan-500/40 hover:bg-cyan-500/25"
                      >
                        <Send className="h-3 w-3" aria-hidden="true" />
                        Test Fire
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDeleteWebhook(wh)}
                        aria-label={`Delete webhook ${wh.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-800 text-rose-400 hover:bg-rose-950/60"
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
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Webhook Delivery Logs
            </h3>
            {logs.length === 0 ? (
              <p className="text-xs text-slate-400">
                No webhook deliveries recorded yet. Trigger Test Fire or Simulate Alert to inspect
                delivery status.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 font-mono text-[10px] uppercase text-slate-400">
                    <tr>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Webhook</th>
                      <th className="py-2 pr-3">HTTP</th>
                      <th className="py-2 pr-3">Response Preview</th>
                      <th className="py-2">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 font-mono text-[11px]">
                    {logs.map((log) => (
                      <tr key={log.log_id}>
                        <td className="py-2 pr-3">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              log.success
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "bg-rose-500/15 text-rose-300"
                            }`}
                          >
                            {log.success ? "OK" : "FAIL"}
                          </span>
                        </td>
                        <td className="py-2 pr-3 text-slate-200">{log.webhook_id}</td>
                        <td className="py-2 pr-3 text-slate-300">{log.status_code ?? "-"}</td>
                        <td className="max-w-xs truncate py-2 pr-3 text-slate-400">
                          {log.response_preview}
                        </td>
                        <td className="py-2 text-slate-400">
                          {new Date(log.created_at).toLocaleTimeString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
