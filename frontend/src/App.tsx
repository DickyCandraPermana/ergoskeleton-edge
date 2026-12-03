import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Camera,
  FileText,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { AuditSummaryCard } from "./components/AuditSummaryCard";
import { Avatar3DCanvas } from "./components/Avatar3DCanvas";
import { FallClassifierCard } from "./components/FallClassifierCard";
import { LiveWebcamController } from "./components/LiveWebcamController";
import { TelemetryChartsCard } from "./components/TelemetryChartsCard";
import {
  createSessionReport,
  fetchAudit,
  fetchSamplePlayback,
  fetchSamples,
} from "./lib/api";
import type {
  AuditReport,
  InferWindowResponse,
  KinematicsSummary,
  SampleClipSummary,
  SamplePlaybackResponse,
  SessionReportResponse,
} from "./types/ergoskeleton";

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
  action_level: "Aman",
  joint_strain: new Array(17).fill(0),
};

const DEFAULT_EDGES = [
  [0, 1], [0, 2], [1, 3], [2, 4], [3, 4], [3, 5], [5, 7], [4, 6], [6, 8],
  [3, 9], [4, 10], [9, 10], [9, 11], [11, 13], [13, 15], [10, 12], [12, 14], [14, 16],
];

export function App() {
  const [audit, setAudit] = useState<AuditReport | null>(null);
  const [samples, setSamples] = useState<SampleClipSummary[]>([]);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [playback, setPlayback] = useState<SamplePlaybackResponse | null>(null);

  const [frameIdx, setFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [webcamActive, setWebcamActive] = useState(false);

  const [livePts, setLivePts] = useState<number[][]>([]);
  const [liveKin, setLiveKin] = useState<KinematicsSummary>(DEFAULT_KINEMATICS);
  const [liveProb, setLiveProb] = useState(0);
  const [liveClass, setLiveClass] = useState("NORMAL");
  const [liveAlert, setLiveAlert] = useState(false);
  const [liveInfMs, setLiveInfMs] = useState<number | null>(null);
  const [livePayloadBytes, setLivePayloadBytes] = useState(2448);

  const [neckHist, setNeckHist] = useState<number[]>([]);
  const [trunkHist, setTrunkHist] = useState<number[]>([]);
  const [fallHist, setFallHist] = useState<number[]>([]);

  const [report, setReport] = useState<SessionReportResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadClip = useCallback(async (clipId: string) => {
    setErrorMsg(null);
    setWebcamActive(false);
    setSelectedClipId(clipId);
    try {
      const pb = await fetchSamplePlayback(clipId);
      setPlayback(pb);
      setFrameIdx(0);
      setPlaying(true);
      setNeckHist([]);
      setTrunkHist([]);
      setFallHist([]);
    } catch (err) {
      setErrorMsg(String(err));
    }
  }, []);

  useEffect(() => {
    Promise.all([fetchAudit(), fetchSamples()])
      .then(([a, s]) => {
        setAudit(a);
        setSamples(s);
        if (s.length > 0) {
          const firstFall = s.find((x) => x.true_label === "fall") ?? s[0];
          loadClip(firstFall.clip_id);
        }
      })
      .catch((err) => setErrorMsg(String(err)));
  }, [loadClip]);

  // Playback timer for URFD holdout clips
  useEffect(() => {
    if (webcamActive || !playing || !playback || playback.frames.length === 0) return;
    const ms = Math.max(25, Math.round(1000 / Math.max(10, playback.fps)));
    const id = setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % playback.frames.length);
    }, ms);
    return () => clearInterval(id);
  }, [webcamActive, playing, playback]);

  // Sync history when frameIdx changes during replay
  useEffect(() => {
    if (webcamActive || !playback || playback.frames.length === 0) return;
    const f = playback.frames[frameIdx];
    if (!f) return;
    setNeckHist((h) => [...h.slice(-60), f.kinematics.neck_flexion_deg]);
    setTrunkHist((h) => [...h.slice(-60), f.kinematics.trunk_flexion_deg]);
    setFallHist((h) => [...h.slice(-60), f.fall_prob]);
  }, [frameIdx, webcamActive, playback]);

  const handleWebcamFrame = useCallback((pts17: number[][], res: InferWindowResponse) => {
    setLivePts(pts17);
    setLiveKin(res.kinematics);
    setLiveProb(res.fall_prob);
    setLiveClass(res.predicted_class);
    setLiveAlert(res.post_fall_alert);
    setLiveInfMs(res.inference_ms);
    setLivePayloadBytes(res.payload_bytes);
    setNeckHist((h) => [...h.slice(-60), res.kinematics.neck_flexion_deg]);
    setTrunkHist((h) => [...h.slice(-60), res.kinematics.trunk_flexion_deg]);
    setFallHist((h) => [...h.slice(-60), res.fall_prob]);
  }, []);

  const curFrame = !webcamActive && playback ? playback.frames[frameIdx] : null;
  const activePts = webcamActive ? livePts : curFrame?.pts ?? [];
  const activeKin = webcamActive ? liveKin : curFrame?.kinematics ?? DEFAULT_KINEMATICS;
  const activeProb = webcamActive ? liveProb : curFrame?.fall_prob ?? 0;
  const activeClass = webcamActive ? liveClass : curFrame?.predicted_class ?? "NORMAL";
  const activeAlert = webcamActive ? liveAlert : curFrame?.post_fall_alert ?? false;

  const handleGenerateReport = async () => {
    const meanNeck = neckHist.length ? neckHist.reduce((a, b) => a + b, 0) / neckHist.length : 12.0;
    const meanTrunk = trunkHist.length ? trunkHist.reduce((a, b) => a + b, 0) / trunkHist.length : 14.0;
    const highRiskPct = neckHist.length
      ? (neckHist.filter((n, idx) => n > 20 || (trunkHist[idx] ?? 0) > 25).length / neckHist.length) * 100
      : 10.0;
    const res = await createSessionReport({
      workstation_mode: activeKin.active_mode,
      duration_sec: Math.max(10, neckHist.length * 0.2),
      mean_neck_deg: meanNeck,
      mean_trunk_deg: meanTrunk,
      mean_rula: activeKin.rula_score,
      high_risk_pct: highRiskPct,
      fall_count: activeAlert ? 1 : 0,
    });
    setReport(res);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/90 bg-slate-950/90 px-4 py-3 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/30">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold tracking-tight text-white">ErgoSkeleton</span>
              <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300 ring-1 ring-emerald-500/40">
                <ShieldCheck className="h-3 w-3" /> RAW FRAMES: DISCARDED (0 BYTE STORED)
              </span>
              {audit && (
                <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300 ring-1 ring-cyan-500/30">
                  AUDIT: {audit.verdict}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              3D Pose Skeleton Graph · RULA/REBA Kinematics · Lightweight ST-GCN ONNX
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setWebcamActive((v) => !v);
              setNeckHist([]);
              setTrunkHist([]);
              setFallHist([]);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ring-1 transition cursor-pointer ${
              webcamActive
                ? "bg-emerald-500/20 text-emerald-200 ring-emerald-500/40"
                : "bg-slate-900 text-slate-200 ring-slate-700 hover:bg-slate-800"
            }`}
          >
            <Camera className="h-3.5 w-3.5 text-emerald-400" />
            {webcamActive ? "Mode Webcam Live" : "Aktifkan Webcam Edge"}
          </button>

          <button
            onClick={handleGenerateReport}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500/20 px-3 py-1.5 text-xs font-semibold text-indigo-200 ring-1 ring-indigo-500/40 hover:bg-indigo-500/30 cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5" /> Laporan K3
          </button>
        </div>
      </header>

      {errorMsg && (
        <div className="flex items-center gap-2 border-b border-rose-800 bg-rose-950/90 px-4 py-2 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      <main className="mx-auto max-w-7xl space-y-4 p-4">
        <LiveWebcamController
          active={webcamActive}
          onStop={() => setWebcamActive(false)}
          onFrameResult={handleWebcamFrame}
          onError={(m) => setErrorMsg(m)}
        />

        {/* URFD Holdout Sample Selector */}
        {!webcamActive && (
          <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                URFD Unseen Holdout Clips (3D Anonymized Skeleton Replay)
              </span>
              {playback && (
                <div className="flex items-center gap-2 font-mono text-[11px] text-slate-300">
                  <span>
                    Frame {frameIdx + 1}/{playback.n_frames}
                  </span>
                  <button
                    onClick={() => setPlaying((v) => !v)}
                    className="inline-flex items-center gap-1 rounded bg-cyan-500/20 px-2.5 py-1 text-cyan-200 ring-1 ring-cyan-500/40 cursor-pointer"
                  >
                    {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                    {playing ? "Pause" : "Play"}
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {samples.map((s) => {
                const active = s.clip_id === selectedClipId;
                const isFall = s.true_label === "fall";
                return (
                  <button
                    key={s.clip_id}
                    onClick={() => loadClip(s.clip_id)}
                    className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium ring-1 transition cursor-pointer ${
                      active
                        ? isFall
                          ? "bg-rose-500/20 text-rose-100 ring-rose-500/50"
                          : "bg-emerald-500/20 text-emerald-100 ring-emerald-500/50"
                        : "bg-slate-950 text-slate-300 ring-slate-800 hover:bg-slate-900"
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
          </section>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <Avatar3DCanvas
              pts={activePts}
              strain={activeKin.joint_strain}
              boneEdges={playback?.bone_edges ?? DEFAULT_EDGES}
              fallAlert={activeAlert}
              fpsLabel={webcamActive ? "Live Edge 30 FPS" : `${playback?.fps ?? 30} FPS Replay`}
              payloadBytes={webcamActive ? livePayloadBytes : 2448}
            />
            <TelemetryChartsCard
              kinematics={activeKin}
              neckHistory={neckHist}
              trunkHistory={trunkHist}
              fallHistory={fallHist}
            />
          </div>

          <div className="space-y-4 lg:col-span-5">
            <FallClassifierCard
              predictedClass={activeClass}
              fallProb={activeProb}
              postFallAlert={activeAlert}
              inferenceMs={webcamActive ? liveInfMs : audit?.vps_suitability.cpu_median_ms ?? null}
            />
            {audit && <AuditSummaryCard audit={audit} />}
          </div>
        </div>
      </main>

      {report && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">Laporan Sesi Ergonomi K3 ({report.session_id})</h3>
                <p className="text-xs text-slate-400">
                  Mode: {report.workstation_mode} · Grade: <strong className="text-amber-300">{report.overall_grade}</strong>
                </p>
              </div>
              <button onClick={() => setReport(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="space-y-2 text-xs text-slate-200">
              {report.recommendations.map((rec, i) => (
                <li key={i} className="rounded-lg bg-slate-950/80 p-2.5 border border-slate-800">
                  {rec}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
