import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  Download,
  RefreshCw,
  Search,
  Siren,
  Trash2,
  X,
} from "lucide-react";
import { Avatar3DCanvas } from "../components/Avatar3DCanvas";
import { useWorkspace } from "../context/WorkspaceContext";
import {
  deleteIncident,
  fetchIncidents,
  getIncidentsExportCsvUrl,
  updateIncident,
} from "../lib/api";
import { BONE_EDGES_17 } from "../lib/poseEngine";
import type {
  IncidentItem,
  IncidentSeverity,
  IncidentStatus,
} from "../types/ergoskeleton";

const STATUS_TABS: (IncidentStatus | "ALL")[] = ["ALL", "OPEN", "ACKNOWLEDGED", "RESOLVED"];

export function IncidentsPage() {
  const { refreshOpenIncidents, triggerSimulateAlert } = useWorkspace();

  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<IncidentStatus | "ALL">("ALL");
  const [severityFilter, setSeverityFilter] = useState<IncidentSeverity | "ALL">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [snapshotIncident, setSnapshotIncident] = useState<IncidentItem | null>(null);
  const [notesDraft, setNotesDraft] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);

  const loadIncidents = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await fetchIncidents({
        status: statusFilter,
        severity: severityFilter,
      });
      setIncidents(list);
      await refreshOpenIncidents();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [refreshOpenIncidents, severityFilter, statusFilter]);

  useEffect(() => {
    void loadIncidents();
  }, [loadIncidents]);

  useEffect(() => {
    if (!snapshotIncident) return;
    setNotesDraft(snapshotIncident.notes ?? "");
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSnapshotIncident(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [snapshotIncident]);

  const handleStatusChange = async (inc: IncidentItem, status: IncidentStatus) => {
    setErrorMsg(null);
    try {
      const updated = await updateIncident(inc.incident_id, { status });
      setIncidents((prev) => prev.map((x) => (x.incident_id === updated.incident_id ? updated : x)));
      if (snapshotIncident?.incident_id === updated.incident_id) {
        setSnapshotIncident(updated);
      }
      await refreshOpenIncidents();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSaveNotes = async () => {
    if (!snapshotIncident) return;
    setSavingNotes(true);
    setErrorMsg(null);
    try {
      const updated = await updateIncident(snapshotIncident.incident_id, { notes: notesDraft });
      setIncidents((prev) => prev.map((x) => (x.incident_id === updated.incident_id ? updated : x)));
      setSnapshotIncident(updated);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingNotes(false);
    }
  };

  const handleDelete = async (inc: IncidentItem) => {
    setErrorMsg(null);
    try {
      await deleteIncident(inc.incident_id);
      setIncidents((prev) => prev.filter((x) => x.incident_id !== inc.incident_id));
      await refreshOpenIncidents();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSimulate = async () => {
    setSimulating(true);
    setErrorMsg(null);
    try {
      await triggerSimulateAlert();
      await loadIncidents();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSimulating(false);
    }
  };

  const q = searchQuery.trim().toLowerCase();
  const filtered = incidents.filter((inc) => {
    if (!q) return true;
    return (
      inc.incident_id.toLowerCase().includes(q) ||
      inc.camera_name.toLowerCase().includes(q) ||
      inc.location.toLowerCase().includes(q) ||
      inc.event_type.toLowerCase().includes(q) ||
      inc.notes.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Incidents &amp; Fall Alerts</h1>
          <p className="text-xs text-slate-400">
            Triage confirmed fall detections and ROI zone breaches. Every record stores 17-joint
            skeleton coordinates only, never video frames.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadIncidents()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>

          <a
            href={getIncidentsExportCsvUrl()}
            download="ergoskeleton-incidents.csv"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export CSV
          </a>

          <button
            type="button"
            onClick={() => void handleSimulate()}
            disabled={simulating}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
          >
            <Siren className="h-3.5 w-3.5" aria-hidden="true" />
            {simulating ? "Simulating..." : "Simulate Fall Incident"}
          </button>
        </div>
      </div>

      {/* Filters Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
        <div role="tablist" aria-label="Incident status filter" className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={statusFilter === tab}
              onClick={() => setStatusFilter(tab)}
              className={`min-h-9 rounded-lg px-3 py-1 font-mono text-xs font-semibold ring-1 transition ${
                statusFilter === tab
                  ? "bg-cyan-500 text-slate-950 ring-cyan-400"
                  : "bg-slate-950 text-slate-300 ring-slate-800 hover:bg-slate-800"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="inc-severity" className="sr-only">
            Filter by severity
          </label>
          <select
            id="inc-severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as IncidentSeverity | "ALL")}
            className="min-h-9 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-200"
          >
            <option value="ALL">All Severities</option>
            <option value="CRITICAL">CRITICAL</option>
            <option value="WARNING">WARNING</option>
          </select>

          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <label htmlFor="inc-search" className="sr-only">
              Search incidents
            </label>
            <input
              id="inc-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search camera, zone, ID..."
              className="min-h-9 w-52 rounded-lg border border-slate-700 bg-slate-950 py-1 pr-3 pl-8 text-xs text-slate-100 placeholder:text-slate-500"
            />
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-700 bg-rose-950/60 px-4 py-3 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-xl border border-slate-800 bg-slate-900/50"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-10 text-center space-y-3">
          <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400" aria-hidden="true" />
          <div className="text-sm font-semibold text-white">No incidents match this filter</div>
          <p className="text-xs text-slate-400">
            Clear your search filters or run Simulate Fall Incident to test the alerting workflow.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((inc) => {
            const sevBadge =
              inc.severity === "CRITICAL"
                ? "bg-rose-500/20 text-rose-300 ring-rose-500/50"
                : "bg-amber-500/20 text-amber-200 ring-amber-500/50";
            const statusBadge =
              inc.status === "OPEN"
                ? "bg-rose-500/15 text-rose-300 ring-rose-500/40"
                : inc.status === "ACKNOWLEDGED"
                  ? "bg-amber-500/15 text-amber-200 ring-amber-500/40"
                  : "bg-emerald-500/15 text-emerald-300 ring-emerald-500/40";

            return (
              <article
                key={inc.incident_id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4 lg:flex-row lg:items-center"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <AlertTriangle
                      className={`h-4 w-4 shrink-0 ${
                        inc.severity === "CRITICAL" ? "text-rose-400" : "text-amber-400"
                      }`}
                      aria-hidden="true"
                    />
                    <span className="font-mono text-xs font-bold text-white">
                      {inc.incident_id}
                    </span>
                    <span className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold ring-1 ${sevBadge}`}>
                      {inc.severity} · {inc.event_type}
                    </span>
                    <span className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold ring-1 ${statusBadge}`}>
                      {inc.status}
                    </span>
                  </div>

                  <div className="text-xs text-slate-300">
                    <strong className="text-white">{inc.camera_name}</strong>{" "}
                    <span className="text-slate-400">({inc.location || inc.camera_id})</span> ·{" "}
                    <span className="font-mono text-slate-400">
                      {new Date(inc.created_at).toLocaleString()}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-3 font-mono text-[11px] text-slate-400 tabular-nums">
                    <span>
                      Fall Prob:{" "}
                      <strong className="text-rose-300">{Math.round(inc.fall_prob * 100)}%</strong>
                    </span>
                    <span>
                      RULA: <strong className="text-white">{inc.rula_score}</strong>
                    </span>
                    <span>
                      Trunk: <strong className="text-slate-200">{inc.trunk_deg.toFixed(1)}°</strong>
                    </span>
                    <span>
                      Neck: <strong className="text-slate-200">{inc.neck_deg.toFixed(1)}°</strong>
                    </span>
                  </div>

                  {inc.notes && (
                    <p className="text-xs text-slate-400">Operator note: {inc.notes}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSnapshotIncident(inc)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 ring-1 ring-cyan-500/40 hover:bg-cyan-500/25"
                  >
                    <Box className="h-3.5 w-3.5" aria-hidden="true" />
                    Inspect 3D Snapshot
                  </button>

                  {inc.status === "OPEN" && (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(inc, "ACKNOWLEDGED")}
                      className="min-h-9 rounded-lg bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 ring-1 ring-amber-500/40 hover:bg-amber-500/25"
                    >
                      Acknowledge
                    </button>
                  )}

                  {inc.status !== "RESOLVED" && (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(inc, "RESOLVED")}
                      className="min-h-9 rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 ring-1 ring-emerald-500/40 hover:bg-emerald-500/25"
                    >
                      Resolve
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleDelete(inc)}
                    aria-label={`Delete incident ${inc.incident_id}`}
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-slate-950 text-rose-400 hover:bg-rose-950/60"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* 3D Skeleton Snapshot Modal */}
      {snapshotIncident && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="snapshot-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-2xl space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="snapshot-modal-title" className="font-display text-base font-bold text-white">
                  3D Skeleton Snapshot ({snapshotIncident.incident_id})
                </h2>
                <p className="text-xs text-slate-400">
                  {snapshotIncident.camera_name} · {snapshotIncident.event_type} ·{" "}
                  {Math.round(snapshotIncident.fall_prob * 100)}% fall prob · RULA{" "}
                  {snapshotIncident.rula_score}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSnapshotIncident(null)}
                aria-label="Close snapshot modal"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <Avatar3DCanvas
              pts={snapshotIncident.skeleton_snapshot ?? []}
              strain={new Array(17).fill(snapshotIncident.severity === "CRITICAL" ? 0.85 : 0.45)}
              boneEdges={BONE_EDGES_17}
              fallAlert={snapshotIncident.event_type === "FALL_DETECTED"}
              fpsLabel="Frozen 17x3 Snapshot"
              payloadBytes={204}
              title="Stored Zero-Pixel Skeleton"
              heightClass="h-[290px]"
            />

            <div className="space-y-2">
              <label htmlFor="incident-notes" className="block text-xs font-medium text-slate-300">
                Operator Triage Notes
              </label>
              <div className="flex gap-2">
                <input
                  id="incident-notes"
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Add response details or floor check note..."
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => void handleSaveNotes()}
                  disabled={savingNotes}
                  className="rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
                >
                  {savingNotes ? "Saving..." : "Save Note"}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-800 pt-3">
              {snapshotIncident.status === "OPEN" && (
                <button
                  type="button"
                  onClick={() => void handleStatusChange(snapshotIncident, "ACKNOWLEDGED")}
                  className="min-h-9 rounded-lg bg-amber-500/20 px-3.5 py-1.5 text-xs font-semibold text-amber-200 ring-1 ring-amber-500/40 hover:bg-amber-500/30"
                >
                  Acknowledge
                </button>
              )}
              {snapshotIncident.status !== "RESOLVED" && (
                <button
                  type="button"
                  onClick={() => void handleStatusChange(snapshotIncident, "RESOLVED")}
                  className="min-h-9 rounded-lg bg-emerald-500/20 px-3.5 py-1.5 text-xs font-semibold text-emerald-200 ring-1 ring-emerald-500/40 hover:bg-emerald-500/30"
                >
                  Resolve Incident
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
