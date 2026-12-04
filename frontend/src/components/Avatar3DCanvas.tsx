import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";

interface Props {
  pts: number[][];
  strain: number[];
  boneEdges: number[][];
  fallAlert: boolean;
  fpsLabel: string;
  payloadBytes?: number;
  title?: string;
  heightClass?: string;
}

function strainColor(s: number, fallAlert: boolean): string {
  if (fallAlert) return "#E5483A";
  if (s >= 0.65) return "#E5483A";
  if (s >= 0.38) return "#D97706";
  return "#22A07B";
}

export function Avatar3DCanvas({
  pts,
  strain,
  boneEdges,
  fallAlert,
  fpsLabel,
  title = "3D Posture View",
  heightClass = "h-[320px]",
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

    // Architectural Obsidian #0B0F0E spatial viewport
    const grad = ctx.createRadialGradient(w / 2, h / 2, 24, w / 2, h / 2, w * 0.72);
    grad.addColorStop(0, fallAlert ? "#2B1110" : "#111B18");
    grad.addColorStop(1, "#0B0F0E");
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
    ctx.strokeStyle = fallAlert ? "rgba(229, 72, 58, 0.25)" : "rgba(34, 160, 123, 0.16)";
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
        ctx.strokeStyle = "#F6F4EF";
        ctx.stroke();
      });
    } else {
      ctx.fillStyle = "#9BA6A1";
      ctx.font = "13px 'Figtree', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Waiting for posture data...", w / 2, h / 2);
    }
  }, [pts, strain, boneEdges, fallAlert, yaw, pitch]);

  return (
    <div className="relative overflow-hidden rounded-[14px] border border-[#1E2724] bg-[#0B0F0E]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E2724] bg-[#101614] px-3.5 py-2 text-xs text-[#F2F0EB]">
        <div className="flex items-center gap-2">
          <span className="font-display font-semibold">{title}</span>
          <span className="rounded-md bg-[#1A221F] px-2 py-0.5 text-[11px] font-medium text-[#9BA6A1]">
            Drag to rotate
          </span>
        </div>
        <div className="flex items-center gap-3 font-mono text-[11px] text-[#9BA6A1] tabular-nums">
          <span>{fpsLabel}</span>
          <button
            type="button"
            onClick={() => {
              setYaw(0.35);
              setPitch(0.18);
            }}
            aria-label="Reset 3D view angle"
            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[#242E2B] bg-[#1A221F] px-2.5 py-1 text-[11px] font-medium text-[#F2F0EB] hover:bg-[#242E2B]"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" /> Reset
          </button>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        width={680}
        height={420}
        aria-label="Interactive 3D posture wireframe view"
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
        <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 rounded-full bg-[#C8281C] px-3.5 py-1 text-xs font-semibold text-white shadow-md">
          Fall Confirmed
        </div>
      )}
    </div>
  );
}
