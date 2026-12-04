import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import {
  AlertTriangle,
  Camera,
  Download,
  Eye,
  Film,
  Loader2,
  Monitor,
  Pause,
  Play,
  RefreshCw,
  Shield,
  Sliders,
  Trash2,
  Upload,
} from "lucide-react";
import { Avatar3DCanvas } from "../components/Avatar3DCanvas";
import { CctvViewport } from "../components/CctvViewport";
import { FallClassifierCard } from "../components/FallClassifierCard";
import { TelemetryChartsCard } from "../components/TelemetryChartsCard";
import { useWorkspace } from "../context/WorkspaceContext";
import {
  fetchCameras,
  fetchSamplePlayback,
  fetchSamples,
  inferWindow,
  updateCamera,
} from "../lib/api";
import {
  playFallAlertChime,
  sendFallBrowserNotification,
  unlockAudioContext,
} from "../lib/audioAlarm";
import {
  createPoseLandmarkerForDelegate,
  createPoseLandmarkerWithFallback,
  extractPoseFromVideoFrame,
  isPointInPolygon,
  MonotonicTimestampTracker,
  type NormalizedBBox,
} from "../lib/poseEngine";
import { downloadTelemetryCsv, type TelemetryCsvRow } from "../lib/telemetryExport";
import type {
  CameraNode,
  InferWindowResponse,
  KinematicsSummary,
  PrivacyRenderMode,
  SampleClipSummary,
  SamplePlaybackResponse,
} from "../types/ergoskeleton";

type InputMode = "WEBCAM" | "VIDEO_FILE" | "SCREEN_CAPTURE" | "URFD_BENCHMARK";

const DEFAULT_KINEMATICS: KinematicsSummary = {
  active_mode: "REBA_FULLBODY",
  occlusion_fallback_triggered: false,
  neck_flexion_deg: 0,
  trunk_flexion_deg: 0,
  upper_arm_deg: 0,
  knee_flexion_deg: 0,
  shoulder_asym_deg: 0,
  rula_score: 1,
  reba_score: 1,
  action_level: "Aman (Postur Sehat)",
  joint_strain: new Array(17).fill(0),
};

const DEFAULT_EDGES = [
  [0, 1], [0, 2], [1, 3], [2, 4], [3, 4], [3, 5], [5, 7], [4, 6], [6, 8],
  [3, 9], [4, 10], [9, 10], [9, 11], [11, 13], [13, 15], [10, 12], [12, 14], [14, 16],
];

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "00:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function LiveMonitorPage() {
  const [searchParams] = useSearchParams();
  const { workspace, audioMuted, browserNotifEnabled, refreshOpenIncidents } = useWorkspace();

  const [cameras, setCameras] = useState<CameraNode[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>("");
  const [inputMode, setInputMode] = useState<InputMode>("URFD_BENCHMARK");
  const [privacyMode, setPrivacyMode] = useState<PrivacyRenderMode>("PRIVACY_WIREFRAME");
  const [fallThreshold, setFallThreshold] = useState<number>(0.55);

  // ROI Danger Zone polygon state
  const [roiPolygon, setRoiPolygon] = useState<[number, number][]>([]);
  const [roiEditMode, setRoiEditMode] = useState(false);
  const [roiBreach, setRoiBreach] = useState(false);
  const [roiSaving, setRoiSaving] = useState(false);

  // Webcam controls
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
  const [resolution, setResolution] = useState<"640x480" | "1280x720">("640x480");
  const [mirrored, setMirrored] = useState(true);
  const [webcamActive, setWebcamActive] = useState(false);

  // Video upload controls
  const [videoFileName, setVideoFileName] = useState<string | null>(null);
  const [videoObjectUrl, setVideoObjectUrl] = useState<string | null>(null);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [videoLoop, setVideoLoop] = useState(true);
  const [videoDuration, setVideoDuration] = useState(0);
  const [videoCurrentTime, setVideoCurrentTime] = useState(0);

  // Screen / RTSP capture
  const [screenActive, setScreenActive] = useState(false);

  // URFD Holdout stream
  const [samples, setSamples] = useState<SampleClipSummary[]>([]);
  const [selectedClipId, setSelectedClipId] = useState<string>("");
  const [playback, setPlayback] = useState<SamplePlaybackResponse | null>(null);
  const [urfdFrameIdx, setUrfdFrameIdx] = useState(0);
  const [urfdPlaying, setUrfdPlaying] = useState(true);

  // MediaPipe WASM engine state
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const delegateRef = useRef<"GPU" | "CPU" | null>(null);
  const clockRef = useRef<MonotonicTimestampTracker>(new MonotonicTimestampTracker());
  const bufferRef = useRef<number[][][]>([]);
  const busyInferRef = useRef(false);
  const lastInferTsRef = useRef(0);

  const [wasmLoading, setWasmLoading] = useState(false);
  const [activeDelegate, setActiveDelegate] = useState<"GPU" | "CPU" | null>(null);
  const [bufferCount, setBufferCount] = useState(0);
  const [liveFps, setLiveFps] = useState(0);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const [loggedIncidentBanner, setLoggedIncidentBanner] = useState<{
    incidentId: string;
    cameraName: string;
    prob: number;
  } | null>(null);

  // Live Pose + Telemetry state
  const [livePts, setLivePts] = useState<number[][]>([]);
  const [liveImageLandmarks, setLiveImageLandmarks] = useState<[number, number][] | null>(null);
  const [liveBBox, setLiveBBox] = useState<NormalizedBBox | null>(null);
  const [liveKin, setLiveKin] = useState<KinematicsSummary>(DEFAULT_KINEMATICS);
  const [liveProb, setLiveProb] = useState(0);
  const [liveClass, setLiveClass] = useState("NORMAL");
  const [liveAlert, setLiveAlert] = useState(false);
  const [liveInfMs, setLiveInfMs] = useState<number | null>(null);
  const [livePayloadBytes, setLivePayloadBytes] = useState(2448);

  const [neckHist, setNeckHist] = useState<number[]>([]);
  const [trunkHist, setTrunkHist] = useState<number[]>([]);
  const [fallHist, setFallHist] = useState<number[]>([]);
  const [csvRows, setCsvRows] = useState<TelemetryCsvRow[]>([]);

  const selectedCamera = cameras.find((c) => c.camera_id === selectedCameraId) ?? null;

  // Load initial cameras, workspace defaults, and URFD clips
  useEffect(() => {
    Promise.all([fetchCameras(), fetchSamples()])
      .then(([cams, clips]) => {
        setCameras(cams);
        setSamples(clips);

        const paramCam = searchParams.get("camera");
        const initialCam =
          (paramCam && cams.find((c) => c.camera_id === paramCam)) ?? cams[0] ?? null;

        if (initialCam) {
          setSelectedCameraId(initialCam.camera_id);
          setPrivacyMode(initialCam.privacy_mode);
          setFallThreshold(initialCam.fall_threshold);
          if (Array.isArray(initialCam.roi_polygon)) {
            setRoiPolygon(initialCam.roi_polygon as [number, number][]);
          }
        } else if (workspace) {
          setPrivacyMode(workspace.default_privacy_mode);
          setFallThreshold(workspace.default_fall_threshold);
        }

        const firstFall = clips.find((c) => c.true_label === "fall") ?? clips[0];
        if (firstFall) {
          setSelectedClipId(firstFall.clip_id);
        }
      })
      .catch((err) => setSourceError(err instanceof Error ? err.message : String(err)));
  }, [searchParams, workspace]);

  // Enumerate cameras when available
  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const vids = devices.filter((d) => d.kind === "videoinput");
      setVideoDevices(vids);
      if (vids.length > 0 && !selectedDeviceId) {
        setSelectedDeviceId(vids[0].deviceId);
      }
    } catch {
      // Ignore enumerateDevices block before permission
    }
  }, [selectedDeviceId]);

  useEffect(() => {
    void refreshDevices();
  }, [refreshDevices]);

  // Fetch URFD playback when selectedClipId changes
  useEffect(() => {
    if (!selectedClipId) return;
    fetchSamplePlayback(selectedClipId)
      .then((pb) => {
        setPlayback(pb);
        setUrfdFrameIdx(0);
        setUrfdPlaying(true);
      })
      .catch((err) => setSourceError(err instanceof Error ? err.message : String(err)));
  }, [selectedClipId]);

  const stopLiveMedia = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoElRef.current) {
      videoElRef.current.pause();
      videoElRef.current.srcObject = null;
      videoElRef.current.removeAttribute("src");
      videoElRef.current.load();
    }
    bufferRef.current = [];
    busyInferRef.current = false;
    setBufferCount(0);
    setLiveFps(0);
    setWebcamActive(false);
    setScreenActive(false);
    setVideoPlaying(false);
    setLiveImageLandmarks(null);
    setLiveBBox(null);
  }, []);

  // Cleanup landmarker + object URL on unmount
  useEffect(() => {
    return () => {
      stopLiveMedia();
      if (landmarkerRef.current) {
        landmarkerRef.current.close();
        landmarkerRef.current = null;
      }
    };
  }, [stopLiveMedia]);

  useEffect(() => {
    return () => {
      if (videoObjectUrl) {
        URL.revokeObjectURL(videoObjectUrl);
      }
    };
  }, [videoObjectUrl]);

  const ensureLandmarker = useCallback(async (): Promise<PoseLandmarker> => {
    if (landmarkerRef.current) return landmarkerRef.current;
    setWasmLoading(true);
    try {
      const { landmarker, delegate } = await createPoseLandmarkerWithFallback();
      landmarkerRef.current = landmarker;
      delegateRef.current = delegate;
      setActiveDelegate(delegate);
      return landmarker;
    } finally {
      setWasmLoading(false);
    }
  }, []);

  const handleCameraSelect = (camId: string) => {
    setSelectedCameraId(camId);
    const cam = cameras.find((c) => c.camera_id === camId);
    if (cam) {
      setPrivacyMode(cam.privacy_mode);
      setFallThreshold(cam.fall_threshold);
      setRoiPolygon(Array.isArray(cam.roi_polygon) ? (cam.roi_polygon as [number, number][]) : []);
    }
  };

  const resetTelemetryHistory = useCallback(() => {
    setNeckHist([]);
    setTrunkHist([]);
    setFallHist([]);
    setCsvRows([]);
    setLivePts([]);
    setLiveProb(0);
    setLiveClass("NORMAL");
    setLiveAlert(false);
    setRoiBreach(false);
  }, []);

  const startWebcam = useCallback(
    async (deviceIdOverride?: string) => {
      await unlockAudioContext();
      setSourceError(null);
      stopLiveMedia();
      resetTelemetryHistory();
      setInputMode("WEBCAM");

      try {
        await ensureLandmarker();
        const [wStr, hStr] = resolution.split("x");
        const devId = deviceIdOverride ?? selectedDeviceId;
        const videoConstraint: MediaTrackConstraints = devId
          ? { deviceId: { exact: devId }, width: Number(wStr), height: Number(hStr) }
          : { width: Number(wStr), height: Number(hStr), facingMode: "user" };

        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraint,
          audio: false,
        });
        streamRef.current = stream;
        if (videoElRef.current) {
          videoElRef.current.srcObject = stream;
          await videoElRef.current.play();
        }
        clockRef.current.reset();
        setWebcamActive(true);
        void refreshDevices();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setSourceError(
          `Camera access failed (${msg}). Use Video Upload, Screen/RTSP Capture, or URFD Holdout Stream below.`
        );
        setWebcamActive(false);
      }
    },
    [ensureLandmarker, refreshDevices, resetTelemetryHistory, resolution, selectedDeviceId, stopLiveMedia]
  );

  // Honor ?autostart=webcam on mount
  const autostartDoneRef = useRef(false);
  useEffect(() => {
    if (autostartDoneRef.current) return;
    if (searchParams.get("autostart") === "webcam") {
      autostartDoneRef.current = true;
      void startWebcam();
    }
  }, [searchParams, startWebcam]);

  const startScreenCapture = async () => {
    await unlockAudioContext();
    setSourceError(null);
    stopLiveMedia();
    resetTelemetryHistory();
    setInputMode("SCREEN_CAPTURE");

    try {
      await ensureLandmarker();
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const track = stream.getVideoTracks()[0];
      if (track) {
        track.addEventListener("ended", () => {
          stopLiveMedia();
        });
      }
      streamRef.current = stream;
      if (videoElRef.current) {
        videoElRef.current.srcObject = stream;
        await videoElRef.current.play();
      }
      clockRef.current.reset();
      setScreenActive(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setSourceError(
        `Screen/RTSP tab capture cancelled or blocked (${msg}). Pick a browser tab/window or switch to another source.`
      );
      setScreenActive(false);
    }
  };

  const handleVideoFileSelected = async (file: File) => {
    await unlockAudioContext();
    setSourceError(null);
    stopLiveMedia();
    resetTelemetryHistory();
    setInputMode("VIDEO_FILE");

    if (videoObjectUrl) {
      URL.revokeObjectURL(videoObjectUrl);
    }
    const nextUrl = URL.createObjectURL(file);
    setVideoObjectUrl(nextUrl);
    setVideoFileName(file.name);

    try {
      await ensureLandmarker();
      if (videoElRef.current) {
        videoElRef.current.src = nextUrl;
        videoElRef.current.loop = videoLoop;
        await videoElRef.current.play();
        clockRef.current.reset();
        setVideoPlaying(true);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setSourceError(`Could not decode uploaded video file (${msg}). Try MP4 or WebM.`);
    }
  };

  const switchMode = (mode: InputMode) => {
    setSourceError(null);
    if (mode !== inputMode) {
      stopLiveMedia();
      resetTelemetryHistory();
      setInputMode(mode);
    }
  };

  const isPixelPoseRunning =
    (inputMode === "WEBCAM" && webcamActive) ||
    (inputMode === "SCREEN_CAPTURE" && screenActive) ||
    (inputMode === "VIDEO_FILE" && videoPlaying);

  // MediaPipe WASM inference loop for Webcam, Video Upload, and Screen Capture
  useEffect(() => {
    if (!isPixelPoseRunning) return;

    let cancelled = false;
    let rafId = 0;
    let frameCounter = 0;
    let fpsWindowStart = performance.now();

    const loop = async () => {
      if (cancelled) return;
      const v = videoElRef.current;
      const lm = landmarkerRef.current;
      if (v && lm && v.readyState >= 2 && !v.paused && !v.ended) {
        const now = performance.now();
        frameCounter += 1;
        if (now - fpsWindowStart >= 1000) {
          setLiveFps(Math.round((frameCounter * 1000) / (now - fpsWindowStart)));
          frameCounter = 0;
          fpsWindowStart = now;
        }

        let extracted = null;
        try {
          const ts = clockRef.current.next();
          extracted = extractPoseFromVideoFrame(
            lm,
            v,
            ts,
            inputMode === "WEBCAM" && mirrored
          );
        } catch {
          // Transparent mid-session GPU -> CPU fallback on WebGL context loss
          if (delegateRef.current === "GPU") {
            try {
              lm.close();
              const cpuLm = await createPoseLandmarkerForDelegate("CPU");
              if (!cancelled) {
                landmarkerRef.current = cpuLm;
                delegateRef.current = "CPU";
                setActiveDelegate("CPU");
              } else {
                cpuLm.close();
              }
            } catch {
              // Ignore fallback error on teardown
            }
          }
        }

        if (extracted && !cancelled) {
          setLivePts(extracted.pts17);
          setLiveImageLandmarks(extracted.imageLandmarks17);
          setLiveBBox(extracted.bbox);

          const breach =
            roiPolygon.length >= 3 && isPointInPolygon(extracted.anchorPoint, roiPolygon);
          setRoiBreach(breach);

          bufferRef.current.push(extracted.pts17);
          if (bufferRef.current.length > 45) {
            bufferRef.current.shift();
          }
          setBufferCount(bufferRef.current.length);

          if (
            bufferRef.current.length >= 15 &&
            now - lastInferTsRef.current >= 220 &&
            !busyInferRef.current
          ) {
            busyInferRef.current = true;
            lastInferTsRef.current = now;
            const snapshot = [...bufferRef.current];

            inferWindow({
              frames: snapshot,
              vis: extracted.vis17,
              camera_id: selectedCameraId || null,
              fall_threshold: fallThreshold,
              auto_log_incident: true,
              roi_breach: breach,
            })
              .then((res: InferWindowResponse) => {
                if (cancelled) return;
                setLiveKin(res.kinematics);
                setLiveProb(res.fall_prob);
                setLiveClass(res.predicted_class);
                setLiveAlert(res.post_fall_alert);
                setLiveInfMs(res.inference_ms);
                setLivePayloadBytes(res.payload_bytes);

                setNeckHist((h) => [...h.slice(-60), res.kinematics.neck_flexion_deg]);
                setTrunkHist((h) => [...h.slice(-60), res.kinematics.trunk_flexion_deg]);
                setFallHist((h) => [...h.slice(-60), res.fall_prob]);

                const camLabel = selectedCamera?.name ?? "Edge Camera";
                setCsvRows((rows) => [
                  ...rows.slice(-499),
                  {
                    timestamp: new Date().toISOString(),
                    cameraName: camLabel,
                    privacyMode,
                    predictedClass: res.predicted_class,
                    fallProb: res.fall_prob,
                    postFallAlert: res.post_fall_alert,
                    roiBreach: breach,
                    neckDeg: res.kinematics.neck_flexion_deg,
                    trunkDeg: res.kinematics.trunk_flexion_deg,
                    rulaScore: res.kinematics.rula_score,
                    rebaScore: res.kinematics.reba_score,
                    actionLevel: res.kinematics.action_level,
                  },
                ]);

                if (res.post_fall_alert || breach) {
                  playFallAlertChime({ muted: audioMuted });
                  if (browserNotifEnabled && document.hidden) {
                    sendFallBrowserNotification(
                      `ErgoSkeleton Alert: ${camLabel}`,
                      `${res.predicted_class} (${Math.round(res.fall_prob * 100)}% prob)`
                    );
                  }
                }

                if (res.incident_id) {
                  setLoggedIncidentBanner({
                    incidentId: res.incident_id,
                    cameraName: camLabel,
                    prob: res.fall_prob,
                  });
                  void refreshOpenIncidents();
                }
              })
              .catch(() => {})
              .finally(() => {
                busyInferRef.current = false;
              });
          }
        }
      }
      if (!cancelled) {
        rafId = requestAnimationFrame(() => void loop());
      }
    };

    rafId = requestAnimationFrame(() => void loop());
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [
    audioMuted,
    browserNotifEnabled,
    fallThreshold,
    inputMode,
    isPixelPoseRunning,
    mirrored,
    privacyMode,
    refreshOpenIncidents,
    roiPolygon,
    selectedCamera?.name,
    selectedCameraId,
  ]);

  // URFD Holdout Stream playback loop
  useEffect(() => {
    if (inputMode !== "URFD_BENCHMARK" || !urfdPlaying || !playback || playback.frames.length === 0) {
      return;
    }
    const ms = Math.max(25, Math.round(1000 / Math.max(10, playback.fps)));
    const id = setInterval(() => {
      setUrfdFrameIdx((prev) => (prev + 1) % playback.frames.length);
    }, ms);
    return () => clearInterval(id);
  }, [inputMode, urfdPlaying, playback]);

  // Sync URFD telemetry charts + ROI check + CSV buffer
  useEffect(() => {
    if (inputMode !== "URFD_BENCHMARK" || !playback || playback.frames.length === 0) return;
    const f = playback.frames[urfdFrameIdx];
    if (!f) return;

    setNeckHist((h) => [...h.slice(-60), f.kinematics.neck_flexion_deg]);
    setTrunkHist((h) => [...h.slice(-60), f.kinematics.trunk_flexion_deg]);
    setFallHist((h) => [...h.slice(-60), f.fall_prob]);

    if (f.pts.length === 17 && roiPolygon.length >= 3) {
      const hipAnchor: [number, number] = [
        Math.max(0.05, Math.min(0.95, 0.5 + 0.5 * (f.pts[9][0] + f.pts[10][0]) * 0.19)),
        Math.max(0.06, Math.min(0.94, 0.52 + 0.5 * (f.pts[9][1] + f.pts[10][1]) * 0.25)),
      ];
      setRoiBreach(isPointInPolygon(hipAnchor, roiPolygon));
    } else {
      setRoiBreach(false);
    }

    setCsvRows((rows) => [
      ...rows.slice(-499),
      {
        timestamp: new Date().toISOString(),
        cameraName: selectedCamera?.name ?? playback.display_name,
        privacyMode,
        predictedClass: f.predicted_class,
        fallProb: f.fall_prob,
        postFallAlert: f.post_fall_alert,
        roiBreach: false,
        neckDeg: f.kinematics.neck_flexion_deg,
        trunkDeg: f.kinematics.trunk_flexion_deg,
        rulaScore: f.kinematics.rula_score,
        rebaScore: f.kinematics.reba_score,
        actionLevel: f.kinematics.action_level,
      },
    ]);
  }, [inputMode, playback, privacyMode, roiPolygon, selectedCamera?.name, urfdFrameIdx]);

  const handleSaveRoi = async () => {
    if (!selectedCameraId) return;
    setRoiSaving(true);
    try {
      const updated = await updateCamera(selectedCameraId, {
        roi_polygon: roiPolygon.length >= 3 ? roiPolygon : null,
      });
      setCameras((prev) => prev.map((c) => (c.camera_id === updated.camera_id ? updated : c)));
      setRoiEditMode(false);
    } catch (err) {
      setSourceError(err instanceof Error ? err.message : String(err));
    } finally {
      setRoiSaving(false);
    }
  };

  const curUrfd = inputMode === "URFD_BENCHMARK" && playback ? playback.frames[urfdFrameIdx] : null;
  const activePts = inputMode === "URFD_BENCHMARK" ? curUrfd?.pts ?? [] : livePts;
  const activeKin =
    inputMode === "URFD_BENCHMARK" ? curUrfd?.kinematics ?? DEFAULT_KINEMATICS : liveKin;
  const activeProb = inputMode === "URFD_BENCHMARK" ? curUrfd?.fall_prob ?? 0 : liveProb;
  const activeClass =
    inputMode === "URFD_BENCHMARK" ? curUrfd?.predicted_class ?? "NORMAL" : liveClass;
  const activeAlert =
    inputMode === "URFD_BENCHMARK" ? curUrfd?.post_fall_alert ?? false : liveAlert;

  const viewportStatusMsg = wasmLoading
    ? "Loading MediaPipe 0.10.18 WASM in browser RAM..."
    : inputMode === "WEBCAM" && !webcamActive
      ? "Click Start Webcam to stream local camera pose in RAM"
      : inputMode === "VIDEO_FILE" && !videoObjectUrl
        ? "Select or drop an MP4/WebM/MOV file to analyze locally"
        : inputMode === "SCREEN_CAPTURE" && !screenActive
          ? "Click Capture Screen / RTSP Tab to monitor a browser feed"
          : null;

  return (
    <div className="space-y-5">
      {/* Hidden <video> element used as MediaPipe WASM source in RAM */}
      <video
        ref={videoElRef}
        muted
        playsInline
        onTimeUpdate={() => {
          if (videoElRef.current) setVideoCurrentTime(videoElRef.current.currentTime);
        }}
        onLoadedMetadata={() => {
          if (videoElRef.current) setVideoDuration(videoElRef.current.duration || 0);
        }}
        onEnded={() => {
          if (!videoLoop) setVideoPlaying(false);
        }}
        className="hidden"
      />

      {/* Page Heading & Camera Node Selector */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Live Privacy CCTV Monitor</h1>
          <p className="text-xs text-slate-400">
            Process live cameras, video files, or RTSP browser tabs in local RAM. Only 17-joint
            tensors are evaluated on the backend.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="monitor-camera-select" className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Assigned Camera Node
            </label>
            <select
              id="monitor-camera-select"
              value={selectedCameraId}
              onChange={(e) => handleCameraSelect(e.target.value)}
              className="min-h-10 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-100"
            >
              {cameras.map((cam) => (
                <option key={cam.camera_id} value={cam.camera_id}>
                  {cam.name} ({cam.location || cam.source_type})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="monitor-threshold" className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Fall Gate: {Math.round(fallThreshold * 100)}%
            </label>
            <input
              id="monitor-threshold"
              type="range"
              min={0.2}
              max={0.9}
              step={0.05}
              value={fallThreshold}
              onChange={(e) => setFallThreshold(Number(e.target.value))}
              className="h-10 w-32 accent-cyan-400"
            />
          </div>
        </div>
      </div>

      {/* Live Logged Incident Banner */}
      {loggedIncidentBanner && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/60 bg-rose-950/50 px-4 py-3 text-xs text-rose-100">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
            <span>
              Incident <strong>{loggedIncidentBanner.incidentId}</strong> logged from{" "}
              <strong>{loggedIncidentBanner.cameraName}</strong> (
              {Math.round(loggedIncidentBanner.prob * 100)}% fall probability).
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/app/incidents"
              className="rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-500"
            >
              Inspect Incidents
            </Link>
            <button
              type="button"
              onClick={() => setLoggedIncidentBanner(null)}
              className="rounded-lg border border-rose-700 px-2.5 py-1.5 text-rose-200 hover:bg-rose-900/50"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Error / Permission Denied Fallback Bar */}
      {sourceError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/50 bg-amber-950/35 px-4 py-3 text-xs text-amber-100">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
            <span>{sourceError}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => switchMode("VIDEO_FILE")}
              className="rounded-md bg-slate-900 px-2.5 py-1 font-medium text-white ring-1 ring-slate-700 hover:bg-slate-800"
            >
              Switch to Video Upload
            </button>
            <button
              type="button"
              onClick={() => switchMode("SCREEN_CAPTURE")}
              className="rounded-md bg-slate-900 px-2.5 py-1 font-medium text-white ring-1 ring-slate-700 hover:bg-slate-800"
            >
              Switch to Screen Capture
            </button>
            <button
              type="button"
              onClick={() => switchMode("URFD_BENCHMARK")}
              className="rounded-md bg-cyan-500 px-2.5 py-1 font-semibold text-slate-950 hover:bg-cyan-400"
            >
              Switch to URFD Stream
            </button>
          </div>
        </div>
      )}

      {/* Source Tabs & Privacy Mode Bar */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* 4 Real Input Source Tabs */}
          <div role="tablist" aria-label="CCTV input source" className="flex flex-wrap gap-2">
            <button
              type="button"
              role="tab"
              aria-selected={inputMode === "WEBCAM"}
              onClick={() => switchMode("WEBCAM")}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ring-1 transition ${
                inputMode === "WEBCAM"
                  ? "bg-emerald-500/20 text-emerald-200 ring-emerald-500/50"
                  : "bg-slate-950 text-slate-300 ring-slate-800 hover:bg-slate-900"
              }`}
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              Live Webcam CCTV
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={inputMode === "VIDEO_FILE"}
              onClick={() => switchMode("VIDEO_FILE")}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ring-1 transition ${
                inputMode === "VIDEO_FILE"
                  ? "bg-cyan-500/20 text-cyan-200 ring-cyan-500/50"
                  : "bg-slate-950 text-slate-300 ring-slate-800 hover:bg-slate-900"
              }`}
            >
              <Film className="h-3.5 w-3.5" aria-hidden="true" />
              CCTV Video Upload
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={inputMode === "SCREEN_CAPTURE"}
              onClick={() => switchMode("SCREEN_CAPTURE")}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ring-1 transition ${
                inputMode === "SCREEN_CAPTURE"
                  ? "bg-cyan-500/20 text-cyan-200 ring-cyan-500/50"
                  : "bg-slate-950 text-slate-300 ring-slate-800 hover:bg-slate-900"
              }`}
            >
              <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
              Screen / RTSP Capture
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={inputMode === "URFD_BENCHMARK"}
              onClick={() => switchMode("URFD_BENCHMARK")}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ring-1 transition ${
                inputMode === "URFD_BENCHMARK"
                  ? "bg-cyan-500/20 text-cyan-200 ring-cyan-500/50"
                  : "bg-slate-950 text-slate-300 ring-slate-800 hover:bg-slate-900"
              }`}
            >
              <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
              URFD Holdout Edge Stream
            </button>
          </div>

          {/* 3 Privacy Render Mode Switcher */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Privacy render mode">
            <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
              <Shield className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" /> Render:
            </span>
            {(["PRIVACY_WIREFRAME", "PRIVACY_SILHOUETTE", "OPERATOR_LIVE"] as PrivacyRenderMode[]).map(
              (mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setPrivacyMode(mode)}
                  aria-pressed={privacyMode === mode}
                  className={`min-h-9 rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold ring-1 transition ${
                    privacyMode === mode
                      ? "bg-cyan-500 text-slate-950 ring-cyan-400"
                      : "bg-slate-950 text-slate-300 ring-slate-800 hover:bg-slate-800"
                  }`}
                >
                  {mode === "PRIVACY_WIREFRAME"
                    ? "Wireframe"
                    : mode === "PRIVACY_SILHOUETTE"
                      ? "Silhouette"
                      : "Operator Live"}
                </button>
              )
            )}
          </div>
        </div>

        {/* Mode-Specific Controls */}
        {inputMode === "WEBCAM" && (
          <div className="flex flex-wrap items-end justify-between gap-3 border-t border-slate-800/80 pt-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex flex-col gap-1">
                <label htmlFor="webcam-device-select" className="text-[10px] font-semibold uppercase text-slate-400">
                  Camera Device
                </label>
                <select
                  id="webcam-device-select"
                  value={selectedDeviceId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSelectedDeviceId(nextId);
                    if (webcamActive) void startWebcam(nextId);
                  }}
                  className="min-h-9 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-200"
                >
                  {videoDevices.length === 0 ? (
                    <option value="">Default System Camera</option>
                  ) : (
                    videoDevices.map((d, idx) => (
                      <option key={d.deviceId || idx} value={d.deviceId}>
                        {d.label || `Camera ${idx + 1}`}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="webcam-res-select" className="text-[10px] font-semibold uppercase text-slate-400">
                  Resolution
                </label>
                <select
                  id="webcam-res-select"
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value as "640x480" | "1280x720")}
                  className="min-h-9 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-200"
                >
                  <option value="640x480">640x480 (Low CPU)</option>
                  <option value="1280x720">1280x720 (HD)</option>
                </select>
              </div>

              <label className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-slate-800 bg-slate-950 px-3 py-1 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={mirrored}
                  onChange={(e) => setMirrored(e.target.checked)}
                  className="accent-cyan-400"
                />
                Mirror Preview
              </label>
            </div>

            <div className="flex items-center gap-2">
              {webcamActive ? (
                <button
                  type="button"
                  onClick={stopLiveMedia}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                >
                  Stop Webcam
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startWebcam()}
                  disabled={wasmLoading}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                >
                  {wasmLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Start Webcam
                </button>
              )}
            </div>
          </div>
        )}

        {inputMode === "VIDEO_FILE" && (
          <div className="space-y-3 border-t border-slate-800/80 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label
                htmlFor="cctv-video-upload"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f) void handleVideoFileSelected(f);
                }}
                className="flex min-h-11 flex-1 items-center gap-3 rounded-lg border border-dashed border-slate-700 bg-slate-950 px-4 py-2.5 text-xs text-slate-300 transition hover:border-cyan-500/60"
              >
                <Upload className="h-4 w-4 shrink-0 text-cyan-400" aria-hidden="true" />
                <span>
                  {videoFileName
                    ? `Loaded locally: ${videoFileName} (0 bytes uploaded)`
                    : "Drop MP4, WebM, or MOV CCTV recording here, or click to browse"}
                </span>
                <input
                  id="cctv-video-upload"
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,video/*"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleVideoFileSelected(f);
                  }}
                />
              </label>

              {videoObjectUrl && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const v = videoElRef.current;
                      if (!v) return;
                      if (v.paused) {
                        void v.play();
                        setVideoPlaying(true);
                      } else {
                        v.pause();
                        setVideoPlaying(false);
                      }
                    }}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
                  >
                    {videoPlaying ? (
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {videoPlaying ? "Pause" : "Play"}
                  </button>

                  <label className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-800 bg-slate-950 px-3 py-1 text-xs text-slate-200">
                    <input
                      type="checkbox"
                      checked={videoLoop}
                      onChange={(e) => {
                        setVideoLoop(e.target.checked);
                        if (videoElRef.current) videoElRef.current.loop = e.target.checked;
                      }}
                      className="accent-cyan-400"
                    />
                    Loop
                  </label>
                </div>
              )}
            </div>

            {videoObjectUrl && (
              <div className="flex items-center gap-3 font-mono text-[11px] text-slate-400 tabular-nums">
                <span>{formatSeconds(videoCurrentTime)}</span>
                <input
                  type="range"
                  aria-label="Video playback scrubber"
                  min={0}
                  max={Math.max(0.1, videoDuration)}
                  step={0.1}
                  value={videoCurrentTime}
                  onChange={(e) => {
                    const nextT = Number(e.target.value);
                    setVideoCurrentTime(nextT);
                    if (videoElRef.current) videoElRef.current.currentTime = nextT;
                  }}
                  className="h-2 flex-1 accent-cyan-400"
                />
                <span>{formatSeconds(videoDuration)}</span>
              </div>
            )}
          </div>
        )}

        {inputMode === "SCREEN_CAPTURE" && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3">
            <p className="text-xs text-slate-300">
              Select any browser tab, IP camera web UI, or RTSP player window. Raw pixels stay in
              local browser memory.
            </p>
            <div className="flex items-center gap-2">
              {screenActive ? (
                <button
                  type="button"
                  onClick={stopLiveMedia}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                >
                  Stop Capture
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startScreenCapture()}
                  disabled={wasmLoading}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-60"
                >
                  {wasmLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Capture Screen / RTSP Tab
                </button>
              )}
            </div>
          </div>
        )}

        {inputMode === "URFD_BENCHMARK" && (
          <div className="space-y-3 border-t border-slate-800/80 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {samples.map((s) => {
                  const active = s.clip_id === selectedClipId;
                  const isFall = s.true_label === "fall";
                  return (
                    <button
                      key={s.clip_id}
                      type="button"
                      onClick={() => {
                        setSelectedClipId(s.clip_id);
                        setNeckHist([]);
                        setTrunkHist([]);
                        setFallHist([]);
                      }}
                      className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium ring-1 transition ${
                        active
                          ? isFall
                            ? "bg-rose-500/20 text-rose-100 ring-rose-500/50"
                            : "bg-emerald-500/20 text-emerald-100 ring-emerald-500/50"
                          : "bg-slate-950 text-slate-300 ring-slate-800 hover:bg-slate-800"
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${isFall ? "bg-rose-400" : "bg-emerald-400"}`}
                      />
                      {s.display_name}
                    </button>
                  );
                })}
              </div>

              {playback && (
                <div className="flex items-center gap-2 font-mono text-xs text-slate-300 tabular-nums">
                  <span>
                    Frame {urfdFrameIdx + 1}/{playback.n_frames}
                  </span>
                  <button
                    type="button"
                    onClick={() => setUrfdPlaying((v) => !v)}
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-cyan-500/20 px-3 py-1 text-cyan-200 ring-1 ring-cyan-500/40 hover:bg-cyan-500/30"
                  >
                    {urfdPlaying ? (
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {urfdPlaying ? "Pause" : "Play"}
                  </button>
                </div>
              )}
            </div>

            {playback && (
              <input
                type="range"
                aria-label="URFD frame scrubber"
                min={0}
                max={Math.max(0, playback.frames.length - 1)}
                value={urfdFrameIdx}
                onChange={(e) => {
                  setUrfdPlaying(false);
                  setUrfdFrameIdx(Number(e.target.value));
                }}
                className="h-2 w-full accent-cyan-400"
              />
            )}
          </div>
        )}
      </section>

      {/* Primary Monitoring Grid */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left: CCTV HUD Viewport + ROI Controls + Telemetry */}
        <div className="space-y-4 xl:col-span-7">
          <div className="space-y-2">
            <CctvViewport
              videoEl={videoElRef.current}
              hasLiveVideo={
                inputMode !== "URFD_BENCHMARK" &&
                (webcamActive || screenActive || Boolean(videoObjectUrl))
              }
              privacyMode={privacyMode}
              mirrored={inputMode === "WEBCAM" && mirrored}
              cameraName={selectedCamera?.name ?? "Edge Node"}
              fps={inputMode === "URFD_BENCHMARK" ? playback?.fps ?? 30 : liveFps}
              payloadBytes={inputMode === "URFD_BENCHMARK" ? 2448 : livePayloadBytes}
              delegate={inputMode === "URFD_BENCHMARK" ? null : activeDelegate}
              imageLandmarks17={inputMode === "URFD_BENCHMARK" ? null : liveImageLandmarks}
              replayPts17={inputMode === "URFD_BENCHMARK" ? activePts : null}
              bbox={inputMode === "URFD_BENCHMARK" ? null : liveBBox}
              strain={activeKin.joint_strain}
              rulaScore={activeKin.rula_score}
              predictedClass={activeClass}
              postFallAlert={activeAlert}
              roiPolygon={roiPolygon}
              roiBreach={roiBreach}
              roiEditMode={roiEditMode}
              onAddRoiPoint={(pt) => setRoiPolygon((prev) => [...prev, pt])}
              statusMessage={viewportStatusMsg}
            />

            {/* ROI Polygon Toolbar & Diagnostic Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-400">
                <span>
                  WASM:{" "}
                  <strong className="text-cyan-300">
                    {activeDelegate ?? (inputMode === "URFD_BENCHMARK" ? "Server Replay" : "Idle")}
                  </strong>
                </span>
                <span>·</span>
                <span>
                  Window Buffer:{" "}
                  <strong className="text-slate-200">{bufferCount}/45</strong>
                </span>
                {roiBreach && (
                  <span className="rounded bg-rose-500/20 px-2 py-0.5 font-semibold text-rose-300 ring-1 ring-rose-500/40">
                    ZONE BREACH
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRoiEditMode((v) => !v)}
                  aria-pressed={roiEditMode}
                  className={`inline-flex min-h-8 items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold ring-1 transition ${
                    roiEditMode
                      ? "bg-amber-500 text-slate-950 ring-amber-400"
                      : "bg-slate-950 text-slate-200 ring-slate-700 hover:bg-slate-800"
                  }`}
                >
                  <Eye className="h-3 w-3" aria-hidden="true" />
                  {roiEditMode ? "Finish ROI Edit" : "Draw ROI Zone"}
                </button>

                {roiPolygon.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setRoiPolygon([]);
                      setRoiBreach(false);
                    }}
                    className="inline-flex min-h-8 items-center gap-1 rounded-md bg-slate-950 px-2.5 py-1 text-[11px] text-slate-300 ring-1 ring-slate-700 hover:text-white"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" /> Clear ROI
                  </button>
                )}

                {selectedCameraId && (
                  <button
                    type="button"
                    onClick={() => void handleSaveRoi()}
                    disabled={roiSaving}
                    className="inline-flex min-h-8 items-center gap-1 rounded-md bg-cyan-500/15 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 ring-1 ring-cyan-500/40 hover:bg-cyan-500/25 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${roiSaving ? "animate-spin" : ""}`} aria-hidden="true" />
                    Save ROI
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => downloadTelemetryCsv(csvRows)}
                  disabled={csvRows.length === 0}
                  className="inline-flex min-h-8 items-center gap-1 rounded-md bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 ring-1 ring-emerald-500/40 hover:bg-emerald-500/25 disabled:opacity-40"
                >
                  <Download className="h-3 w-3" aria-hidden="true" />
                  Export CSV ({csvRows.length})
                </button>
              </div>
            </div>
          </div>

          <TelemetryChartsCard
            kinematics={activeKin}
            neckHistory={neckHist}
            trunkHistory={trunkHist}
            fallHistory={fallHist}
            fallThreshold={fallThreshold}
          />
        </div>

        {/* Right: Side-by-Side 3D Twin + Fall Classifier */}
        <div className="space-y-4 xl:col-span-5">
          <Avatar3DCanvas
            pts={activePts}
            strain={activeKin.joint_strain}
            boneEdges={playback?.bone_edges ?? DEFAULT_EDGES}
            fallAlert={activeAlert}
            fpsLabel={
              inputMode === "URFD_BENCHMARK"
                ? `${playback?.fps ?? 30} FPS Holdout`
                : `Live ${liveFps} FPS`
            }
            payloadBytes={inputMode === "URFD_BENCHMARK" ? 2448 : livePayloadBytes}
          />

          <FallClassifierCard
            predictedClass={activeClass}
            fallProb={activeProb}
            postFallAlert={activeAlert}
            inferenceMs={inputMode === "URFD_BENCHMARK" ? null : liveInfMs}
            threshold={fallThreshold}
          />

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2 text-xs">
            <div className="font-semibold uppercase tracking-wider text-slate-300">
              Active Joint Angles &amp; Ergonomics
            </div>
            <div className="grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums">
              <div className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2">
                <div className="text-[10px] text-slate-400">Upper Arm Angle</div>
                <div className="mt-0.5 font-semibold text-slate-100">
                  {activeKin.upper_arm_deg.toFixed(1)}°
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2">
                <div className="text-[10px] text-slate-400">Shoulder Asym</div>
                <div className="mt-0.5 font-semibold text-slate-100">
                  {activeKin.shoulder_asym_deg.toFixed(1)}°
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2">
                <div className="text-[10px] text-slate-400">Knee Flexion</div>
                <div className="mt-0.5 font-semibold text-slate-100">
                  {activeKin.knee_flexion_deg !== null
                    ? `${activeKin.knee_flexion_deg.toFixed(1)}°`
                    : "Occluded"}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2">
                <div className="text-[10px] text-slate-400">Privacy Mode</div>
                <div className="mt-0.5 truncate font-semibold text-emerald-300">
                  {privacyMode}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
