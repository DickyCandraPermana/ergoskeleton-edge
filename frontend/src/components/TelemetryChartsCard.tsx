import type { KinematicsSummary } from "../types/ergoskeleton";

interface Props {
  kinematics: KinematicsSummary;
  neckHistory: number[];
  trunkHistory: number[];
  fallHistory: number[];
  fallThreshold?: number;
}

function Sparkline({
  values,
  maxVal,
  color,
  threshold,
}: {
  values: number[];
  maxVal: number;
  color: string;
  threshold?: number;
}) {
  const w = 240;
  const h = 58;
  const pts = values
    .map((v, i) => {
      const x = (i / Math.max(1, values.length - 1)) * w;
      const y = h - (Math.min(maxVal, Math.max(0, v)) / maxVal) * (h - 8) - 4;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const thrY =
    threshold !== undefined ? h - (Math.min(maxVal, threshold) / maxVal) * (h - 8) - 4 : null;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      aria-hidden="true"
      className="h-14 w-full rounded border border-slate-800/70 bg-slate-950"
    >
      {thrY !== null && (
        <line x1={0} y1={thrY} x2={w} y2={thrY} stroke="#f59e0b" strokeDasharray="3 3" strokeWidth={1} />
      )}
      {values.length > 1 && <path d={pts} fill="none" stroke={color} strokeWidth={2} />}
    </svg>
  );
}

export function TelemetryChartsCard({
  kinematics,
  neckHistory,
  trunkHistory,
  fallHistory,
  fallThreshold = 0.55,
}: Props) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
          Biomechanical Telemetry (One-Euro Smoothed)
        </span>
        <span
          className={`rounded-md px-2.5 py-0.5 font-mono text-[10px] font-semibold ring-1 ${
            kinematics.occlusion_fallback_triggered
              ? "bg-amber-500/15 text-amber-200 ring-amber-500/40"
              : "bg-cyan-500/15 text-cyan-200 ring-cyan-500/40"
          }`}
        >
          {kinematics.active_mode}
          {kinematics.occlusion_fallback_triggered ? " (Lower-Body Occluded)" : ""}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Neck Flexion</span>
            <span className="font-mono font-semibold text-cyan-300 tabular-nums">
              {kinematics.neck_flexion_deg.toFixed(1)}°
            </span>
          </div>
          <Sparkline values={neckHistory} maxVal={60} color="#22d3ee" threshold={20} />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Trunk Flexion</span>
            <span className="font-mono font-semibold text-emerald-300 tabular-nums">
              {kinematics.trunk_flexion_deg.toFixed(1)}°
            </span>
          </div>
          <Sparkline values={trunkHistory} maxVal={90} color="#34d399" threshold={36} />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-400">ST-GCN Fall Prob</span>
            <span className="font-mono font-semibold text-rose-300 tabular-nums">
              {((fallHistory[fallHistory.length - 1] ?? 0) * 100).toFixed(0)}%
            </span>
          </div>
          <Sparkline
            values={fallHistory.map((v) => v * 100)}
            maxVal={100}
            color="#fb7185"
            threshold={Math.round(fallThreshold * 100)}
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center font-mono text-[11px] tabular-nums">
        <div className="rounded-lg border border-slate-800/70 bg-slate-950/80 p-2">
          <div className="text-[10px] text-slate-400">RULA Score (1-7)</div>
          <div className="mt-0.5 text-sm font-bold text-white">{kinematics.rula_score}</div>
        </div>
        <div className="rounded-lg border border-slate-800/70 bg-slate-950/80 p-2">
          <div className="text-[10px] text-slate-400">REBA Score (1-15)</div>
          <div className="mt-0.5 text-sm font-bold text-white">
            {kinematics.reba_score !== null ? kinematics.reba_score : "N/A (Desk)"}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800/70 bg-slate-950/80 p-2">
          <div className="text-[10px] text-slate-400">Action Level</div>
          <div className="mt-0.5 truncate text-[11px] font-semibold text-amber-300" title={kinematics.action_level}>
            {kinematics.action_level}
          </div>
        </div>
      </div>
    </div>
  );
}
