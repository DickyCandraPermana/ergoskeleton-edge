import type {
  AuditReport,
  InferWindowResponse,
  SampleClipSummary,
  SamplePlaybackResponse,
  SessionReportResponse,
} from "../types/ergoskeleton";

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? "";

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, init);
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`API ${res.status}: ${detail}`);
  }
  return res.json() as Promise<T>;
}

export function fetchAudit(): Promise<AuditReport> {
  return requestJson<AuditReport>("/api/v1/audit");
}

export function fetchSamples(): Promise<SampleClipSummary[]> {
  return requestJson<SampleClipSummary[]>("/api/v1/samples");
}

export function fetchSamplePlayback(clipId: string): Promise<SamplePlaybackResponse> {
  return requestJson<SamplePlaybackResponse>(`/api/v1/samples/${encodeURIComponent(clipId)}`);
}

export function inferWindow(frames: number[][][], vis?: number[]): Promise<InferWindowResponse> {
  return requestJson<InferWindowResponse>("/api/v1/infer-window", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ frames, vis: vis ?? null }),
  });
}

export function createSessionReport(payload: {
  workstation_mode: "RULA_DESK" | "REBA_FULLBODY";
  duration_sec: number;
  mean_neck_deg: number;
  mean_trunk_deg: number;
  mean_rula: number;
  high_risk_pct: number;
  fall_count: number;
}): Promise<SessionReportResponse> {
  return requestJson<SessionReportResponse>("/api/v1/sessions/report", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}
