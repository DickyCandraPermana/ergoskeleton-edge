import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  Check,
  Code2,
  Copy,
  Edit3,
  Plus,
  RefreshCw,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { useWorkspace } from "../context/WorkspaceContext";
import { createCamera, deleteCamera, fetchCameras, updateCamera } from "../lib/api";
import {
  humanCameraStatus,
  humanPrivacyMode,
  humanSensitivityLabel,
  humanSourceType,
} from "../lib/labels";
import type {
  CameraCreatePayload,
  CameraNode,
  CameraSourceType,
  PrivacyRenderMode,
} from "../types/ergoskeleton";

const SOURCE_OPTIONS: CameraSourceType[] = [
  "WEBCAM",
  "VIDEO_FILE",
  "SCREEN_CAPTURE",
  "EDGE_NODE",
  "URFD_BENCHMARK",
];

const PRIVACY_OPTIONS: PrivacyRenderMode[] = [
  "PRIVACY_WIREFRAME",
  "PRIVACY_SILHOUETTE",
  "OPERATOR_LIVE",
];

export function CamerasPage() {
  const navigate = useNavigate();
  const { workspace } = useWorkspace();

  const [cameras, setCameras] = useState<CameraNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCam, setEditingCam] = useState<CameraNode | null>(null);
  const [formName, setFormName] = useState("");
  const [formLocation, setFormLocation] = useState("");
  const [formSource, setFormSource] = useState<CameraSourceType>("WEBCAM");
  const [formPrivacy, setFormPrivacy] = useState<PrivacyRenderMode>("PRIVACY_WIREFRAME");
  const [formThreshold, setFormThreshold] = useState(0.55);
  const [formCooldown, setFormCooldown] = useState(15);
  const [submitting, setSubmitting] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadCameras = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await fetchCameras();
      setCameras(list);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCameras();
  }, [loadCameras]);

  useEffect(() => {
    if (!modalOpen && !drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setModalOpen(false);
        setDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen, modalOpen]);

  const openAddModal = () => {
    setEditingCam(null);
    setFormName("");
    setFormLocation("");
    setFormSource("WEBCAM");
    setFormPrivacy(workspace?.default_privacy_mode ?? "PRIVACY_WIREFRAME");
    setFormThreshold(workspace?.default_fall_threshold ?? 0.55);
    setFormCooldown(15);
    setModalOpen(true);
  };

  const openEditModal = (cam: CameraNode) => {
    setEditingCam(cam);
    setFormName(cam.name);
    setFormLocation(cam.location);
    setFormSource(cam.source_type);
    setFormPrivacy(cam.privacy_mode);
    setFormThreshold(cam.fall_threshold);
    setFormCooldown(cam.cooldown_sec);
    setModalOpen(true);
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      if (editingCam) {
        await updateCamera(editingCam.camera_id, {
          name: formName.trim(),
          location: formLocation.trim(),
          source_type: formSource,
          privacy_mode: formPrivacy,
          fall_threshold: formThreshold,
          cooldown_sec: formCooldown,
        });
      } else {
        const payload: CameraCreatePayload = {
          name: formName.trim(),
          location: formLocation.trim(),
          source_type: formSource,
          privacy_mode: formPrivacy,
          fall_threshold: formThreshold,
          cooldown_sec: formCooldown,
        };
        await createCamera(payload);
      }
      setModalOpen(false);
      await loadCameras();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (cam: CameraNode) => {
    setErrorMsg(null);
    try {
      await deleteCamera(cam.camera_id);
      setCameras((prev) => prev.filter((c) => c.camera_id !== cam.camera_id));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://ergoskeleton.thearinazs.my.id";
  const edgeApiKey = workspace?.edge_api_key ?? "ergo_live_...";

  const curlSnippet = `curl -X POST "${origin}/api/v1/infer-window" \\
  -H "Content-Type: application/json" \\
  -H "X-Edge-API-Key: ${edgeApiKey}" \\
  -d '{"camera_id":"${cameras[0]?.camera_id ?? "cam_lobby_01"}","auto_log_incident":true,"frames":[[[0,0,0]]]}'`;

  const pythonSnippet = `import httpx

# Send torso-normalized 15..45 frame x 17x3 skeleton window (0 raw pixels)
resp = httpx.post(
    "${origin}/api/v1/infer-window",
    headers={"X-Edge-API-Key": "${edgeApiKey}"},
    json={
        "camera_id": "${cameras[0]?.camera_id ?? "cam_lobby_01"}",
        "auto_log_incident": True,
        "frames": skeleton_window_17x3,
    },
)
print(resp.json())`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold text-[var(--ink)]">
            Rooms &amp; Cameras
          </h1>
          <p className="text-sm text-[var(--ink-muted)]">
            Manage monitored rooms, privacy shields, alert sensitivity, and connected devices.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadCameras()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--bg-inset)]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--primary-text)] hover:bg-[var(--bg-inset)]"
          >
            <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
            Hardware &amp; Developer API
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Room / Camera
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-[14px] border border-[var(--alert)] bg-[var(--alert-soft)] px-4 py-3 text-xs font-medium text-[var(--alert-text)]"
        >
          Could not load or save rooms: {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="surface-card h-52 animate-pulse p-5" />
          ))}
        </div>
      ) : cameras.length === 0 ? (
        <div className="surface-card space-y-3 p-10 text-center">
          <Video className="mx-auto h-8 w-8 text-[var(--ink-muted)]" aria-hidden="true" />
          <div className="font-display text-base font-semibold text-[var(--ink)]">
            No rooms added yet
          </div>
          <p className="text-xs text-[var(--ink-muted)]">
            Add your first room or camera feed to start private fall and posture monitoring.
          </p>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> Add Room / Camera
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {cameras.map((cam) => {
            const statusStyle =
              cam.status === "ONLINE"
                ? "bg-[var(--safe-soft)] text-[var(--safe)]"
                : cam.status === "STANDBY"
                  ? "bg-[var(--caution-soft)] text-[var(--caution)]"
                  : "bg-[var(--bg-inset)] text-[var(--ink-muted)]";

            return (
              <article
                key={cam.camera_id}
                className="surface-card flex flex-col justify-between space-y-4 p-5"
              >
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-lg font-semibold text-[var(--ink)]">
                          {cam.name}
                        </h2>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusStyle}`}
                        >
                          {humanCameraStatus(cam.status)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                        {cam.location || "General area"}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(cam)}
                        aria-label={`Edit ${cam.name}`}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg-ground)] text-[var(--ink-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(cam)}
                        aria-label={`Remove ${cam.name}`}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg-ground)] text-[var(--alert-text)] hover:bg-[var(--alert-soft)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="inset-panel grid grid-cols-2 gap-3 px-4 py-3 text-xs tabular-nums">
                    <div className="space-y-1.5">
                      <div className="text-[var(--ink-muted)]">
                        Source:{" "}
                        <span className="font-semibold text-[var(--ink)]">
                          {humanSourceType(cam.source_type)}
                        </span>
                      </div>
                      <div className="text-[var(--ink-muted)]">
                        Shield:{" "}
                        <span className="font-semibold text-[var(--primary-text)]">
                          {humanPrivacyMode(cam.privacy_mode)}
                        </span>
                      </div>
                      <div className="text-[var(--ink-muted)]">
                        Danger Zone:{" "}
                        <span className="font-semibold text-[var(--ink)]">
                          {cam.roi_polygon && cam.roi_polygon.length >= 3
                            ? `${cam.roi_polygon.length} corners set`
                            : "Full room"}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1.5 text-right">
                      <div className="text-[var(--ink-muted)]">
                        Sensitivity:{" "}
                        <span className="font-semibold text-[var(--ink)]">
                          {humanSensitivityLabel(cam.fall_threshold)} (
                          {Math.round(cam.fall_threshold * 100)}%)
                        </span>
                      </div>
                      <div className="text-[var(--ink-muted)]">
                        Alert Gap:{" "}
                        <span className="font-semibold text-[var(--ink)]">{cam.cooldown_sec}s</span>
                      </div>
                      <div className="text-[var(--ink-muted)]">
                        Checks:{" "}
                        <span className="font-semibold text-[var(--safe)]">
                          {cam.total_inferences}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-xs text-[var(--ink-muted)]">
                    {cam.last_seen_at
                      ? `Updated ${new Date(cam.last_seen_at).toLocaleString()}`
                      : "Ready to connect"}
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate(`/app?camera=${encodeURIComponent(cam.camera_id)}`)}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)]"
                  >
                    <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                    Watch Live
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add / Edit Room Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="camera-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={(e) => void handleSaveModal(e)}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-6 text-[var(--ink)]"
            style={{ boxShadow: "var(--shadow-modal)" }}
          >
            <div className="flex items-center justify-between">
              <h2 id="camera-modal-title" className="font-display text-lg font-bold text-[var(--ink)]">
                {editingCam ? `Edit ${editingCam.name}` : "Add Room / Camera"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="space-y-1">
                <label htmlFor="cam-name" className="block font-medium text-[var(--ink)]">
                  Room Name
                </label>
                <input
                  id="cam-name"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Living Room or East Wing Hall"
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-ground)] px-3 py-2.5 text-[var(--ink)]"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="cam-location" className="block font-medium text-[var(--ink)]">
                  Location / Floor
                </label>
                <input
                  id="cam-location"
                  value={formLocation}
                  onChange={(e) => setFormLocation(e.target.value)}
                  placeholder="Ground Floor / Care Wing B"
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-ground)] px-3 py-2.5 text-[var(--ink)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="cam-source" className="block font-medium text-[var(--ink)]">
                    Feed Source
                  </label>
                  <select
                    id="cam-source"
                    value={formSource}
                    onChange={(e) => setFormSource(e.target.value as CameraSourceType)}
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-ground)] px-2.5 py-2.5 text-[var(--ink)]"
                  >
                    {SOURCE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {humanSourceType(opt)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="cam-privacy" className="block font-medium text-[var(--ink)]">
                    Privacy Shield
                  </label>
                  <select
                    id="cam-privacy"
                    value={formPrivacy}
                    onChange={(e) => setFormPrivacy(e.target.value as PrivacyRenderMode)}
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-ground)] px-2.5 py-2.5 text-[var(--ink)]"
                  >
                    {PRIVACY_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {humanPrivacyMode(opt)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="cam-threshold" className="block font-medium text-[var(--ink)]">
                    Sensitivity ({Math.round(formThreshold * 100)}%)
                  </label>
                  <input
                    id="cam-threshold"
                    type="number"
                    min={0.1}
                    max={0.95}
                    step={0.05}
                    value={formThreshold}
                    onChange={(e) => setFormThreshold(Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-ground)] px-3 py-2.5 text-[var(--ink)]"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="cam-cooldown" className="block font-medium text-[var(--ink)]">
                    Alert Cooldown (sec)
                  </label>
                  <input
                    id="cam-cooldown"
                    type="number"
                    min={1}
                    max={3600}
                    value={formCooldown}
                    onChange={(e) => setFormCooldown(Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-ground)] px-3 py-2.5 text-[var(--ink)]"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-10 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--bg-inset)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-10 rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)] disabled:opacity-50"
              >
                {submitting ? "Saving..." : editingCam ? "Save Changes" : "Add Room"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Hardware & Developer API Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edge-drawer-title"
            className="flex h-full w-full max-w-lg flex-col justify-between overflow-y-auto border-l border-[var(--border)] bg-[var(--bg-surface)] p-6 text-[var(--ink)]"
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                <h2 id="edge-drawer-title" className="font-display text-lg font-bold text-[var(--ink)]">
                  Hardware &amp; Developer API
                </h2>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close drawer"
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                Connect dedicated edge mini-PCs, Jetson boards, or local camera gateways directly to{" "}
                <code className="font-mono text-[var(--primary-text)]">/api/v1/infer-window</code>{" "}
                using anonymous 17x3 posture windows. No raw video leaves the device.
              </p>

              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-[var(--ink)]">Workspace Edge API Key</div>
                <div className="inset-panel flex items-center justify-between gap-2 px-3 py-2 font-mono text-xs text-[var(--primary-text)]">
                  <span className="truncate">{edgeApiKey}</span>
                  <button
                    type="button"
                    onClick={() => void handleCopy("key", edgeApiKey)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink)] hover:bg-[var(--bg-inset)]"
                  >
                    {copiedId === "key" ? (
                      <Check className="h-3 w-3 text-[var(--safe)]" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3 w-3" aria-hidden="true" />
                    )}
                    {copiedId === "key" ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--ink)]">cURL Example</span>
                  <button
                    type="button"
                    onClick={() => void handleCopy("curl", curlSnippet)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--primary-text)] hover:underline"
                  >
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    {copiedId === "curl" ? "Copied" : "Copy"}
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-xl border border-[#1E2724] bg-[#0B0F0E] p-3.5 font-mono text-[11px] text-[#F2F0EB]">
                  {curlSnippet}
                </pre>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--ink)]">
                    Python Edge Client
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy("py", pythonSnippet)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--primary-text)] hover:underline"
                  >
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    {copiedId === "py" ? "Copied" : "Copy"}
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-xl border border-[#1E2724] bg-[#0B0F0E] p-3.5 font-mono text-[11px] text-[#F2F0EB]">
                  {pythonSnippet}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
