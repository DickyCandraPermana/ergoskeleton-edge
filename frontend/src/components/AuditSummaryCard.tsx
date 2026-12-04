import { CheckCircle2, XCircle } from "lucide-react";
import type { AuditReport } from "../types/ergoskeleton";

interface Props {
  audit: AuditReport;
}

const CHECK_LABELS: Record<string, string> = {
  stgcn_roc_auc_ge_0_85: "ST-GCN ROC-AUC >= 0.85 (Holdout Video Split)",
  stgcn_beats_kinematic_baseline: "ST-GCN leads Kinematic Baseline by > +0.05 AUC",
  gated_fpr_adl_under_8pct: "Post-Fall Gate FPR (ADL) <= 8%",
  onnx_cpu_p95_under_10ms: "ONNX CPU Latency p95 <= 10 ms",
  onnx_size_under_2mb: "ONNX Model Footprint <= 2 MB",
};

export function AuditSummaryCard({ audit }: Props) {
  const { urfd_benchmark: bm, vps_suitability: vps } = audit;

  return (
    <div className="surface-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-base font-semibold text-[var(--ink)]">
            Automated Suitability Audit
          </h3>
          <p className="text-xs text-[var(--ink-muted)]">
            URFD Holdout ({bm.n_test_windows} windows · {bm.unseen_holdout_clips_accuracy} unseen
            clips)
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 font-mono text-xs font-semibold ${
            audit.verdict === "PASS"
              ? "bg-[var(--safe-soft)] text-[var(--safe)]"
              : "bg-[var(--caution-soft)] text-[var(--caution)]"
          }`}
        >
          {audit.verdict} ({audit.passed_checks})
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5 font-mono text-xs tabular-nums sm:grid-cols-4">
        <div className="inset-panel p-3">
          <div className="text-[11px] text-[var(--ink-muted)]">ST-GCN (ONNX)</div>
          <div className="mt-1 font-semibold text-[var(--safe)]">
            AUC {bm.stgcn_roc_auc.toFixed(3)} · F1 {bm.stgcn_gated_f1.toFixed(3)}
          </div>
        </div>
        <div className="inset-panel p-3">
          <div className="text-[11px] text-[var(--ink-muted)]">Kinematic Baseline</div>
          <div className="mt-1 font-semibold text-[var(--ink)]">
            AUC {bm.kinematic_baseline_roc_auc.toFixed(3)} · F1{" "}
            {bm.kinematic_baseline_f1.toFixed(3)}
          </div>
        </div>
        <div className="inset-panel p-3">
          <div className="text-[11px] text-[var(--ink-muted)]">Gated FPR (ADL)</div>
          <div className="mt-1 font-semibold text-[var(--primary-text)]">
            {(bm.stgcn_gated_fpr_adl * 100).toFixed(1)}%
          </div>
        </div>
        <div className="inset-panel p-3">
          <div className="text-[11px] text-[var(--ink-muted)]">ONNX CPU / Size</div>
          <div className="mt-1 font-semibold text-[var(--ink)]">
            {vps.cpu_median_ms} ms / {vps.onnx_size_kb} KB
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {Object.entries(audit.checks).map(([key, ok]) => (
          <div key={key} className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--ink)]">{CHECK_LABELS[key] ?? key}</span>
            {ok ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--safe)]" aria-hidden="true" />
            ) : (
              <XCircle className="h-4 w-4 shrink-0 text-[var(--alert-text)]" aria-hidden="true" />
            )}
          </div>
        ))}
      </div>

      <p className="border-t border-[var(--border)] pt-3 text-xs leading-relaxed text-[var(--ink-muted)]">
        {vps.verdict_note}
      </p>
    </div>
  );
}
