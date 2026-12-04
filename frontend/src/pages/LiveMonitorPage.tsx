import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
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
  X,
} from "lucide-react";
import { Avatar3DCanvas } from "../components/Avatar3DCanvas";
import { CctvViewport } from "../components/CctvViewport";
import { FallClassifierCard } from "../components/FallClassifierCard";
import { TelemetryChartsCard } from "../components/TelemetryChartsCard";
import { useWorkspace } from "../context/WorkspaceContext";
import {
  fetchCameras,
  fetchIncidents,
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
  humanEventType,
  humanIncidentStatus,
  humanPostureMode,
  humanPrivacyDescription,
  humanPrivacyMode,
  humanSampleName,
  humanSensitivityLabel,
} from "../lib/labels";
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
  IncidentItem,
  InferWindowResponse,
  KinematicsSummary,
  PrivacyRenderMode,
  SampleClipSummary,
  SamplePlaybackResponse,
} from "../types/ergoskeleton";

type InputMode = "WEBCAM" | "VIDEO_FILE" | "SCREEN_CAPTURE" | "URFD_BENCHMARK";
type InspectorTab = "posture" | "view3d" | "events";

const CHECKLIST_DISMISSED_KEY = "siluet_checklist_dismissed";

const SENSITIVITY_PRESETS: { label: "High" | "Balanced" | "Strict"; value: number; hint: string }[] = [
  { label: "High", value: 0.4, hint: "40% · Best for bedrooms & senior care" },
  { label: "Balanced", value: 0.55, hint: "55% · Recommended everyday setting" },
  { label: "Strict", value: 0.7, hint: "70% · Reduces false alerts in active rooms" },
];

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
  action_level: "Safe posture",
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
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("posture");
  const [recentEvents, setRecentEvents] = useState<IncidentItem[]>([]);

  const [checklistDismissed, setChecklistDismissed] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem(CHECKLIST_DISMISSED_KEY) === "1";
    } catch {
      return false;
    }
  });

  // Danger Zone polygon state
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

  // Screen / CCTV tab capture
  const [screenActive, setScreenActive] = useState(false);

  // Sample Clips stream
  const [samples, setSamples] = useState<SampleClipSummary[]>([]);
  const [selectedClipId, setSelectedClipId] = useState<string>("");
  const [playback, setPlayback] = useState<SamplePlaybackResponse | null>(null);
  const [sampleFrameIdx, setSampleFrameIdx] = useState(0);
  const [samplePlaying, setSamplePlaying] = useState(true);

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

  const [neckHist, setNeckHist] = useState<number[]>([]);
  const [trunkHist, setTrunkHist] = useState<number[]>([]);
  const [fallHist, setFallHist] = useState<number[]>([]);
  const [csvRows, setCsvRows] = useState<TelemetryCsvRow[]>([]);

  const selectedCamera = cameras.find((c) => c.camera_id === selectedCameraId) ?? null;

  const loadRecentEvents = useCallback(async (camId?: string) => {
    try {
      const list = await fetchIncidents(camId ? { camera_id: camId } : undefined);
      setRecentEvents(list.slice(0, 8));
    } catch {
      // Ignore transient poll error
    }
  }, []);

  // Load initial cameras, workspace defaults, and sample clips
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
          setPrivacyMode(workspace?.default_privacy_mode ?? initialCam.privacy_mode);
          setFallThreshold(workspace?.default_fall_threshold ?? initialCam.fall_threshold);
          if (Array.isArray(initialCam.roi_polygon)) {
            setRoiPolygon(initialCam.roi_polygon as [number, number][]);
          }
          void loadRecentEvents(initialCam.camera_id);
        } else {
          if (workspace) {
            setPrivacyMode(workspace.default_privacy_mode);
            setFallThreshold(workspace.default_fall_threshold);
          }
          void loadRecentEvents();
        }

        const firstFall = clips.find((c) => c.true_label === "fall") ?? clips[0];
        if (firstFall) {
          setSelectedClipId(firstFall.clip_id);
        }
      })
      .catch((err) => setSourceError(err instanceof Error ? err.message : String(err)));
  }, [loadRecentEvents, searchParams, workspace]);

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

  useEffect(() => {
    if (!selectedClipId) return;
    fetchSamplePlayback(selectedClipId)
      .then((pb) => {
        setPlayback(pb);
        setSampleFrameIdx(0);
        setSamplePlaying(true);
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
    setLiveFps(0);
    setWebcamActive(false);
    setScreenActive(false);
    setVideoPlaying(false);
    setLiveImageLandmarks(null);
    setLiveBBox(null);
  }, []);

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
    void loadRecentEvents(camId);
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
          `Could not open your webcam (${msg}). Try Video File, Screen / CCTV Tab, or Sample Clips instead.`
        );
        setWebcamActive(false);
      }
    },
    [ensureLandmarker, refreshDevices, resetTelemetryHistory, resolution, selectedDeviceId, stopLiveMedia]
  );

  // Honor ?autostart=webcam or ?source=...
  const sourceHandledRef = useRef<string>("");
  useEffect(() => {
    const srcParam = searchParams.get("source");
    const autostart = searchParams.get("autostart");
    const key = `${srcParam ?? ""}|${autostart ?? ""}`;
    if (sourceHandledRef.current === key) return;
    sourceHandledRef.current = key;

    if (autostart === "webcam" || srcParam === "webcam") {
      void startWebcam();
    } else if (srcParam === "video") {
      stopLiveMedia();
      setInputMode("VIDEO_FILE");
    } else if (srcParam === "screen") {
      stopLiveMedia();
      setInputMode("SCREEN_CAPTURE");
    } else if (srcParam === "samples") {
      stopLiveMedia();
      setInputMode("URFD_BENCHMARK");
    }
  }, [searchParams, startWebcam, stopLiveMedia]);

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
        `Screen capture was cancelled or blocked (${msg}). Pick a browser tab or switch to another source.`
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
      setSourceError(`Could not open this video file (${msg}). Try an MP4 or WebM clip.`);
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

  // MediaPipe WASM inference loop for Webcam, Video File, and Screen Capture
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

                setNeckHist((h) => [...h.slice(-60), res.kinematics.neck_flexion_deg]);
                setTrunkHist((h) => [...h.slice(-60), res.kinematics.trunk_flexion_deg]);
                setFallHist((h) => [...h.slice(-60), res.fall_prob]);

                const camLabel = selectedCamera?.name ?? "Active Room";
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
                      `Siluet Safety Alert: ${camLabel}`,
                      `${breach ? "Danger zone entry" : "Fall detected"} (${Math.round(res.fall_prob * 100)}% confidence)`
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
                  void loadRecentEvents(selectedCameraId || undefined);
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
    loadRecentEvents,
    mirrored,
    privacyMode,
    refreshOpenIncidents,
    roiPolygon,
    selectedCamera?.name,
    selectedCameraId,
  ]);

  // Sample Clips playback loop
  useEffect(() => {
    if (inputMode !== "URFD_BENCHMARK" || !samplePlaying || !playback || playback.frames.length === 0) {
      return;
    }
    const ms = Math.max(25, Math.round(1000 / Math.max(10, playback.fps)));
    const id = setInterval(() => {
      setSampleFrameIdx((prev) => (prev + 1) % playback.frames.length);
    }, ms);
    return () => clearInterval(id);
  }, [inputMode, samplePlaying, playback]);

  // Sync Sample Clip telemetry + Danger Zone check + CSV buffer
  useEffect(() => {
    if (inputMode !== "URFD_BENCHMARK" || !playback || playback.frames.length === 0) return;
    const f = playback.frames[sampleFrameIdx];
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
        cameraName: selectedCamera?.name ?? humanSampleName(playback.clip_id, playback.true_label),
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
  }, [inputMode, playback, privacyMode, roiPolygon, selectedCamera?.name, sampleFrameIdx]);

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

  const dismissChecklist = () => {
    setChecklistDismissed(true);
    try {
      window.localStorage.setItem(CHECKLIST_DISMISSED_KEY, "1");
    } catch {
      // Ignore storage error
    }
  };

  const curSample =
    inputMode === "URFD_BENCHMARK" && playback ? playback.frames[sampleFrameIdx] : null;
  const activePts = inputMode === "URFD_BENCHMARK" ? curSample?.pts ?? [] : livePts;
  const activeKin =
    inputMode === "URFD_BENCHMARK" ? curSample?.kinematics ?? DEFAULT_KINEMATICS : liveKin;
  const activeProb = inputMode === "URFD_BENCHMARK" ? curSample?.fall_prob ?? 0 : liveProb;
  const activeClass =
    inputMode === "URFD_BENCHMARK" ? curSample?.predicted_class ?? "NORMAL" : liveClass;
  const activeAlert =
    inputMode === "URFD_BENCHMARK" ? curSample?.post_fall_alert ?? false : liveAlert;

  const viewportStatusMsg = wasmLoading
    ? "Preparing on-device posture engine..."
    : inputMode === "WEBCAM" && !webcamActive
      ? "Click Start Webcam to begin private room monitoring"
      : inputMode === "VIDEO_FILE" && !videoObjectUrl
        ? "Select or drop an MP4, WebM, or MOV video to check locally"
        : inputMode === "SCREEN_CAPTURE" && !screenActive
          ? "Click Share Screen / CCTV Tab to watch a browser camera feed"
          : null;

  const feedActive =
    isPixelPoseRunning || (inputMode === "URFD_BENCHMARK" && Boolean(playback));

  return (
    <div className="space-y-5">
      {/* Hidden <video> element used as on-device MediaPipe source in RAM */}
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

      {/* Dismissible Quick-Start Checklist */}
      {!checklistDismissed && (
        <section
          aria-label="Quick-start checklist"
          className="surface-card flex flex-wrap items-center justify-between gap-4 px-5 py-4"
        >
          <div className="space-y-2">
            <h2 className="font-display text-sm font-semibold text-[var(--ink)]">
              Quick-start checklist
            </h2>
            <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--ink-muted)]">
              <span className="inline-flex items-center gap-1.5 text-[var(--safe)] font-medium">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Pick a room and privacy shield
              </span>
              <span
                className={`inline-flex items-center gap-1.5 ${
                  feedActive ? "text-[var(--safe)] font-medium" : ""
                }`}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Connect a feed or play a sample clip
              </span>
              <Link
                to="/app/settings"
                className="inline-flex items-center gap-1.5 font-medium text-[var(--primary-text)] underline underline-offset-4 hover:opacity-80"
              >
                Test an alert channel or run an alert drill
              </Link>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissChecklist}
            aria-label="Dismiss quick-start checklist"
            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-ground)] px-3 py-1.5 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Dismiss
          </button>
        </section>
      )}

      {/* Page Heading & Room / Privacy Controls */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold text-[var(--ink)]">
            Live Safety Monitor
          </h1>
          <p className="text-sm text-[var(--ink-muted)]">
            Video stays inside your browser memory. Only anonymous posture coordinates are checked.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="monitor-camera-select"
              className="text-xs font-medium text-[var(--ink-muted)]"
            >
              Room
            </label>
            <select
              id="monitor-camera-select"
              value={selectedCameraId}
              onChange={(e) => handleCameraSelect(e.target.value)}
              className="min-h-10 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--ink)]"
            >
              {cameras.map((cam) => (
                <option key={cam.camera_id} value={cam.camera_id}>
                  {cam.name} {cam.location ? `(${cam.location})` : ""}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Live Logged Incident Banner */}
      {loggedIncidentBanner && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--alert)] bg-[var(--alert-soft)] px-4 py-3 text-xs text-[var(--ink)]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--alert-text)]" aria-hidden="true" />
            <span>
              Safety alert logged for <strong>{loggedIncidentBanner.cameraName}</strong> (
              {Math.round(loggedIncidentBanner.prob * 100)}% confidence).
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/app/incidents"
              className="rounded-lg bg-[var(--alert)] px-3 py-1.5 font-semibold text-white hover:opacity-90"
            >
              Review Alert
            </Link>
            <button
              type="button"
              onClick={() => setLoggedIncidentBanner(null)}
              className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-medium text-[var(--ink)] hover:bg-[var(--bg-inset)]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Error / Permission Denied Fallback Bar */}
      {sourceError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--caution)] bg-[var(--caution-soft)] px-4 py-3 text-xs text-[var(--ink)]"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--caution)]" aria-hidden="true" />
            <span>{sourceError}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => switchMode("VIDEO_FILE")}
              className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 font-medium text-[var(--ink)] hover:bg-[var(--bg-inset)]"
            >
              Use Video File
            </button>
            <button
              type="button"
              onClick={() => switchMode("SCREEN_CAPTURE")}
              className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 font-medium text-[var(--ink)] hover:bg-[var(--bg-inset)]"
            >
              Use Screen / CCTV Tab
            </button>
            <button
              type="button"
              onClick={() => switchMode("URFD_BENCHMARK")}
              className="rounded-lg bg-[var(--primary)] px-3 py-1.5 font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)]"
            >
              Play Sample Clips
            </button>
          </div>
        </div>
      )}

      {/* 4-Source Segmented Control & Privacy Shield Switcher */}
      <section className="surface-card space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Camera or video source"
            className="flex flex-wrap gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg-inset)] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={inputMode === "WEBCAM"}
              onClick={() => switchMode("WEBCAM")}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                inputMode === "WEBCAM"
                  ? "bg-[var(--primary)] text-[var(--primary-ink)]"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
              }`}
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              Webcam
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={inputMode === "VIDEO_FILE"}
              onClick={() => switchMode("VIDEO_FILE")}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                inputMode === "VIDEO_FILE"
                  ? "bg-[var(--primary)] text-[var(--primary-ink)]"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
              }`}
            >
              <Film className="h-3.5 w-3.5" aria-hidden="true" />
              Video File
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={inputMode === "SCREEN_CAPTURE"}
              onClick={() => switchMode("SCREEN_CAPTURE")}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                inputMode === "SCREEN_CAPTURE"
                  ? "bg-[var(--primary)] text-[var(--primary-ink)]"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
              }`}
            >
              <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
              Screen / CCTV Tab
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={inputMode === "URFD_BENCHMARK"}
              onClick={() => switchMode("URFD_BENCHMARK")}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                inputMode === "URFD_BENCHMARK"
                  ? "bg-[var(--primary)] text-[var(--primary-ink)]"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
              }`}
            >
              <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
              Sample Clips
            </button>
          </div>

          {/* 3 Privacy Shield Switcher */}
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Privacy shield">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)]">
              <Shield className="h-3.5 w-3.5 text-[var(--safe)]" aria-hidden="true" />
              Privacy Shield:
            </span>
            <div className="flex flex-wrap gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg-inset)] p-1">
              {(
                ["PRIVACY_WIREFRAME", "PRIVACY_SILHOUETTE", "OPERATOR_LIVE"] as PrivacyRenderMode[]
              ).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setPrivacyMode(mode)}
                  aria-pressed={privacyMode === mode}
                  className={`min-h-9 rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                    privacyMode === mode
                      ? "bg-[var(--bg-surface)] text-[var(--primary-text)] shadow-sm"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  {humanPrivacyMode(mode)}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Mode-Specific Controls */}
        {inputMode === "WEBCAM" && (
          <div className="flex flex-wrap items-end justify-between gap-3 border-t border-[var(--border)] pt-3.5">
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="webcam-device-select"
                  className="text-xs font-medium text-[var(--ink-muted)]"
                >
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
                  className="min-h-10 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--ink)]"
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
                <label
                  htmlFor="webcam-res-select"
                  className="text-xs font-medium text-[var(--ink-muted)]"
                >
                  Resolution
                </label>
                <select
                  id="webcam-res-select"
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value as "640x480" | "1280x720")}
                  className="min-h-10 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--ink)]"
                >
                  <option value="640x480">640x480 (Smooth)</option>
                  <option value="1280x720">1280x720 (HD)</option>
                </select>
              </div>

              <label className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-ground)] px-3 py-1.5 text-xs font-medium text-[var(--ink)]">
                <input
                  type="checkbox"
                  checked={mirrored}
                  onChange={(e) => setMirrored(e.target.checked)}
                  className="accent-[var(--primary)]"
                />
                Mirror Preview
              </label>
            </div>

            <div className="flex items-center gap-2">
              {webcamActive ? (
                <button
                  type="button"
                  onClick={stopLiveMedia}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--alert)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
                >
                  Stop Webcam
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startWebcam()}
                  disabled={wasmLoading}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)] disabled:opacity-60"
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
          <div className="space-y-3 border-t border-[var(--border)] pt-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label
                htmlFor="cctv-video-upload"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f) void handleVideoFileSelected(f);
                }}
                className="flex min-h-11 flex-1 items-center gap-3 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-ground)] px-4 py-2.5 text-xs text-[var(--ink-muted)] transition hover:border-[var(--primary)]"
              >
                <Upload className="h-4 w-4 shrink-0 text-[var(--primary-text)]" aria-hidden="true" />
                <span>
                  {videoFileName
                    ? `Loaded locally: ${videoFileName} (stays in your browser)`
                    : "Drop an MP4, WebM, or MOV video here, or click to choose a file"}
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
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 py-2 text-xs font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)]"
                  >
                    {videoPlaying ? (
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {videoPlaying ? "Pause" : "Play"}
                  </button>

                  <label className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-ground)] px-3 py-1.5 text-xs font-medium text-[var(--ink)]">
                    <input
                      type="checkbox"
                      checked={videoLoop}
                      onChange={(e) => {
                        setVideoLoop(e.target.checked);
                        if (videoElRef.current) videoElRef.current.loop = e.target.checked;
                      }}
                      className="accent-[var(--primary)]"
                    />
                    Loop
                  </label>
                </div>
              )}
            </div>

            {videoObjectUrl && (
              <div className="flex items-center gap-3 font-mono text-xs text-[var(--ink-muted)] tabular-nums">
                <span>{formatSeconds(videoCurrentTime)}</span>
                <input
                  type="range"
                  aria-label="Video playback position"
                  min={0}
                  max={Math.max(0.1, videoDuration)}
                  step={0.1}
                  value={videoCurrentTime}
                  onChange={(e) => {
                    const nextT = Number(e.target.value);
                    setVideoCurrentTime(nextT);
                    if (videoElRef.current) videoElRef.current.currentTime = nextT;
                  }}
                  className="h-2 flex-1 accent-[var(--primary)]"
                />
                <span>{formatSeconds(videoDuration)}</span>
              </div>
            )}
          </div>
        )}

        {inputMode === "SCREEN_CAPTURE" && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-3.5">
            <p className="text-xs text-[var(--ink-muted)]">
              Pick any browser tab or window playing a camera feed. Video stays strictly inside your
              browser memory.
            </p>
            <div className="flex items-center gap-2">
              {screenActive ? (
                <button
                  type="button"
                  onClick={stopLiveMedia}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--alert)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
                >
                  Stop Sharing
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startScreenCapture()}
                  disabled={wasmLoading}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)] disabled:opacity-60"
                >
                  {wasmLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Share Screen / CCTV Tab
                </button>
              )}
            </div>
          </div>
        )}

        {inputMode === "URFD_BENCHMARK" && (
          <div className="space-y-3 border-t border-[var(--border)] pt-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <label
                  htmlFor="sample-clip-select"
                  className="text-xs font-medium text-[var(--ink-muted)]"
                >
                  Choose Demo Clip
                </label>
                <select
                  id="sample-clip-select"
                  value={selectedClipId}
                  onChange={(e) => {
                    setSelectedClipId(e.target.value);
                    setNeckHist([]);
                    setTrunkHist([]);
                    setFallHist([]);
                  }}
                  className="min-h-10 min-w-[220px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink)]"
                >
                  {samples.map((s) => (
                    <option key={s.clip_id} value={s.clip_id}>
                      {humanSampleName(s.clip_id, s.true_label)} (
                      {s.true_label === "fall" ? "Fall example" : "Daily movement"})
                    </option>
                  ))}
                </select>
              </div>

              {playback && (
                <div className="flex items-center gap-2.5 font-mono text-xs text-[var(--ink-muted)] tabular-nums">
                  <span>
                    Frame {sampleFrameIdx + 1}/{playback.n_frames}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSamplePlaying((v) => !v)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-[var(--primary-soft)] px-3.5 py-1.5 font-sans text-xs font-semibold text-[var(--primary-text)] hover:opacity-90"
                  >
                    {samplePlaying ? (
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {samplePlaying ? "Pause" : "Play"}
                  </button>
                </div>
              )}
            </div>

            {playback && (
              <input
                type="range"
                aria-label="Sample clip frame scrubber"
                min={0}
                max={Math.max(0, playback.frames.length - 1)}
                value={sampleFrameIdx}
                onChange={(e) => {
                  setSamplePlaying(false);
                  setSampleFrameIdx(Number(e.target.value));
                }}
                className="h-2 w-full accent-[var(--primary)]"
              />
            )}
          </div>
        )}
      </section>

      {/* Primary Monitoring Grid */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left: Obsidian Safety Viewport & Danger Zone Controls */}
        <div className="space-y-4 xl:col-span-7">
          <div className="space-y-2.5">
            <CctvViewport
              videoEl={videoElRef.current}
              hasLiveVideo={
                inputMode !== "URFD_BENCHMARK" &&
                (webcamActive || screenActive || Boolean(videoObjectUrl))
              }
              privacyMode={privacyMode}
              mirrored={inputMode === "WEBCAM" && mirrored}
              cameraName={selectedCamera?.name ?? "Active Room"}
              fps={inputMode === "URFD_BENCHMARK" ? playback?.fps ?? 30 : liveFps}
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

            {/* Danger Zone & Privacy Summary Strip */}
            <div className="surface-card flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-[var(--ink-muted)]">
                <span className="font-medium text-[var(--ink)]">
                  {humanPrivacyMode(privacyMode)}:
                </span>
                <span>{humanPrivacyDescription(privacyMode)}</span>
                {roiBreach && (
                  <span className="rounded-full bg-[var(--alert-soft)] px-2.5 py-0.5 font-semibold text-[var(--alert-text)]">
                    Danger Zone Entry
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRoiEditMode((v) => !v)}
                  aria-pressed={roiEditMode}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    roiEditMode
                      ? "border-[var(--caution)] bg-[var(--caution-soft)] text-[var(--caution)]"
                      : "border-[var(--border)] bg-[var(--bg-ground)] text-[var(--ink)] hover:bg-[var(--bg-inset)]"
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  {roiEditMode ? "Done Drawing" : "Danger Zone"}
                </button>

                {roiPolygon.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setRoiPolygon([]);
                      setRoiBreach(false);
                    }}
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-ground)] px-3 py-1.5 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Clear
                  </button>
                )}

                {selectedCameraId && (
                  <button
                    type="button"
                    onClick={() => void handleSaveRoi()}
                    disabled={roiSaving}
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[var(--primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--primary-text)] hover:opacity-90 disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${roiSaving ? "animate-spin" : ""}`}
                      aria-hidden="true"
                    />
                    Save Zone
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Actionable Safety Card, Sensitivity Presets, Tabbed Inspector */}
        <div className="space-y-4 xl:col-span-5">
          <FallClassifierCard
            predictedClass={activeClass}
            fallProb={activeProb}
            postFallAlert={activeAlert}
            threshold={fallThreshold}
          />

          {/* Alert Sensitivity Presets */}
          <div className="surface-card space-y-3 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-sm font-semibold text-[var(--ink)]">
                Alert Sensitivity
              </span>
              <span className="text-xs font-medium text-[var(--primary-text)] tabular-nums">
                {humanSensitivityLabel(fallThreshold)} ({Math.round(fallThreshold * 100)}%)
              </span>
            </div>

            <div
              role="group"
              aria-label="Alert sensitivity presets"
              className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg-inset)] p-1"
            >
              {SENSITIVITY_PRESETS.map((preset) => {
                const active = humanSensitivityLabel(fallThreshold) === preset.label;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setFallThreshold(preset.value)}
                    aria-pressed={active}
                    className={`min-h-9 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? "bg-[var(--bg-surface)] text-[var(--primary-text)] shadow-sm"
                        : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <p className="text-xs text-[var(--ink-muted)]">
              {SENSITIVITY_PRESETS.find((p) => p.label === humanSensitivityLabel(fallThreshold))?.hint}
            </p>
          </div>

          {/* Tabbed Inspector */}
          <div className="surface-card space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Safety inspector views"
                className="flex flex-wrap gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg-inset)] p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={inspectorTab === "posture"}
                  onClick={() => setInspectorTab("posture")}
                  className={`min-h-9 rounded-lg px-3 py-1 text-xs font-semibold ${
                    inspectorTab === "posture"
                      ? "bg-[var(--bg-surface)] text-[var(--primary-text)] shadow-sm"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  Posture Health
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={inspectorTab === "view3d"}
                  onClick={() => setInspectorTab("view3d")}
                  className={`min-h-9 rounded-lg px-3 py-1 text-xs font-semibold ${
                    inspectorTab === "view3d"
                      ? "bg-[var(--bg-surface)] text-[var(--primary-text)] shadow-sm"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  3D View
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={inspectorTab === "events"}
                  onClick={() => setInspectorTab("events")}
                  className={`min-h-9 rounded-lg px-3 py-1 text-xs font-semibold ${
                    inspectorTab === "events"
                      ? "bg-[var(--bg-surface)] text-[var(--primary-text)] shadow-sm"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  Recent Events
                </button>
              </div>

              <button
                type="button"
                onClick={() => downloadTelemetryCsv(csvRows, "siluet-posture-log")}
                disabled={csvRows.length === 0}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-ground)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--bg-inset)] disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export CSV ({csvRows.length})
              </button>
            </div>

            {inspectorTab === "posture" && (
              <div className="space-y-4">
                <TelemetryChartsCard
                  kinematics={activeKin}
                  neckHistory={neckHist}
                  trunkHistory={trunkHist}
                  fallHistory={fallHist}
                  fallThreshold={fallThreshold}
                />

                <div className="grid grid-cols-2 gap-2.5 text-xs tabular-nums">
                  <div className="inset-panel px-3 py-2.5">
                    <div className="text-[11px] text-[var(--ink-muted)]">Upper Arm Angle</div>
                    <div className="mt-0.5 font-mono font-semibold text-[var(--ink)]">
                      {activeKin.upper_arm_deg.toFixed(1)}°
                    </div>
                  </div>
                  <div className="inset-panel px-3 py-2.5">
                    <div className="text-[11px] text-[var(--ink-muted)]">Shoulder Balance</div>
                    <div className="mt-0.5 font-mono font-semibold text-[var(--ink)]">
                      {activeKin.shoulder_asym_deg.toFixed(1)}°
                    </div>
                  </div>
                  <div className="inset-panel px-3 py-2.5">
                    <div className="text-[11px] text-[var(--ink-muted)]">Knee Bend</div>
                    <div className="mt-0.5 font-mono font-semibold text-[var(--ink)]">
                      {activeKin.knee_flexion_deg !== null
                        ? `${activeKin.knee_flexion_deg.toFixed(1)}°`
                        : "Hidden by desk"}
                    </div>
                  </div>
                  <div className="inset-panel px-3 py-2.5">
                    <div className="text-[11px] text-[var(--ink-muted)]">Assessment Mode</div>
                    <div className="mt-0.5 truncate font-semibold text-[var(--primary-text)]">
                      {humanPostureMode(
                        activeKin.active_mode,
                        activeKin.occlusion_fallback_triggered
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {inspectorTab === "view3d" && (
              <Avatar3DCanvas
                pts={activePts}
                strain={activeKin.joint_strain}
                boneEdges={playback?.bone_edges ?? DEFAULT_EDGES}
                fallAlert={activeAlert}
                fpsLabel={
                  inputMode === "URFD_BENCHMARK"
                    ? `${playback?.fps ?? 30} FPS sample`
                    : `Live ${liveFps} FPS`
                }
                heightClass="h-[300px]"
              />
            )}

            {inspectorTab === "events" && (
              <div className="space-y-3">
                {recentEvents.length === 0 ? (
                  <div className="inset-panel p-6 text-center space-y-2">
                    <p className="text-sm font-medium text-[var(--ink)]">
                      No safety events recorded for this room yet
                    </p>
                    <p className="text-xs text-[var(--ink-muted)]">
                      Confirmed falls or danger-zone entries will appear here automatically.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--bg-ground)]">
                    {recentEvents.map((ev) => (
                      <div
                        key={ev.incident_id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-[var(--ink)]">
                            {humanEventType(ev.event_type)} · {ev.camera_name}
                          </div>
                          <div className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                            {new Date(ev.created_at).toLocaleString()} ·{" "}
                            {Math.round(ev.fall_prob * 100)}% confidence
                          </div>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            ev.status === "OPEN"
                              ? "bg-[var(--alert-soft)] text-[var(--alert-text)]"
                              : ev.status === "ACKNOWLEDGED"
                                ? "bg-[var(--caution-soft)] text-[var(--caution)]"
                                : "bg-[var(--safe-soft)] text-[var(--safe)]"
                          }`}
                        >
                          {humanIncidentStatus(ev.status)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex justify-end">
                  <Link
                    to="/app/incidents"
                    className="text-xs font-semibold text-[var(--primary-text)] hover:underline"
                  >
                    Open full safety log
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
