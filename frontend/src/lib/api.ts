import type {
  AnalyticsOverview,
  AuditReport,
  CameraCreatePayload,
  CameraNode,
  CameraUpdatePayload,
  HealthResponse,
  IncidentItem,
  IncidentSeverity,
  IncidentStatus,
  InferWindowRequest,
  InferWindowResponse,
  SampleClipSummary,
  SamplePlaybackResponse,
  SessionReportRequest,
  SessionReportResponse,
  SessionSummaryItem,
  WebhookCreatePayload,
  WebhookItem,
  WebhookLogItem,
  WebhookUpdatePayload,
  WorkspaceSettings,
  WorkspaceSettingsUpdatePayload,
} from "../types/ergoskeleton";

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? "";

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, init);
  if (!res.ok) {
    const raw = await res.text();
    let msg = raw;
    try {
      const parsed = JSON.parse(raw) as { detail?: string | { msg?: string }[] };
      if (typeof parsed.detail === "string") {
        msg = parsed.detail;
      } else if (Array.isArray(parsed.detail) && parsed.detail[0]?.msg) {
        msg = parsed.detail.map((d) => d.msg).join("; ");
      }
    } catch {
      // Keep raw text when response is not JSON
    }
    throw new Error(msg || `HTTP ${res.status}`);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

export function fetchHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/api/v1/health");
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

export function inferWindow(payload: InferWindowRequest): Promise<InferWindowResponse> {
  return requestJson<InferWindowResponse>("/api/v1/infer-window", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

// Sessions & K3 Reports
export function fetchSessions(): Promise<SessionSummaryItem[]> {
  return requestJson<SessionSummaryItem[]>("/api/v1/sessions");
}

export function createSessionReport(payload: SessionReportRequest): Promise<SessionReportResponse> {
  return requestJson<SessionReportResponse>("/api/v1/sessions/report", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

// Cameras
export function fetchCameras(): Promise<CameraNode[]> {
  return requestJson<CameraNode[]>("/api/v1/cameras");
}

export function createCamera(payload: CameraCreatePayload): Promise<CameraNode> {
  return requestJson<CameraNode>("/api/v1/cameras", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function updateCamera(cameraId: string, payload: CameraUpdatePayload): Promise<CameraNode> {
  return requestJson<CameraNode>(`/api/v1/cameras/${encodeURIComponent(cameraId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function deleteCamera(cameraId: string): Promise<void> {
  return requestJson<void>(`/api/v1/cameras/${encodeURIComponent(cameraId)}`, {
    method: "DELETE",
  });
}

export function sendCameraHeartbeat(
  cameraId: string,
  status: "ONLINE" | "STANDBY" | "OFFLINE" = "ONLINE"
): Promise<CameraNode> {
  return requestJson<CameraNode>(`/api/v1/cameras/${encodeURIComponent(cameraId)}/heartbeat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status, increment_inferences: 0 }),
  });
}

// Incidents
export function fetchIncidents(params?: {
  status?: IncidentStatus | "ALL";
  severity?: IncidentSeverity | "ALL";
  camera_id?: string;
}): Promise<IncidentItem[]> {
  const qs = new URLSearchParams();
  if (params?.status && params.status !== "ALL") qs.set("status", params.status);
  if (params?.severity && params.severity !== "ALL") qs.set("severity", params.severity);
  if (params?.camera_id) qs.set("camera_id", params.camera_id);
  const query = qs.toString();
  return requestJson<IncidentItem[]>(`/api/v1/incidents${query ? `?${query}` : ""}`);
}

export function updateIncident(
  incidentId: string,
  payload: { status?: IncidentStatus; notes?: string }
): Promise<IncidentItem> {
  return requestJson<IncidentItem>(`/api/v1/incidents/${encodeURIComponent(incidentId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function deleteIncident(incidentId: string): Promise<void> {
  return requestJson<void>(`/api/v1/incidents/${encodeURIComponent(incidentId)}`, {
    method: "DELETE",
  });
}

export function simulateFallIncident(cameraId?: string): Promise<IncidentItem> {
  return requestJson<IncidentItem>("/api/v1/incidents/simulate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ camera_id: cameraId ?? null }),
  });
}

export function getIncidentsExportCsvUrl(): string {
  return `${API_BASE}/api/v1/incidents/export.csv`;
}

// Webhooks
export function fetchWebhooks(): Promise<WebhookItem[]> {
  return requestJson<WebhookItem[]>("/api/v1/webhooks");
}

export function createWebhook(payload: WebhookCreatePayload): Promise<WebhookItem> {
  return requestJson<WebhookItem>("/api/v1/webhooks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function updateWebhook(webhookId: string, payload: WebhookUpdatePayload): Promise<WebhookItem> {
  return requestJson<WebhookItem>(`/api/v1/webhooks/${encodeURIComponent(webhookId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function deleteWebhook(webhookId: string): Promise<void> {
  return requestJson<void>(`/api/v1/webhooks/${encodeURIComponent(webhookId)}`, {
    method: "DELETE",
  });
}

export function testWebhook(webhookId: string): Promise<WebhookLogItem> {
  return requestJson<WebhookLogItem>(`/api/v1/webhooks/${encodeURIComponent(webhookId)}/test`, {
    method: "POST",
  });
}

export function fetchWebhookLogs(): Promise<WebhookLogItem[]> {
  return requestJson<WebhookLogItem[]>("/api/v1/webhooks/logs");
}

// Analytics & Workspace
export function fetchAnalyticsOverview(): Promise<AnalyticsOverview> {
  return requestJson<AnalyticsOverview>("/api/v1/analytics/overview");
}

export function fetchWorkspaceSettings(): Promise<WorkspaceSettings> {
  return requestJson<WorkspaceSettings>("/api/v1/workspace");
}

export function updateWorkspaceSettings(
  payload: WorkspaceSettingsUpdatePayload
): Promise<WorkspaceSettings> {
  return requestJson<WorkspaceSettings>("/api/v1/workspace", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function rotateWorkspaceApiKey(): Promise<WorkspaceSettings> {
  return requestJson<WorkspaceSettings>("/api/v1/workspace/rotate-key", {
    method: "POST",
  });
}
