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
import { humanAlertNote, humanEventType, humanIncidentStatus, humanSeverity } from "../lib/labels";
import { BONE_EDGES_17 } from "../lib/poseEngine";
import type {
  IncidentItem,
  IncidentSeverity,
  IncidentStatus,
} from "../types/ergoskeleton";

const STATUS_TABS: { value: IncidentStatus | "ALL"; label: string }[] = [
  { value: "ALL", label: "All Alerts" },
  { value: "OPEN", label: "Needs Review" },
  { value: "ACKNOWLEDGED", label: "Acknowledged" },
  { value: "RESOLVED", label: "Resolved" },
];

export function IncidentsPage() {
  const { incidentsVersion, refreshOpenIncidents, triggerSimulateAlert } = useWorkspace();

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
  }, [loadIncidents, incidentsVersion]);

  useEffect(() => {
    if (!snapshotIncident) return;
    setNotesDraft(humanAlertNote(snapshotIncident.notes ?? ""));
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
      humanEventType(inc.event_type).toLowerCase().includes(q) ||
      inc.notes.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold text-[var(--ink)]">Safety Alerts</h1>
          <p className="text-sm text-[var(--ink-muted)]">
            Review confirmed falls and danger-zone alerts. Each record saves an anonymous 3D posture
            replay, never raw video.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadIncidents()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--bg-inset)]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>

          <a
            href={getIncidentsExportCsvUrl()}
            download="siluet-safety-log.csv"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--primary-text)] hover:bg-[var(--bg-inset)]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export Safety Log (CSV)
          </a>

          <button
            type="button"
            onClick={() => void handleSimulate()}
            disabled={simulating}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--caution)] bg-[var(--caution-soft)] px-4 py-2 text-xs font-semibold text-[var(--caution)] hover:opacity-90 disabled:opacity-50"
          >
            <Siren className="h-3.5 w-3.5" aria-hidden="true" />
            {simulating ? "Running Drill..." : "Run Alert Drill"}
          </button>
        </div>
      </div>

      {/* Filters Row */}
      <div className="surface-card flex flex-wrap items-center justify-between gap-3 p-3.5">
        <div
          role="tablist"
          aria-label="Filter alerts by review status"
          className="flex flex-wrap gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg-inset)] p-1"
        >
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={statusFilter === tab.value}
              onClick={() => setStatusFilter(tab.value)}
              className={`min-h-9 rounded-lg px-3.5 py-1 text-xs font-semibold transition-colors ${
                statusFilter === tab.value
                  ? "bg-[var(--bg-surface)] text-[var(--primary-text)] shadow-sm"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="inc-severity" className="sr-only">
            Filter by urgency
          </label>
          <select
            id="inc-severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as IncidentSeverity | "ALL")}
            className="min-h-10 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink)]"
          >
            <option value="ALL">All Urgency Levels</option>
            <option value="CRITICAL">Urgent</option>
            <option value="WARNING">Advisory</option>
          </select>

          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]"
              aria-hidden="true"
            />
            <label htmlFor="inc-search" className="sr-only">
              Search safety alerts
            </label>
            <input
              id="inc-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search room, note, or event..."
              className="min-h-10 w-56 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] py-1.5 pr-3 pl-8 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)]"
            />
          </div>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-[14px] border border-[var(--alert)] bg-[var(--alert-soft)] px-4 py-3 text-xs font-medium text-[var(--alert-text)]"
        >
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="surface-card h-24 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="surface-card space-y-3 p-10 text-center">
          <CheckCircle2 className="mx-auto h-8 w-8 text-[var(--safe)]" aria-hidden="true" />
          <div className="font-display text-base font-semibold text-[var(--ink)]">
            No alerts match this view
          </div>
          <p className="text-xs text-[var(--ink-muted)]">
            Clear your filters or click Run Alert Drill to verify your team notification workflow.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((inc) => {
            const sevBadge =
              inc.severity === "CRITICAL"
                ? "bg-[var(--alert-soft)] text-[var(--alert-text)]"
                : "bg-[var(--caution-soft)] text-[var(--caution)]";
            const statusBadge =
              inc.status === "OPEN"
                ? "bg-[var(--alert-soft)] text-[var(--alert-text)]"
                : inc.status === "ACKNOWLEDGED"
                  ? "bg-[var(--caution-soft)] text-[var(--caution)]"
                  : "bg-[var(--safe-soft)] text-[var(--safe)]";

            return (
              <article
                key={inc.incident_id}
                className="surface-card flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <AlertTriangle
                      className={`h-4 w-4 shrink-0 ${
                        inc.severity === "CRITICAL"
                          ? "text-[var(--alert-text)]"
                          : "text-[var(--caution)]"
                      }`}
                      aria-hidden="true"
                    />
                    <span className="font-display text-base font-semibold text-[var(--ink)]">
                      {humanEventType(inc.event_type)}
                    </span>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${sevBadge}`}>
                      {humanSeverity(inc.severity)}
                    </span>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusBadge}`}>
                      {humanIncidentStatus(inc.status)}
                    </span>
                  </div>

                  <div className="text-xs text-[var(--ink-muted)]">
                    <strong className="text-[var(--ink)]">{inc.camera_name}</strong>{" "}
                    {inc.location ? `(${inc.location})` : ""} ·{" "}
                    <span className="tabular-nums">{new Date(inc.created_at).toLocaleString()}</span>
                  </div>

                  <div className="flex flex-wrap gap-4 text-xs text-[var(--ink-muted)] tabular-nums">
                    <span>
                      Confidence:{" "}
                      <strong className="font-mono text-[var(--alert-text)]">
                        {Math.round(inc.fall_prob * 100)}%
                      </strong>
                    </span>
                    <span>
                      Posture Risk:{" "}
                      <strong className="font-mono text-[var(--ink)]">{inc.rula_score}/7</strong>
                    </span>
                    <span>
                      Back Bend:{" "}
                      <strong className="font-mono text-[var(--ink)]">
                        {inc.trunk_deg.toFixed(1)}°
                      </strong>
                    </span>
                    <span>
                      Neck Tilt:{" "}
                      <strong className="font-mono text-[var(--ink)]">
                        {inc.neck_deg.toFixed(1)}°
                      </strong>
                    </span>
                  </div>

                  {inc.notes && (
                    <p className="text-xs text-[var(--ink-muted)]">
                      Note: <span className="text-[var(--ink)]">{humanAlertNote(inc.notes)}</span>
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSnapshotIncident(inc)}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--primary-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--primary-text)] hover:opacity-90"
                  >
                    <Box className="h-3.5 w-3.5" aria-hidden="true" />
                    Inspect 3D Posture Replay
                  </button>

                  {inc.status === "OPEN" && (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(inc, "ACKNOWLEDGED")}
                      className="min-h-10 rounded-xl border border-[var(--caution)] bg-[var(--caution-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--caution)] hover:opacity-90"
                    >
                      Acknowledge
                    </button>
                  )}

                  {inc.status !== "RESOLVED" && (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(inc, "RESOLVED")}
                      className="min-h-10 rounded-xl border border-[var(--safe)] bg-[var(--safe-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--safe)] hover:opacity-90"
                    >
                      Resolve
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleDelete(inc)}
                    aria-label={`Remove alert from ${inc.camera_name}`}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg-ground)] text-[var(--alert-text)] hover:bg-[var(--alert-soft)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* 3D Posture Replay Modal */}
      {snapshotIncident && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="snapshot-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
        >
          <div
            className="w-full max-w-2xl space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-6 text-[var(--ink)]"
            style={{ boxShadow: "var(--shadow-modal)" }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="snapshot-modal-title" className="font-display text-lg font-bold text-[var(--ink)]">
                  3D Posture Replay
                </h2>
                <p className="text-xs text-[var(--ink-muted)]">
                  {snapshotIncident.camera_name} · {humanEventType(snapshotIncident.event_type)} ·{" "}
                  {Math.round(snapshotIncident.fall_prob * 100)}% confidence · Posture{" "}
                  {snapshotIncident.rula_score}/7
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSnapshotIncident(null)}
                aria-label="Close posture replay modal"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <Avatar3DCanvas
              pts={snapshotIncident.skeleton_snapshot ?? []}
              strain={new Array(17).fill(snapshotIncident.severity === "CRITICAL" ? 0.85 : 0.45)}
              boneEdges={BONE_EDGES_17}
              fallAlert={snapshotIncident.event_type === "FALL_DETECTED"}
              fpsLabel="Anonymous 3D Replay"
              title="Zero-Video Posture Snapshot"
              heightClass="h-[290px]"
            />

            <div className="space-y-2">
              <label htmlFor="incident-notes" className="block text-xs font-medium text-[var(--ink)]">
                Shift Handoff &amp; Response Notes
              </label>
              <div className="flex gap-2">
                <input
                  id="incident-notes"
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Add floor check details or caregiver note..."
                  className="flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-ground)] px-3 py-2 text-xs text-[var(--ink)]"
                />
                <button
                  type="button"
                  onClick={() => void handleSaveNotes()}
                  disabled={savingNotes}
                  className="rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)] disabled:opacity-50"
                >
                  {savingNotes ? "Saving..." : "Save Note"}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border)] pt-3">
              {snapshotIncident.status === "OPEN" && (
                <button
                  type="button"
                  onClick={() => void handleStatusChange(snapshotIncident, "ACKNOWLEDGED")}
                  className="min-h-10 rounded-xl border border-[var(--caution)] bg-[var(--caution-soft)] px-4 py-2 text-xs font-semibold text-[var(--caution)]"
                >
                  Acknowledge
                </button>
              )}
              {snapshotIncident.status !== "RESOLVED" && (
                <button
                  type="button"
                  onClick={() => void handleStatusChange(snapshotIncident, "RESOLVED")}
                  className="min-h-10 rounded-xl border border-[var(--safe)] bg-[var(--safe-soft)] px-4 py-2 text-xs font-semibold text-[var(--safe)]"
                >
                  Mark Resolved
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
