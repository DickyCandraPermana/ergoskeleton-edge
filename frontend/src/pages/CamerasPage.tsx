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

  // Add / Edit Camera modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCam, setEditingCam] = useState<CameraNode | null>(null);
  const [formName, setFormName] = useState("");
  const [formLocation, setFormLocation] = useState("");
  const [formSource, setFormSource] = useState<CameraSourceType>("WEBCAM");
  const [formPrivacy, setFormPrivacy] = useState<PrivacyRenderMode>("PRIVACY_WIREFRAME");
  const [formThreshold, setFormThreshold] = useState(0.55);
  const [formCooldown, setFormCooldown] = useState(15);
  const [submitting, setSubmitting] = useState(false);

  // Edge Node Integration Drawer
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

  const origin = typeof window !== "undefined" ? window.location.origin : "https://ergoskeleton.thearinazs.my.id";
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
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">CCTV Camera Wall</h1>
          <p className="text-xs text-slate-400">
            Manage monitored zones, privacy shields, fall thresholds, and on-premise edge nodes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadCameras()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-slate-800"
          >
            <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
            Edge Node SDK
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Camera Node
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-700 bg-rose-950/60 px-4 py-3 text-xs text-rose-200">
          Failed to load or update cameras: {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-56 animate-pulse rounded-xl border border-slate-800 bg-slate-900/50 p-5"
            />
          ))}
        </div>
      ) : cameras.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-10 text-center space-y-3">
          <Video className="mx-auto h-8 w-8 text-slate-500" aria-hidden="true" />
          <div className="text-sm font-semibold text-white">No CCTV camera nodes configured</div>
          <p className="text-xs text-slate-400">
            Register a webcam, video upload zone, or edge node to start privacy-first fall detection.
          </p>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950"
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> Add Camera Node
          </button>
        </div>
      ) : (
        /* 2x2 CCTV Wall Grid */
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {cameras.map((cam) => {
            const statusStyle =
              cam.status === "ONLINE"
                ? "bg-emerald-500/15 text-emerald-300 ring-emerald-500/40"
                : cam.status === "STANDBY"
                  ? "bg-amber-500/15 text-amber-200 ring-amber-500/40"
                  : "bg-slate-800 text-slate-300 ring-slate-700";

            return (
              <article
                key={cam.camera_id}
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="font-display text-base font-bold text-white">{cam.name}</h2>
                        <span
                          className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold ring-1 ${statusStyle}`}
                        >
                          {cam.status}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {cam.location || "Unassigned Location"} ·{" "}
                        <span className="font-mono text-slate-300">{cam.camera_id}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(cam)}
                        aria-label={`Edit ${cam.name}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800 hover:text-white"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(cam)}
                        aria-label={`Delete ${cam.name}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-slate-950 text-rose-400 hover:bg-rose-950/60 hover:text-rose-200"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Mini Wireframe Wall Tile */}
                  <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950 px-3.5 py-3 font-mono text-[11px]">
                    <div className="space-y-1">
                      <div className="text-slate-400">
                        SOURCE: <span className="text-slate-100">{cam.source_type}</span>
                      </div>
                      <div className="text-slate-400">
                        SHIELD: <span className="text-cyan-300">{cam.privacy_mode}</span>
                      </div>
                      <div className="text-slate-400">
                        ROI ZONE:{" "}
                        <span className="text-amber-300">
                          {cam.roi_polygon && cam.roi_polygon.length >= 3
                            ? `${cam.roi_polygon.length} vertices`
                            : "Full Frame"}
                        </span>
                      </div>
                    </div>

                    <div className="text-right tabular-nums space-y-1">
                      <div className="text-slate-400">
                        THRESHOLD:{" "}
                        <span className="text-white">{Math.round(cam.fall_threshold * 100)}%</span>
                      </div>
                      <div className="text-slate-400">
                        COOLDOWN: <span className="text-white">{cam.cooldown_sec}s</span>
                      </div>
                      <div className="text-slate-400">
                        WINDOWS: <span className="text-emerald-400">{cam.total_inferences}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="font-mono text-[10px] text-slate-400">
                    {cam.last_seen_at
                      ? `Last seen: ${new Date(cam.last_seen_at).toLocaleString()}`
                      : "Awaiting first inference"}
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate(`/app?camera=${encodeURIComponent(cam.camera_id)}`)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 ring-1 ring-cyan-500/40 hover:bg-cyan-500/25"
                  >
                    <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                    Launch Live Monitor
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add / Edit Camera Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="camera-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={(e) => void handleSaveModal(e)}
            className="w-full max-w-md space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 id="camera-modal-title" className="font-display text-base font-bold text-white">
                {editingCam ? `Edit ${editingCam.name}` : "Add CCTV Camera Node"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="space-y-1">
                <label htmlFor="cam-name" className="block font-medium text-slate-300">
                  Camera Name
                </label>
                <input
                  id="cam-name"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Loading Dock CCTV-04"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="cam-location" className="block font-medium text-slate-300">
                  Location / Zone
                </label>
                <input
                  id="cam-location"
                  value={formLocation}
                  onChange={(e) => setFormLocation(e.target.value)}
                  placeholder="North Corridor / Bay B"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="cam-source" className="block font-medium text-slate-300">
                    Source Type
                  </label>
                  <select
                    id="cam-source"
                    value={formSource}
                    onChange={(e) => setFormSource(e.target.value as CameraSourceType)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-100"
                  >
                    {SOURCE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="cam-privacy" className="block font-medium text-slate-300">
                    Privacy Mode
                  </label>
                  <select
                    id="cam-privacy"
                    value={formPrivacy}
                    onChange={(e) => setFormPrivacy(e.target.value as PrivacyRenderMode)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-100"
                  >
                    {PRIVACY_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="cam-threshold" className="block font-medium text-slate-300">
                    Fall Threshold ({Math.round(formThreshold * 100)}%)
                  </label>
                  <input
                    id="cam-threshold"
                    type="number"
                    min={0.1}
                    max={0.95}
                    step={0.05}
                    value={formThreshold}
                    onChange={(e) => setFormThreshold(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="cam-cooldown" className="block font-medium text-slate-300">
                    Alert Cooldown (sec)
                  </label>
                  <input
                    id="cam-cooldown"
                    type="number"
                    min={1}
                    max={3600}
                    value={formCooldown}
                    onChange={(e) => setFormCooldown(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-10 rounded-lg border border-slate-700 bg-slate-950 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-10 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
              >
                {submitting ? "Saving..." : editingCam ? "Save Changes" : "Create Camera Node"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edge Node Integration Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edge-drawer-title"
            className="flex h-full w-full max-w-lg flex-col justify-between overflow-y-auto border-l border-slate-800 bg-slate-950 p-6"
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h2 id="edge-drawer-title" className="font-display text-lg font-bold text-white">
                  Edge Node Integration
                </h2>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close drawer"
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-900 hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <p className="text-xs leading-relaxed text-slate-300">
                Connect headless Jetson, Raspberry Pi, or on-prem VMS workers directly to{" "}
                <code className="font-mono text-cyan-300">/api/v1/infer-window</code> using
                torso-normalized 17x3 skeleton arrays. Zero raw video leaves the edge node.
              </p>

              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase text-slate-400">
                  Workspace Edge API Key
                </div>
                <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 font-mono text-xs text-emerald-300">
                  <span className="truncate">{edgeApiKey}</span>
                  <button
                    type="button"
                    onClick={() => void handleCopy("key", edgeApiKey)}
                    className="inline-flex shrink-0 items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
                  >
                    {copiedId === "key" ? (
                      <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3 w-3" aria-hidden="true" />
                    )}
                    {copiedId === "key" ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase text-slate-400">
                    cURL Example
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy("curl", curlSnippet)}
                    className="inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:text-cyan-200"
                  >
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    {copiedId === "curl" ? "Copied" : "Copy"}
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-900 p-3 font-mono text-[11px] text-slate-200">
                  {curlSnippet}
                </pre>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase text-slate-400">
                    Python Edge Client
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy("py", pythonSnippet)}
                    className="inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:text-cyan-200"
                  >
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    {copiedId === "py" ? "Copied" : "Copy"}
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-900 p-3 font-mono text-[11px] text-slate-200">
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
