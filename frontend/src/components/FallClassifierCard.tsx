import { AlertTriangle, CheckCircle2, ShieldCheck } from "lucide-react";
import { humanActivityState, humanSensitivityLabel } from "../lib/labels";

interface Props {
  predictedClass: string;
  fallProb: number;
  postFallAlert: boolean;
  inferenceMs?: number | null;
  threshold?: number;
}

export function FallClassifierCard({
  predictedClass,
  fallProb,
  postFallAlert,
  threshold = 0.55,
}: Props) {
  const pct = Math.round(fallProb * 100);
  const thrPct = Math.round(threshold * 100);
  const sensitivityName = humanSensitivityLabel(threshold);
  const statusLabel = humanActivityState(predictedClass, postFallAlert);

  return (
    <div
      className={`rounded-[14px] border p-5 space-y-3.5 transition-colors ${
        postFallAlert
          ? "border-[var(--alert)] bg-[var(--alert-soft)]"
          : "border-[var(--border)] bg-[var(--bg-surface)]"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-sm font-semibold text-[var(--ink)]">
          Fall &amp; Activity Monitor
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--safe-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--safe)]">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          On-device AI active
        </span>
      </div>

      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {postFallAlert ? (
            <AlertTriangle className="h-5 w-5 text-[var(--alert-text)]" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-5 w-5 text-[var(--safe)]" aria-hidden="true" />
          )}
          <span
            className={`font-display text-lg font-bold ${
              postFallAlert ? "text-[var(--alert-text)]" : "text-[var(--ink)]"
            }`}
          >
            {statusLabel}
          </span>
        </div>
        <span className="font-mono text-lg font-semibold tabular-nums text-[var(--ink)]">
          {pct}%
        </span>
      </div>

      <div className="relative h-2.5 w-full overflow-hidden rounded-full border border-[var(--border)] bg-[var(--bg-inset)]">
        <div
          className="h-full transition-all duration-150"
          style={{
            width: `${pct}%`,
            backgroundColor:
              pct >= thrPct
                ? "var(--alert)"
                : pct >= Math.max(25, thrPct - 25)
                  ? "var(--caution)"
                  : "var(--safe)",
          }}
        />
        <div
          title={`Alert Sensitivity: ${sensitivityName} (${thrPct}%)`}
          className="absolute top-0 bottom-0 w-0.5 bg-[var(--ink)]"
          style={{ left: `${thrPct}%` }}
        />
      </div>

      <div className="flex items-center justify-between text-xs text-[var(--ink-muted)] tabular-nums">
        <span>Safe range</span>
        <span>
          Sensitivity: {sensitivityName} ({thrPct}%)
        </span>
        <span>Fall risk</span>
      </div>
    </div>
  );
}
