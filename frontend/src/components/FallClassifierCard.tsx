import { AlertTriangle, CheckCircle2, Cpu } from "lucide-react";

interface Props {
  predictedClass: string;
  fallProb: number;
  postFallAlert: boolean;
  inferenceMs: number | null;
  threshold?: number;
}

export function FallClassifierCard({
  predictedClass,
  fallProb,
  postFallAlert,
  inferenceMs,
  threshold = 0.55,
}: Props) {
  const pct = Math.round(fallProb * 100);
  const thrPct = Math.round(threshold * 100);

  return (
    <div
      className={`rounded-xl border p-4 space-y-3 transition-colors ${
        postFallAlert ? "border-rose-500/70 bg-rose-950/30" : "border-slate-800 bg-slate-900/70"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
          ST-GCN Activity &amp; Fall Gate
        </span>
        {inferenceMs !== null && (
          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-cyan-300 tabular-nums">
            <Cpu className="h-3.5 w-3.5" aria-hidden="true" /> {inferenceMs.toFixed(2)} ms ONNX
          </span>
        )}
      </div>

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {postFallAlert ? (
            <AlertTriangle className="h-5 w-5 text-rose-400" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-5 w-5 text-emerald-400" aria-hidden="true" />
          )}
          <span
            className={`font-mono text-base font-bold ${
              postFallAlert ? "text-rose-300" : "text-emerald-300"
            }`}
          >
            {predictedClass}
          </span>
        </div>
        <span className="font-mono text-lg font-bold tabular-nums text-white">{pct}%</span>
      </div>

      <div className="relative h-2.5 w-full overflow-hidden rounded-full border border-slate-800 bg-slate-950">
        <div
          className={`h-full transition-all duration-150 ${
            pct >= thrPct ? "bg-rose-500" : pct >= Math.max(25, thrPct - 25) ? "bg-amber-400" : "bg-emerald-500"
          }`}
          style={{ width: `${pct}%` }}
        />
        <div
          title={`Fall Gate Threshold: ${thrPct}%`}
          className="absolute top-0 bottom-0 w-0.5 bg-amber-300/90"
          style={{ left: `${thrPct}%` }}
        />
      </div>

      <div className="flex items-center justify-between font-mono text-[10px] text-slate-400 tabular-nums">
        <span>0% ADL Safe</span>
        <span>Gate Threshold: {thrPct}%</span>
        <span>100% Fall</span>
      </div>
    </div>
  );
}
