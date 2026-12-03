import { AlertTriangle, CheckCircle2, Cpu } from "lucide-react";

interface Props {
  predictedClass: string;
  fallProb: number;
  postFallAlert: boolean;
  inferenceMs: number | null;
}

export function FallClassifierCard({ predictedClass, fallProb, postFallAlert, inferenceMs }: Props) {
  const pct = Math.round(fallProb * 100);

  return (
    <div
      className={`rounded-xl border p-4 space-y-3 ${
        postFallAlert ? "border-rose-500/60 bg-rose-950/25" : "border-slate-800 bg-slate-900/70"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
          ST-GCN Activity &amp; Fall Classifier
        </span>
        {inferenceMs !== null && (
          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-cyan-300">
            <Cpu className="h-3 w-3" /> {inferenceMs.toFixed(2)} ms ONNX
          </span>
        )}
      </div>

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {postFallAlert ? (
            <AlertTriangle className="h-5 w-5 text-rose-400" />
          ) : (
            <CheckCircle2 className="h-5 w-5 text-emerald-400" />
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

      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-950 border border-slate-800">
        <div
          className={`h-full transition-all duration-150 ${
            pct >= 55 ? "bg-rose-500" : pct >= 30 ? "bg-amber-400" : "bg-emerald-500"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
