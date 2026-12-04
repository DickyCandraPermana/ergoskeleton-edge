import { useCallback, useEffect, useState } from "react";
import { FileText, Printer, RefreshCw, X } from "lucide-react";
import { AuditSummaryCard } from "../components/AuditSummaryCard";
import {
  createSessionReport,
  fetchAnalyticsOverview,
  fetchAudit,
  fetchSessions,
} from "../lib/api";
import { humanPostureMode } from "../lib/labels";
import type {
  AnalyticsOverview,
  AuditReport,
  SessionReportResponse,
  SessionSummaryItem,
} from "../types/ergoskeleton";

type AnalyticsTab = "reports" | "audit";

export function AnalyticsPage() {
  const [activeTab, setActiveTab] = useState<AnalyticsTab>("reports");
  const [overview, setOverview] = useState<AnalyticsOverview | null>(null);
  const [sessions, setSessions] = useState<SessionSummaryItem[]>([]);
  const [audit, setAudit] = useState<AuditReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [workMode, setWorkMode] = useState<"RULA_DESK" | "REBA_FULLBODY">("REBA_FULLBODY");
  const [durationSec, setDurationSec] = useState(180);
  const [meanNeck, setMeanNeck] = useState(14.5);
  const [meanTrunk, setMeanTrunk] = useState(18.0);
  const [meanRula, setMeanRula] = useState(3.2);
  const [highRiskPct, setHighRiskPct] = useState(15);
  const [fallCount, setFallCount] = useState(0);
  const [submittingReport, setSubmittingReport] = useState(false);
  const [generatedReport, setGeneratedReport] = useState<SessionReportResponse | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [ov, ses, au] = await Promise.all([
        fetchAnalyticsOverview(),
        fetchSessions(),
        fetchAudit(),
      ]);
      setOverview(ov);
      setSessions(ses);
      setAudit(au);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!reportModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setReportModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [reportModalOpen]);

  const handleGenerateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingReport(true);
    setErrorMsg(null);
    try {
      const res = await createSessionReport({
        workstation_mode: workMode,
        duration_sec: durationSec,
        mean_neck_deg: meanNeck,
        mean_trunk_deg: meanTrunk,
        mean_rula: meanRula,
        high_risk_pct: highRiskPct,
        fall_count: fallCount,
      });
      setGeneratedReport(res);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmittingReport(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold text-[var(--ink)]">
            Reports &amp; Insights
          </h1>
          <p className="text-sm text-[var(--ink-muted)]">
            Safety activity summaries, printable posture assessments, and technical model verification.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--bg-inset)]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--bg-inset)]"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Print / Save PDF
          </button>

          <button
            type="button"
            onClick={() => {
              setGeneratedReport(null);
              setReportModalOpen(true);
            }}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)]"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            Create Safety Report
          </button>
        </div>
      </div>

      {/* Two Clean Tabs */}
      <div
        role="tablist"
        aria-label="Analytics report sections"
        className="no-print inline-flex flex-wrap gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg-inset)] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "reports"}
          onClick={() => setActiveTab("reports")}
          className={`min-h-10 rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
            activeTab === "reports"
              ? "bg-[var(--bg-surface)] text-[var(--primary-text)] shadow-sm"
              : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
          }`}
        >
          Safety &amp; Posture Reports
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "audit"}
          onClick={() => setActiveTab("audit")}
          className={`min-h-10 rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
            activeTab === "audit"
              ? "bg-[var(--bg-surface)] text-[var(--primary-text)] shadow-sm"
              : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
          }`}
        >
          Technical &amp; Model Audit
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="no-print rounded-[14px] border border-[var(--alert)] bg-[var(--alert-soft)] px-4 py-3 text-xs font-medium text-[var(--alert-text)]"
        >
          {errorMsg}
        </div>
      )}

      {activeTab === "reports" ? (
        <div className="space-y-6">
          <section
            aria-label="Facility overview metrics"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div className="surface-card print-surface p-5">
              <div className="text-xs font-medium text-[var(--ink-muted)]">Rooms Monitoring</div>
              <div className="mt-1 font-display text-2xl font-bold text-[var(--safe)] tabular-nums">
                {overview ? `${overview.cameras_online} of ${overview.cameras_total}` : "..."}
              </div>
              <div className="mt-1 text-xs text-[var(--ink-muted)]">0 bytes of raw video saved</div>
            </div>

            <div className="surface-card print-surface p-5">
              <div className="text-xs font-medium text-[var(--ink-muted)]">Alerts Needing Review</div>
              <div className="mt-1 font-display text-2xl font-bold text-[var(--alert-text)] tabular-nums">
                {overview ? overview.incidents_open : "..."}
              </div>
              <div className="mt-1 text-xs text-[var(--ink-muted)] tabular-nums">
                {overview
                  ? `${overview.incidents_total} logged · ${overview.incidents_resolved} resolved`
                  : "Loading alert summary"}
              </div>
            </div>

            <div className="surface-card print-surface p-5">
              <div className="text-xs font-medium text-[var(--ink-muted)]">
                Saved Posture Checks
              </div>
              <div className="mt-1 font-display text-2xl font-bold text-[var(--caution)] tabular-nums">
                {overview ? `${overview.sessions_count} · ${overview.mean_rula.toFixed(1)}` : "..."}
              </div>
              <div className="mt-1 text-xs text-[var(--ink-muted)]">
                Average posture score (1 safe to 7 high risk)
              </div>
            </div>

            <div className="surface-card print-surface p-5">
              <div className="text-xs font-medium text-[var(--ink-muted)]">
                Video Kept Off Network
              </div>
              <div className="mt-1 font-display text-2xl font-bold text-[var(--primary-text)] tabular-nums">
                {overview ? `${overview.estimated_video_bandwidth_saved_mb.toFixed(1)} MB` : "..."}
              </div>
              <div className="mt-1 text-xs text-[var(--ink-muted)] tabular-nums">
                {overview
                  ? `Average check speed: ${overview.avg_onnx_latency_ms.toFixed(1)} ms`
                  : "Loading telemetry"}
              </div>
            </div>
          </section>

          <section className="surface-card print-surface space-y-4 p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[var(--ink)]">
                Saved Safety &amp; Posture Sessions
              </h2>
              <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                {sessions.length} records
              </span>
            </div>

            {loading ? (
              <div className="inset-panel h-44 animate-pulse" />
            ) : sessions.length === 0 ? (
              <div className="inset-panel space-y-2 p-8 text-center">
                <div className="font-display text-sm font-semibold text-[var(--ink)]">
                  No posture reports saved yet
                </div>
                <p className="text-xs text-[var(--ink-muted)]">
                  Click Create Safety Report to evaluate a shift or workstation posture check.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--border)] text-[11px] font-semibold text-[var(--ink-muted)]">
                    <tr>
                      <th className="py-2.5 pr-4">Report ID</th>
                      <th className="py-2.5 pr-4">Assessment Mode</th>
                      <th className="py-2.5 pr-4">Posture Score</th>
                      <th className="py-2.5 pr-4">Neck / Back Tilt</th>
                      <th className="py-2.5 pr-4">Falls</th>
                      <th className="py-2.5">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)] tabular-nums">
                    {sessions.map((s) => (
                      <tr key={s.session_id}>
                        <td className="py-3 pr-4 font-mono font-medium text-[var(--primary-text)]">
                          {s.session_id}
                        </td>
                        <td className="py-3 pr-4 text-[var(--ink)]">
                          {humanPostureMode(
                            s.workstation_mode === "RULA_DESK" ? "RULA_DESK" : "REBA_FULLBODY",
                            s.workstation_mode === "RULA_DESK"
                          )}
                        </td>
                        <td className="py-3 pr-4 font-mono font-semibold text-[var(--caution)]">
                          {s.mean_rula.toFixed(1)} / 7
                        </td>
                        <td className="py-3 pr-4 font-mono text-[var(--ink)]">
                          {s.mean_neck_deg.toFixed(1)}° / {s.mean_trunk_deg.toFixed(1)}°
                        </td>
                        <td className="py-3 pr-4 font-mono font-semibold text-[var(--alert-text)]">
                          {s.fall_count}
                        </td>
                        <td className="py-3 text-[var(--ink-muted)]">
                          {new Date(s.created_at).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="space-y-4">
          {audit ? (
            <AuditSummaryCard audit={audit} />
          ) : (
            <div className="surface-card h-64 animate-pulse" />
          )}
        </div>
      )}

      {/* Create Safety Report Modal */}
      {reportModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="k3-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <div
            className="w-full max-w-lg space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-6 text-[var(--ink)]"
            style={{ boxShadow: "var(--shadow-modal)" }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="k3-modal-title" className="font-display text-lg font-bold text-[var(--ink)]">
                  Create Safety &amp; Posture Report
                </h2>
                <p className="text-xs text-[var(--ink-muted)]">
                  Summarizes posture angles and generates actionable safety recommendations.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                aria-label="Close report modal"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {generatedReport ? (
              <div className="space-y-4">
                <div className="inset-panel p-3.5 text-xs">
                  <div className="font-mono text-[var(--primary-text)]">
                    {generatedReport.session_id}
                  </div>
                  <div className="mt-1 text-[var(--ink)]">
                    Mode:{" "}
                    {humanPostureMode(
                      generatedReport.workstation_mode === "RULA_DESK"
                        ? "RULA_DESK"
                        : "REBA_FULLBODY",
                      generatedReport.workstation_mode === "RULA_DESK"
                    )}{" "}
                    · Grade:{" "}
                    <strong className="text-[var(--caution)]">
                      {generatedReport.overall_grade}
                    </strong>
                  </div>
                </div>
                <ul className="space-y-2 text-xs text-[var(--ink)]">
                  {generatedReport.recommendations.map((rec, idx) => (
                    <li key={idx} className="inset-panel p-3">
                      {rec}
                    </li>
                  ))}
                </ul>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--bg-inset)]"
                  >
                    <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                    Print Report
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportModalOpen(false)}
                    className="min-h-10 rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-[var(--primary-ink)]"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleGenerateReport(e)} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="k3-mode" className="block font-medium text-[var(--ink)]">
                      Assessment Mode
                    </label>
                    <select
                      id="k3-mode"
                      value={workMode}
                      onChange={(e) => setWorkMode(e.target.value as "RULA_DESK" | "REBA_FULLBODY")}
                      className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-ground)] px-2.5 py-2 text-[var(--ink)]"
                    >
                      <option value="REBA_FULLBODY">Standing &amp; Lifting Mode</option>
                      <option value="RULA_DESK">Seated Desk Mode</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="k3-duration" className="block font-medium text-[var(--ink)]">
                      Duration (sec)
                    </label>
                    <input
                      id="k3-duration"
                      type="number"
                      min={1}
                      value={durationSec}
                      onChange={(e) => setDurationSec(Number(e.target.value))}
                      className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-ground)] px-3 py-2 text-[var(--ink)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="k3-neck" className="block font-medium text-[var(--ink)]">
                      Average Neck Tilt (deg)
                    </label>
                    <input
                      id="k3-neck"
                      type="number"
                      step="0.5"
                      value={meanNeck}
                      onChange={(e) => setMeanNeck(Number(e.target.value))}
                      className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-ground)] px-3 py-2 text-[var(--ink)]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="k3-trunk" className="block font-medium text-[var(--ink)]">
                      Average Back Bend (deg)
                    </label>
                    <input
                      id="k3-trunk"
                      type="number"
                      step="0.5"
                      value={meanTrunk}
                      onChange={(e) => setMeanTrunk(Number(e.target.value))}
                      className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-ground)] px-3 py-2 text-[var(--ink)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="k3-rula" className="block font-medium text-[var(--ink)]">
                      Average Posture (1-7)
                    </label>
                    <input
                      id="k3-rula"
                      type="number"
                      step="0.1"
                      min={1}
                      max={7}
                      value={meanRula}
                      onChange={(e) => setMeanRula(Number(e.target.value))}
                      className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-ground)] px-3 py-2 text-[var(--ink)]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="k3-risk" className="block font-medium text-[var(--ink)]">
                      High Strain %
                    </label>
                    <input
                      id="k3-risk"
                      type="number"
                      min={0}
                      max={100}
                      value={highRiskPct}
                      onChange={(e) => setHighRiskPct(Number(e.target.value))}
                      className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-ground)] px-3 py-2 text-[var(--ink)]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="k3-falls" className="block font-medium text-[var(--ink)]">
                      Fall Count
                    </label>
                    <input
                      id="k3-falls"
                      type="number"
                      min={0}
                      value={fallCount}
                      onChange={(e) => setFallCount(Number(e.target.value))}
                      className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-ground)] px-3 py-2 text-[var(--ink)]"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setReportModalOpen(false)}
                    className="min-h-10 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--bg-inset)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingReport}
                    className="min-h-10 rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)] disabled:opacity-50"
                  >
                    {submittingReport ? "Creating..." : "Create Report"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
