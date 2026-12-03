import { CheckCircle2, XCircle } from "lucide-react";
import type { AuditReport } from "../types/ergoskeleton";

interface Props {
  audit: AuditReport;
}

const CHECK_LABELS: Record<string, string> = {
  stgcn_roc_auc_ge_0_85: "ST-GCN ROC-AUC >= 0.85 (Holdout Video Split)",
  stgcn_beats_kinematic_baseline: "ST-GCN unggul > +0.05 AUC atas Kinematik",
  gated_fpr_adl_under_8pct: "Post-Fall Gate FPR (ADL) <= 8%",
  onnx_cpu_p95_under_10ms: "ONNX CPU Latency p95 <= 10 ms",
  onnx_size_under_2mb: "Ukuran Model ONNX <= 2 MB",
};

export function AuditSummaryCard({ audit }: Props) {
  const { urfd_benchmark: bm, vps_suitability: vps } = audit;

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Automated Suitability Audit
          </h3>
          <p className="text-[11px] text-slate-400">
            URFD Holdout ({bm.n_test_windows} windows · {bm.unseen_holdout_clips_accuracy} unseen clips)
          </p>
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold ring-1 ${
            audit.verdict === "PASS"
              ? "bg-emerald-500/15 text-emerald-300 ring-emerald-500/40"
              : "bg-amber-500/15 text-amber-200 ring-amber-500/40"
          }`}
        >
          {audit.verdict} ({audit.passed_checks})
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums">
        <div className="rounded-lg bg-slate-950/80 p-2.5 border border-slate-800/70">
          <div className="text-[10px] text-slate-400">ST-GCN (ONNX)</div>
          <div className="mt-0.5 text-emerald-400 font-semibold">
            AUC {bm.stgcn_roc_auc.toFixed(3)} · F1 {bm.stgcn_gated_f1.toFixed(3)}
          </div>
        </div>
        <div className="rounded-lg bg-slate-950/80 p-2.5 border border-slate-800/70">
          <div className="text-[10px] text-slate-400">Kinematic Baseline</div>
          <div className="mt-0.5 text-slate-300 font-semibold">
            AUC {bm.kinematic_baseline_roc_auc.toFixed(3)} · F1 {bm.kinematic_baseline_f1.toFixed(3)}
          </div>
        </div>
        <div className="rounded-lg bg-slate-950/80 p-2.5 border border-slate-800/70">
          <div className="text-[10px] text-slate-400">Gated FPR (ADL)</div>
          <div className="mt-0.5 text-cyan-300 font-semibold">
            {(bm.stgcn_gated_fpr_adl * 100).toFixed(1)}%
          </div>
        </div>
        <div className="rounded-lg bg-slate-950/80 p-2.5 border border-slate-800/70">
          <div className="text-[10px] text-slate-400">ONNX CPU / Size</div>
          <div className="mt-0.5 text-slate-200 font-semibold">
            {vps.cpu_median_ms} ms / {vps.onnx_size_kb} KB
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        {Object.entries(audit.checks).map(([key, ok]) => (
          <div key={key} className="flex items-center justify-between text-[11px]">
            <span className="text-slate-300">{CHECK_LABELS[key] ?? key}</span>
            {ok ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            ) : (
              <XCircle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
            )}
          </div>
        ))}
      </div>

      <p className="text-[11px] leading-relaxed text-slate-400 border-t border-slate-800 pt-2">
        {vps.verdict_note}
      </p>
    </div>
  );
}
