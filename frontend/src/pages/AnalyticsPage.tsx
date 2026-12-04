import { useCallback, useEffect, useState } from "react";
import { FileText, Printer, RefreshCw, X } from "lucide-react";
import { AuditSummaryCard } from "../components/AuditSummaryCard";
import {
  createSessionReport,
  fetchAnalyticsOverview,
  fetchAudit,
  fetchSessions,
} from "../lib/api";
import type {
  AnalyticsOverview,
  AuditReport,
  SessionReportResponse,
  SessionSummaryItem,
} from "../types/ergoskeleton";

export function AnalyticsPage() {
  const [overview, setOverview] = useState<AnalyticsOverview | null>(null);
  const [sessions, setSessions] = useState<SessionSummaryItem[]>([]);
  const [audit, setAudit] = useState<AuditReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Generate K3 / Safety Report modal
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
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Analytics &amp; K3 Reports</h1>
          <p className="text-xs text-slate-400">
            Facility safety metrics, bandwidth savings, saved K3 ergonomic sessions, and audited
            ST-GCN benchmarks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Print / PDF View
          </button>

          <button
            type="button"
            onClick={() => {
              setGeneratedReport(null);
              setReportModalOpen(true);
            }}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            Generate K3 Report
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="no-print rounded-xl border border-rose-700 bg-rose-950/60 px-4 py-3 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Live KPI Cards */}
      <section aria-label="Facility overview metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="print-surface rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="font-mono text-[11px] text-slate-400">CAMERA NODES ONLINE</div>
          <div className="mt-1 font-display text-2xl font-bold text-emerald-400 tabular-nums">
            {overview ? `${overview.cameras_online} / ${overview.cameras_total}` : "..."}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Privacy mode: {overview?.privacy_mode ?? "ZERO_IMAGE_PERSISTENCE"}
          </div>
        </div>

        <div className="print-surface rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="font-mono text-[11px] text-slate-400">OPEN INCIDENTS</div>
          <div className="mt-1 font-display text-2xl font-bold text-rose-400 tabular-nums">
            {overview ? overview.incidents_open : "..."}
          </div>
          <div className="mt-1 text-xs text-slate-400 tabular-nums">
            {overview
              ? `${overview.incidents_total} total · ${overview.incidents_resolved} resolved`
              : "Loading incident counts"}
          </div>
        </div>

        <div className="print-surface rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="font-mono text-[11px] text-slate-400">K3 SESSIONS / MEAN RULA</div>
          <div className="mt-1 font-display text-2xl font-bold text-amber-300 tabular-nums">
            {overview ? `${overview.sessions_count} · ${overview.mean_rula.toFixed(1)}` : "..."}
          </div>
          <div className="mt-1 text-xs text-slate-400">Scale 1 (Low) to 7 (Critical)</div>
        </div>

        <div className="print-surface rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="font-mono text-[11px] text-slate-400">VIDEO BANDWIDTH SAVED</div>
          <div className="mt-1 font-display text-2xl font-bold text-cyan-400 tabular-nums">
            {overview ? `${overview.estimated_video_bandwidth_saved_mb.toFixed(1)} MB` : "..."}
          </div>
          <div className="mt-1 text-xs text-slate-400 tabular-nums">
            {overview
              ? `Avg ONNX latency: ${overview.avg_onnx_latency_ms.toFixed(2)} ms`
              : "Loading telemetry"}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Saved K3 Sessions Table */}
        <section className="print-surface rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Saved K3 &amp; Ergonomic Sessions
            </h2>
            <span className="font-mono text-[11px] text-slate-400">{sessions.length} records</span>
          </div>

          {loading ? (
            <div className="h-44 animate-pulse rounded-lg bg-slate-950/60" />
          ) : sessions.length === 0 ? (
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-8 text-center space-y-2">
              <div className="text-sm font-medium text-white">No saved K3 sessions yet</div>
              <p className="text-xs text-slate-400">
                Click Generate K3 Report to record a workstation ergonomics assessment.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 font-mono text-[10px] uppercase text-slate-400">
                  <tr>
                    <th className="py-2 pr-3">Session ID</th>
                    <th className="py-2 pr-3">Mode</th>
                    <th className="py-2 pr-3">Mean RULA</th>
                    <th className="py-2 pr-3">Neck / Trunk</th>
                    <th className="py-2 pr-3">Falls</th>
                    <th className="py-2">Recorded</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono text-[11px] tabular-nums">
                  {sessions.map((s) => (
                    <tr key={s.session_id}>
                      <td className="py-2.5 pr-3 font-semibold text-cyan-300">{s.session_id}</td>
                      <td className="py-2.5 pr-3 text-slate-200">{s.workstation_mode}</td>
                      <td className="py-2.5 pr-3 text-amber-300">{s.mean_rula.toFixed(1)}</td>
                      <td className="py-2.5 pr-3 text-slate-300">
                        {s.mean_neck_deg.toFixed(1)}° / {s.mean_trunk_deg.toFixed(1)}°
                      </td>
                      <td className="py-2.5 pr-3 text-rose-300">{s.fall_count}</td>
                      <td className="py-2.5 text-slate-400">
                        {new Date(s.created_at).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Preserved Audit Summary Card */}
        <div className="lg:col-span-5">
          {audit ? (
            <AuditSummaryCard audit={audit} />
          ) : (
            <div className="h-64 animate-pulse rounded-xl border border-slate-800 bg-slate-900/50" />
          )}
        </div>
      </div>

      {/* Generate K3 Report Modal */}
      {reportModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="k3-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-lg space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <h2 id="k3-modal-title" className="font-display text-base font-bold text-white">
                  Generate K3 / Ergonomic Safety Report
                </h2>
                <p className="text-xs text-slate-400">
                  Evaluates session posture metrics and persists an official K3 audit record.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                aria-label="Close K3 report modal"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {generatedReport ? (
              <div className="space-y-4">
                <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs">
                  <div className="font-mono text-cyan-300">{generatedReport.session_id}</div>
                  <div className="mt-1 text-slate-300">
                    Mode: {generatedReport.workstation_mode} · Grade:{" "}
                    <strong className="text-amber-300">{generatedReport.overall_grade}</strong>
                  </div>
                </div>
                <ul className="space-y-2 text-xs text-slate-200">
                  {generatedReport.recommendations.map((rec, idx) => (
                    <li
                      key={idx}
                      className="rounded-lg border border-slate-800 bg-slate-950/80 p-3"
                    >
                      {rec}
                    </li>
                  ))}
                </ul>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                    Print Report
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportModalOpen(false)}
                    className="min-h-9 rounded-lg bg-cyan-500 px-4 py-1.5 text-xs font-semibold text-slate-950"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleGenerateReport(e)} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="k3-mode" className="block font-medium text-slate-300">
                      Workstation Mode
                    </label>
                    <select
                      id="k3-mode"
                      value={workMode}
                      onChange={(e) => setWorkMode(e.target.value as "RULA_DESK" | "REBA_FULLBODY")}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-100"
                    >
                      <option value="REBA_FULLBODY">REBA_FULLBODY</option>
                      <option value="RULA_DESK">RULA_DESK</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="k3-duration" className="block font-medium text-slate-300">
                      Duration (sec)
                    </label>
                    <input
                      id="k3-duration"
                      type="number"
                      min={1}
                      value={durationSec}
                      onChange={(e) => setDurationSec(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="k3-neck" className="block font-medium text-slate-300">
                      Mean Neck Flexion (deg)
                    </label>
                    <input
                      id="k3-neck"
                      type="number"
                      step="0.5"
                      value={meanNeck}
                      onChange={(e) => setMeanNeck(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="k3-trunk" className="block font-medium text-slate-300">
                      Mean Trunk Flexion (deg)
                    </label>
                    <input
                      id="k3-trunk"
                      type="number"
                      step="0.5"
                      value={meanTrunk}
                      onChange={(e) => setMeanTrunk(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="k3-rula" className="block font-medium text-slate-300">
                      Mean RULA
                    </label>
                    <input
                      id="k3-rula"
                      type="number"
                      step="0.1"
                      min={1}
                      max={7}
                      value={meanRula}
                      onChange={(e) => setMeanRula(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="k3-risk" className="block font-medium text-slate-300">
                      High Risk %
                    </label>
                    <input
                      id="k3-risk"
                      type="number"
                      min={0}
                      max={100}
                      value={highRiskPct}
                      onChange={(e) => setHighRiskPct(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="k3-falls" className="block font-medium text-slate-300">
                      Fall Count
                    </label>
                    <input
                      id="k3-falls"
                      type="number"
                      min={0}
                      value={fallCount}
                      onChange={(e) => setFallCount(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setReportModalOpen(false)}
                    className="min-h-10 rounded-lg border border-slate-700 bg-slate-950 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingReport}
                    className="min-h-10 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
                  >
                    {submittingReport ? "Generating..." : "Create Report"}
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
