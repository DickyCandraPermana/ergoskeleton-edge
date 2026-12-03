import { useEffect, useRef, useState } from "react";
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import { Camera, CameraOff, Eye, EyeOff, Loader2 } from "lucide-react";
import { inferWindow } from "../lib/api";
import type { InferWindowResponse } from "../types/ergoskeleton";

interface Props {
  active: boolean;
  onStop: () => void;
  onFrameResult: (pts17: number[][], res: InferWindowResponse) => void;
  onError: (msg: string) => void;
}

const JOINTS_17 = [0, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30];

function normalizePts17(raw: number[][]): number[][] {
  const midHip = [
    0.5 * (raw[9][0] + raw[10][0]),
    0.5 * (raw[9][1] + raw[10][1]),
    0.5 * (raw[9][2] + raw[10][2]),
  ];
  const midSh = [
    0.5 * (raw[3][0] + raw[4][0]),
    0.5 * (raw[3][1] + raw[4][1]),
    0.5 * (raw[3][2] + raw[4][2]),
  ];
  const torso = Math.hypot(midSh[0] - midHip[0], midSh[1] - midHip[1], midSh[2] - midHip[2]) + 1e-5;
  return raw.map((p) => [(p[0] - midHip[0]) / torso, (p[1] - midHip[1]) / torso, (p[2] - midHip[2]) / torso]);
}

export function LiveWebcamController({ active, onStop, onFrameResult, onError }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [initializing, setInitializing] = useState(false);
  const [showDebugPip, setShowDebugPip] = useState(false);
  const bufferRef = useRef<number[][][]>([]);
  const busyInferRef = useRef(false);

  useEffect(() => {
    if (!active) return;

    let cancelled = false;
    let rafId = 0;
    let stream: MediaStream | null = null;
    let landmarker: PoseLandmarker | null = null;
    let lastInferTs = 0;

    async function start() {
      setInitializing(true);
      try {
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm"
        );
        landmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task",
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          numPoses: 1,
        });

        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 480, facingMode: "user" },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setInitializing(false);

        const loop = () => {
          if (cancelled || !videoRef.current || !landmarker) return;
          const v = videoRef.current;
          if (v.readyState >= 2) {
            const nowMs = performance.now();
            const res = landmarker.detectForVideo(v, nowMs);
            if (res.worldLandmarks && res.worldLandmarks.length > 0) {
              const lm = res.worldLandmarks[0];
              const pts17 = normalizePts17(JOINTS_17.map((j) => [lm[j].x, lm[j].y, lm[j].z]));
              const vis17 = JOINTS_17.map((j) => lm[j].visibility ?? 1.0);

              bufferRef.current.push(pts17);
              if (bufferRef.current.length > 45) {
                bufferRef.current.shift();
              }

              if (bufferRef.current.length >= 15 && nowMs - lastInferTs > 180 && !busyInferRef.current) {
                busyInferRef.current = true;
                lastInferTs = nowMs;
                const snapshot = [...bufferRef.current];
                inferWindow(snapshot, vis17)
                  .then((apiRes) => {
                    if (!cancelled) onFrameResult(pts17, apiRes);
                  })
                  .catch(() => {})
                  .finally(() => {
                    busyInferRef.current = false;
                  });
              }
            }
          }
          rafId = requestAnimationFrame(loop);
        };
        rafId = requestAnimationFrame(loop);
      } catch (err) {
        setInitializing(false);
        onError(`Webcam/MediaPipe WASM gagal aktif: ${String(err)}`);
        onStop();
      }
    }

    start();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (stream) stream.getTracks().forEach((t) => t.stop());
      if (landmarker) landmarker.close();
      bufferRef.current = [];
    };
  }, [active, onError, onFrameResult, onStop]);

  if (!active) return null;

  return (
    <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/20 p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-emerald-200 font-medium">
          {initializing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
          <span>
            {initializing
              ? "Memuat MediaPipe WASM di Browser (0 frame dikirim ke server)..."
              : "Live Edge Webcam Aktif — Ekstraksi 3D di RAM Browser"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowDebugPip((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] text-slate-300 ring-1 ring-slate-700 hover:text-white cursor-pointer"
          >
            {showDebugPip ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {showDebugPip ? "Tutup PIP" : "Debug PIP"}
          </button>
          <button
            onClick={onStop}
            className="inline-flex items-center gap-1 rounded-md bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold text-rose-200 ring-1 ring-rose-500/40 hover:bg-rose-500/30 cursor-pointer"
          >
            <CameraOff className="h-3.5 w-3.5" /> Stop Webcam
          </button>
        </div>
      </div>

      <video
        ref={videoRef}
        muted
        playsInline
        className={showDebugPip ? "h-36 rounded-lg border border-slate-700 object-cover" : "hidden"}
      />
    </div>
  );
}
