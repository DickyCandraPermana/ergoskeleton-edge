import { humanPostureMode } from "../lib/labels";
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
      className="h-14 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-inset)]"
    >
      {thrY !== null && (
        <line
          x1={0}
          y1={thrY}
          x2={w}
          y2={thrY}
          stroke="var(--caution)"
          strokeDasharray="3 3"
          strokeWidth={1}
        />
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
  const modeLabel = humanPostureMode(
    kinematics.active_mode,
    kinematics.occlusion_fallback_triggered
  );

  return (
    <div className="surface-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-display text-sm font-semibold text-[var(--ink)]">
          Posture &amp; Motion Trends
        </span>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
            kinematics.occlusion_fallback_triggered
              ? "bg-[var(--caution-soft)] text-[var(--caution)]"
              : "bg-[var(--primary-soft)] text-[var(--primary-text)]"
          }`}
        >
          {modeLabel}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--ink-muted)]">Neck Tilt</span>
            <span className="font-mono font-semibold text-[var(--primary-text)] tabular-nums">
              {kinematics.neck_flexion_deg.toFixed(1)}°
            </span>
          </div>
          <Sparkline values={neckHistory} maxVal={60} color="var(--primary)" threshold={20} />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--ink-muted)]">Back Bend</span>
            <span className="font-mono font-semibold text-[var(--safe)] tabular-nums">
              {kinematics.trunk_flexion_deg.toFixed(1)}°
            </span>
          </div>
          <Sparkline values={trunkHistory} maxVal={90} color="var(--safe)" threshold={36} />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--ink-muted)]">Fall Risk</span>
            <span className="font-mono font-semibold text-[var(--alert-text)] tabular-nums">
              {((fallHistory[fallHistory.length - 1] ?? 0) * 100).toFixed(0)}%
            </span>
          </div>
          <Sparkline
            values={fallHistory.map((v) => v * 100)}
            maxVal={100}
            color="var(--alert)"
            threshold={Math.round(fallThreshold * 100)}
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2.5 text-center text-xs tabular-nums">
        <div className="inset-panel p-2.5">
          <div className="text-[11px] text-[var(--ink-muted)]">Upper-Body Risk (1-7)</div>
          <div className="mt-0.5 font-mono text-sm font-bold text-[var(--ink)]">
            {kinematics.rula_score}
          </div>
        </div>
        <div className="inset-panel p-2.5">
          <div className="text-[11px] text-[var(--ink-muted)]">Full-Body Risk (1-15)</div>
          <div className="mt-0.5 font-mono text-sm font-bold text-[var(--ink)]">
            {kinematics.reba_score !== null ? kinematics.reba_score : "Desk view"}
          </div>
        </div>
        <div className="inset-panel p-2.5">
          <div className="text-[11px] text-[var(--ink-muted)]">Posture Status</div>
          <div
            className="mt-0.5 truncate text-xs font-semibold text-[var(--caution)]"
            title={kinematics.action_level}
          >
            {kinematics.action_level}
          </div>
        </div>
      </div>
    </div>
  );
}
