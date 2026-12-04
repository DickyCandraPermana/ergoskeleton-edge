import { useEffect, useRef } from "react";
import { BONE_EDGES_17, type NormalizedBBox } from "../lib/poseEngine";
import type { PrivacyRenderMode } from "../types/ergoskeleton";

interface Props {
  videoEl: HTMLVideoElement | null;
  hasLiveVideo: boolean;
  privacyMode: PrivacyRenderMode;
  mirrored: boolean;
  cameraName: string;
  fps: number;
  payloadBytes: number;
  delegate: "GPU" | "CPU" | null;
  imageLandmarks17: [number, number][] | null;
  replayPts17: number[][] | null;
  bbox: NormalizedBBox | null;
  strain: number[];
  rulaScore: number;
  predictedClass: string;
  postFallAlert: boolean;
  roiPolygon: [number, number][];
  roiBreach: boolean;
  roiEditMode: boolean;
  onAddRoiPoint: (pt: [number, number]) => void;
  statusMessage?: string | null;
}

function jointColor(s: number, alert: boolean): string {
  if (alert || s >= 0.65) return "#f43f5e";
  if (s >= 0.38) return "#f59e0b";
  return "#10b981";
}

function formatClock(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function CctvViewport(props: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  useEffect(() => {
    let rafId = 0;

    const draw = () => {
      const canvas = canvasRef.current;
      const p = propsRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          // 1. Render base background strictly according to PrivacyRenderMode
          const videoReady =
            p.hasLiveVideo &&
            p.videoEl &&
            p.videoEl.readyState >= 2 &&
            p.videoEl.videoWidth > 0;

          if (p.privacyMode === "OPERATOR_LIVE" && videoReady && p.videoEl) {
            ctx.save();
            if (p.mirrored) {
              ctx.translate(w, 0);
              ctx.scale(-1, 1);
            }
            ctx.drawImage(p.videoEl, 0, 0, w, h);
            ctx.restore();
            ctx.fillStyle = "rgba(2, 6, 23, 0.18)";
            ctx.fillRect(0, 0, w, h);
          } else if (p.privacyMode === "PRIVACY_SILHOUETTE" && videoReady && p.videoEl) {
            ctx.save();
            ctx.filter = "blur(24px) brightness(0.28) contrast(1.15)";
            if (p.mirrored) {
              ctx.translate(w, 0);
              ctx.scale(-1, 1);
            }
            ctx.drawImage(p.videoEl, 0, 0, w, h);
            ctx.restore();
            ctx.filter = "none";
            ctx.fillStyle = "rgba(2, 6, 23, 0.48)";
            ctx.fillRect(0, 0, w, h);
          } else {
            // PRIVACY_WIREFRAME: zero video pixels ever drawn
            ctx.fillStyle = "#020617";
            ctx.fillRect(0, 0, w, h);
            ctx.strokeStyle = "rgba(30, 41, 59, 0.55)";
            ctx.lineWidth = 1;
            const stepX = 80;
            const stepY = 75;
            for (let x = stepX; x < w; x += stepX) {
              ctx.beginPath();
              ctx.moveTo(x, 0);
              ctx.lineTo(x, h);
              ctx.stroke();
            }
            for (let y = stepY; y < h; y += stepY) {
              ctx.beginPath();
              ctx.moveTo(0, y);
              ctx.lineTo(w, y);
              ctx.stroke();
            }
          }

          // 2. ROI Danger Zone Polygon
          if (p.roiPolygon.length > 0) {
            ctx.save();
            ctx.beginPath();
            p.roiPolygon.forEach(([nx, ny], idx) => {
              const x = nx * w;
              const y = ny * h;
              if (idx === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            });
            if (p.roiPolygon.length >= 3) {
              ctx.closePath();
              ctx.fillStyle = p.roiBreach
                ? "rgba(244, 63, 94, 0.25)"
                : "rgba(245, 158, 11, 0.14)";
              ctx.fill();
            }
            ctx.strokeStyle = p.roiBreach ? "#f43f5e" : "#f59e0b";
            ctx.lineWidth = p.roiBreach ? 2.5 : 1.75;
            ctx.setLineDash(p.roiBreach ? [] : [6, 4]);
            ctx.stroke();
            ctx.setLineDash([]);

            if (p.roiEditMode) {
              p.roiPolygon.forEach(([nx, ny], idx) => {
                ctx.beginPath();
                ctx.arc(nx * w, ny * h, 5, 0, Math.PI * 2);
                ctx.fillStyle = "#fbbf24";
                ctx.fill();
                ctx.strokeStyle = "#020617";
                ctx.lineWidth = 1.5;
                ctx.stroke();
                ctx.fillStyle = "#fef3c7";
                ctx.font = "10px 'JetBrains Mono', monospace";
                ctx.fillText(String(idx + 1), nx * w + 7, ny * h - 5);
              });
            }

            if (p.roiPolygon.length >= 3) {
              const cx =
                (p.roiPolygon.reduce((acc, pt) => acc + pt[0], 0) / p.roiPolygon.length) * w;
              const cy =
                (p.roiPolygon.reduce((acc, pt) => acc + pt[1], 0) / p.roiPolygon.length) * h;
              ctx.font = "bold 11px 'JetBrains Mono', monospace";
              ctx.textAlign = "center";
              ctx.fillStyle = p.roiBreach ? "#fda4af" : "#fcd34d";
              ctx.fillText(p.roiBreach ? "ROI ZONE BREACH" : "ROI DANGER ZONE", cx, cy);
              ctx.textAlign = "left";
            }
            ctx.restore();
          }

          // 3. Resolve 2D landmarks (either MediaPipe image landmarks or projected URFD 3D replay)
          let landmarks2D: [number, number][] | null = p.imageLandmarks17;
          let activeBBox = p.bbox;

          if (!landmarks2D && p.replayPts17 && p.replayPts17.length === 17) {
            landmarks2D = p.replayPts17.map(([x, y]) => [
              Math.max(0.05, Math.min(0.95, 0.5 + x * 0.19)),
              Math.max(0.06, Math.min(0.94, 0.52 + y * 0.25)),
            ]);
            let minX = 1;
            let minY = 1;
            let maxX = 0;
            let maxY = 0;
            for (const [lx, ly] of landmarks2D) {
              if (lx < minX) minX = lx;
              if (ly < minY) minY = ly;
              if (lx > maxX) maxX = lx;
              if (ly > maxY) maxY = ly;
            }
            activeBBox = {
              minX: Math.max(0.02, minX - 0.04),
              minY: Math.max(0.04, minY - 0.05),
              maxX: Math.min(0.98, maxX + 0.04),
              maxY: Math.min(0.98, maxY + 0.05),
            };
          }

          const alertActive = p.postFallAlert || p.roiBreach;

          // 4. Bounding Box + Skeleton Wireframe
          if (landmarks2D && landmarks2D.length === 17) {
            if (activeBBox) {
              const bx = activeBBox.minX * w;
              const by = activeBBox.minY * h;
              const bw = (activeBBox.maxX - activeBBox.minX) * w;
              const bh = (activeBBox.maxY - activeBBox.minY) * h;

              ctx.strokeStyle = alertActive ? "#f43f5e" : "#22d3ee";
              ctx.lineWidth = alertActive ? 2.5 : 1.5;
              ctx.strokeRect(bx, by, bw, bh);

              const tagText = `PERSON #1 · RULA ${p.rulaScore} · ${p.predictedClass}`;
              ctx.font = "bold 11px 'JetBrains Mono', monospace";
              const tagW = Math.min(w - bx - 4, ctx.measureText(tagText).width + 14);
              const labelY = by > 24 ? by - 20 : by + 2;
              ctx.fillStyle = alertActive ? "rgba(225, 29, 72, 0.92)" : "rgba(8, 51, 68, 0.88)";
              ctx.fillRect(bx, labelY, tagW, 18);
              ctx.fillStyle = "#f8fafc";
              ctx.fillText(tagText, bx + 6, labelY + 13);
            }

            // Silhouette halo under wireframe when in PRIVACY_SILHOUETTE
            if (p.privacyMode === "PRIVACY_SILHOUETTE") {
              ctx.lineCap = "round";
              BONE_EDGES_17.forEach(([u, v]) => {
                const a = landmarks2D![u];
                const b = landmarks2D![v];
                if (!a || !b) return;
                ctx.strokeStyle = "rgba(15, 23, 42, 0.85)";
                ctx.lineWidth = 18;
                ctx.beginPath();
                ctx.moveTo(a[0] * w, a[1] * h);
                ctx.lineTo(b[0] * w, b[1] * h);
                ctx.stroke();
              });
            }

            // Draw skeleton bones
            ctx.lineCap = "round";
            BONE_EDGES_17.forEach(([u, v]) => {
              const a = landmarks2D![u];
              const b = landmarks2D![v];
              if (!a || !b) return;
              const s = Math.max(p.strain[u] ?? 0, p.strain[v] ?? 0);
              ctx.strokeStyle = jointColor(s, alertActive);
              ctx.lineWidth = 4;
              ctx.beginPath();
              ctx.moveTo(a[0] * w, a[1] * h);
              ctx.lineTo(b[0] * w, b[1] * h);
              ctx.stroke();
            });

            // Draw joints
            landmarks2D.forEach(([nx, ny], idx) => {
              const s = p.strain[idx] ?? 0;
              ctx.beginPath();
              ctx.arc(nx * w, ny * h, idx === 0 ? 7 : 4.5, 0, Math.PI * 2);
              ctx.fillStyle = jointColor(s, alertActive);
              ctx.fill();
              ctx.lineWidth = 1.5;
              ctx.strokeStyle = "#f8fafc";
              ctx.stroke();
            });
          } else if (p.statusMessage) {
            ctx.fillStyle = "#94a3b8";
            ctx.font = "13px 'JetBrains Mono', monospace";
            ctx.textAlign = "center";
            ctx.fillText(p.statusMessage, w / 2, h / 2);
            ctx.textAlign = "left";
          }

          // 5. CCTV HUD Header & Footer Strips
          ctx.fillStyle = "rgba(2, 6, 23, 0.72)";
          ctx.fillRect(0, 0, w, 34);

          // Live shield status dot
          ctx.beginPath();
          ctx.arc(16, 17, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = alertActive ? "#f43f5e" : "#10b981";
          ctx.fill();

          ctx.fillStyle = "#f1f5f9";
          ctx.font = "bold 11px 'JetBrains Mono', monospace";
          ctx.fillText(`REC · PRIVACY SHIELD  |  ${p.cameraName}`, 28, 21);

          const rightHud = `${formatClock(new Date())}  |  ${p.fps} FPS  |  ${(p.payloadBytes / 1024).toFixed(1)} KB${
            p.delegate ? `  |  WASM:${p.delegate}` : ""
          }`;
          ctx.textAlign = "right";
          ctx.fillStyle = "#67e8f9";
          ctx.font = "11px 'JetBrains Mono', monospace";
          ctx.fillText(rightHud, w - 12, 21);
          ctx.textAlign = "left";

          if (p.privacyMode === "OPERATOR_LIVE" || p.roiEditMode) {
            ctx.fillStyle = "rgba(2, 6, 23, 0.78)";
            ctx.fillRect(0, h - 28, w, 28);
            ctx.font = "11px 'JetBrains Mono', monospace";
            if (p.privacyMode === "OPERATOR_LIVE") {
              ctx.fillStyle = "#34d399";
              ctx.fillText("LOCAL PREVIEW ONLY · 0B RAW VIDEO TRANSMITTED", 12, h - 10);
            }
            if (p.roiEditMode) {
              ctx.textAlign = "right";
              ctx.fillStyle = "#fcd34d";
              ctx.fillText(
                `ROI EDIT MODE: CLICK TO ADD VERTEX (${p.roiPolygon.length} pts)`,
                w - 12,
                h - 10
              );
              ctx.textAlign = "left";
            }
          }
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!props.roiEditMode || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    props.onAddRoiPoint([Number(nx.toFixed(4)), Number(ny.toFixed(4))]);
  };

  return (
    <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
      <canvas
        ref={canvasRef}
        width={800}
        height={450}
        onClick={handleCanvasClick}
        aria-label={`CCTV privacy viewport for ${props.cameraName}`}
        className={`block aspect-video w-full ${
          props.roiEditMode ? "cursor-crosshair" : "cursor-default"
        }`}
      />
    </div>
  );
}
