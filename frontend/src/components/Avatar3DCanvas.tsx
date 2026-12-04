import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";

interface Props {
  pts: number[][];
  strain: number[];
  boneEdges: number[][];
  fallAlert: boolean;
  fpsLabel: string;
  payloadBytes: number;
  title?: string;
  heightClass?: string;
}

function strainColor(s: number, fallAlert: boolean): string {
  if (fallAlert) return "#f43f5e";
  if (s >= 0.65) return "#f43f5e";
  if (s >= 0.38) return "#f59e0b";
  return "#10b981";
}

export function Avatar3DCanvas({
  pts,
  strain,
  boneEdges,
  fallAlert,
  fpsLabel,
  payloadBytes,
  title = "3D Wireframe Biomechanical Twin",
  heightClass = "h-[340px]",
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [yaw, setYaw] = useState(0.35);
  const [pitch, setPitch] = useState(0.18);
  const dragRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const grad = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w * 0.72);
    grad.addColorStop(0, fallAlert ? "#2a0912" : "#0b132b");
    grad.addColorStop(1, "#020617");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);

    const project = (x: number, y: number, z: number): [number, number, number] => {
      const rx = x * cosY - z * sinY;
      const rz0 = x * sinY + z * cosY;
      const ry = y * cosP - rz0 * sinP;
      const rz = y * sinP + rz0 * cosP;
      const dist = 4.2 + rz;
      const scale = 330 / Math.max(1.2, dist);
      return [w / 2 + rx * scale, h / 2 + ry * scale, rz];
    };

    const floorY = 1.25;
    ctx.strokeStyle = fallAlert ? "rgba(244, 63, 94, 0.24)" : "rgba(34, 211, 238, 0.14)";
    ctx.lineWidth = 1;
    for (let g = -2.0; g <= 2.01; g += 0.5) {
      const [x1, y1] = project(g, floorY, -2.0);
      const [x2, y2] = project(g, floorY, 2.0);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      const [x3, y3] = project(-2.0, floorY, g);
      const [x4, y4] = project(2.0, floorY, g);
      ctx.beginPath();
      ctx.moveTo(x3, y3);
      ctx.lineTo(x4, y4);
      ctx.stroke();
    }

    if (pts.length === 17) {
      const projected = pts.map(([x, y, z]) => project(x, y, z));

      ctx.lineCap = "round";
      boneEdges.forEach(([u, v]) => {
        const p1 = projected[u];
        const p2 = projected[v];
        if (!p1 || !p2) return;
        const sBone = Math.max(strain[u] ?? 0, strain[v] ?? 0);
        ctx.strokeStyle = strainColor(sBone, fallAlert);
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(p1[0], p1[1]);
        ctx.lineTo(p2[0], p2[1]);
        ctx.stroke();
      });

      projected.forEach(([px, py], idx) => {
        const col = strainColor(strain[idx] ?? 0, fallAlert);
        ctx.beginPath();
        ctx.arc(px, py, idx === 0 ? 7.5 : 5.2, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#f8fafc";
        ctx.stroke();
      });
    } else {
      ctx.fillStyle = "#64748b";
      ctx.font = "12px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText("Awaiting 17-joint pose stream...", w / 2, h / 2);
    }
  }, [pts, strain, boneEdges, fallAlert, yaw, pitch]);

  return (
    <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-3.5 py-2 text-[11px]">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-200">{title}</span>
          <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300 ring-1 ring-slate-800">
            Drag to Orbit
          </span>
        </div>
        <div className="flex items-center gap-3 font-mono text-[10px] text-slate-400 tabular-nums">
          <span>{fpsLabel}</span>
          <span>Payload: {(payloadBytes / 1024).toFixed(1)} KB</span>
          <button
            type="button"
            onClick={() => {
              setYaw(0.35);
              setPitch(0.18);
            }}
            aria-label="Reset 3D camera orbit"
            className="inline-flex items-center gap-1 rounded bg-slate-900 px-2 py-1 text-slate-300 ring-1 ring-slate-800 transition hover:bg-slate-800 hover:text-white"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" /> Reset
          </button>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        width={680}
        height={420}
        aria-label="Interactive 3D wireframe skeleton view"
        className={`${heightClass} w-full cursor-grab active:cursor-grabbing`}
        onMouseDown={(e) => {
          dragRef.current = { x: e.clientX, y: e.clientY };
        }}
        onMouseMove={(e) => {
          if (!dragRef.current) return;
          const dx = e.clientX - dragRef.current.x;
          const dy = e.clientY - dragRef.current.y;
          dragRef.current = { x: e.clientX, y: e.clientY };
          setYaw((v) => v + dx * 0.01);
          setPitch((v) => Math.max(-0.8, Math.min(0.8, v + dy * 0.01)));
        }}
        onMouseUp={() => {
          dragRef.current = null;
        }}
        onMouseLeave={() => {
          dragRef.current = null;
        }}
      />

      {fallAlert && (
        <div className="pointer-events-none absolute top-13 left-1/2 -translate-x-1/2 rounded-md border border-rose-400/50 bg-rose-600/95 px-3.5 py-1 font-mono text-[11px] font-bold tracking-wider text-white shadow-lg shadow-rose-950/60">
          FALL DETECTED · POST-FALL GATE CONFIRMED
        </div>
      )}
    </div>
  );
}
