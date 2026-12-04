import type {
  CameraSourceType,
  IncidentEventType,
  IncidentSeverity,
  IncidentStatus,
  PrivacyRenderMode,
  WebhookProvider,
} from "../types/ergoskeleton";

const SAMPLE_CLIP_NAMES: Record<string, string> = {
  "fall-16-cam0": "Sample: Hallway Slip",
  "fall-17-cam0": "Sample: Forward Trip",
  "fall-18-cam0": "Sample: Sideways Collapse",
  "fall-19-cam0": "Sample: Room Edge Fall",
  "adl-21-cam0": "Sample: Normal Walk",
  "adl-22-cam0": "Sample: Pick Up Object",
  "adl-23-cam0": "Sample: Sit in Chair",
  "adl-24-cam0": "Sample: Tie Shoes",
};

export function humanSampleName(clipId: string, trueLabel?: "fall" | "adl"): string {
  if (SAMPLE_CLIP_NAMES[clipId]) return SAMPLE_CLIP_NAMES[clipId];
  return trueLabel === "fall" ? "Sample: Fall Event" : "Sample: Daily Activity";
}

export function humanPrivacyMode(mode: PrivacyRenderMode): string {
  switch (mode) {
    case "PRIVACY_WIREFRAME":
      return "Skeleton Only";
    case "PRIVACY_SILHOUETTE":
      return "Privacy Blur";
    case "OPERATOR_LIVE":
      return "Local Video";
  }
}

export function humanPrivacyDescription(mode: PrivacyRenderMode): string {
  switch (mode) {
    case "PRIVACY_WIREFRAME":
      return "Raw video is hidden. Only an anonymous posture wireframe appears on screen.";
    case "PRIVACY_SILHOUETTE":
      return "The room outline stays softly visible while faces and personal details stay obscured.";
    case "OPERATOR_LIVE":
      return "Shows the local camera preview in your browser while sending zero video to the server.";
  }
}

export function humanSourceType(src: CameraSourceType): string {
  switch (src) {
    case "WEBCAM":
      return "Webcam";
    case "VIDEO_FILE":
      return "Video File";
    case "SCREEN_CAPTURE":
      return "Screen / CCTV Tab";
    case "EDGE_NODE":
      return "Edge Device API";
    case "URFD_BENCHMARK":
      return "Sample Clips";
  }
}

export function humanCameraStatus(status: "ONLINE" | "STANDBY" | "OFFLINE"): string {
  switch (status) {
    case "ONLINE":
      return "Monitoring";
    case "STANDBY":
      return "Standby";
    case "OFFLINE":
      return "Offline";
  }
}

export function humanIncidentStatus(status: IncidentStatus): string {
  switch (status) {
    case "OPEN":
      return "Needs Review";
    case "ACKNOWLEDGED":
      return "Acknowledged";
    case "RESOLVED":
      return "Resolved";
  }
}

export function humanEventType(eventType: IncidentEventType): string {
  switch (eventType) {
    case "FALL_DETECTED":
      return "Fall Detected";
    case "POSTURE_CRITICAL":
      return "High-Risk Posture";
    case "ZONE_BREACH":
      return "Danger Zone Entry";
  }
}

export function humanSeverity(severity: IncidentSeverity): string {
  return severity === "CRITICAL" ? "Urgent" : "Advisory";
}

export function humanActivityState(predictedClass: string, postFallAlert: boolean): string {
  if (postFallAlert || predictedClass === "FALL") return "Fall Detected";
  if (predictedClass === "BENDING") return "Forward Bend";
  if (predictedClass === "SQUAT_FAST") return "Quick Crouch";
  if (predictedClass === "POSTURE_STRAIN") return "High-Risk Posture";
  return "Normal Activity";
}

export function humanSensitivityLabel(threshold: number): "High" | "Balanced" | "Strict" {
  if (threshold <= 0.45) return "High";
  if (threshold >= 0.65) return "Strict";
  return "Balanced";
}

export function humanProviderName(provider: WebhookProvider): string {
  switch (provider) {
    case "TELEGRAM":
      return "Telegram";
    case "SLACK":
      return "Slack";
    case "DISCORD":
      return "Discord";
    case "GENERIC":
      return "Custom Webhook";
  }
}

export function humanPostureMode(mode: "RULA_DESK" | "REBA_FULLBODY", occluded: boolean): string {
  if (mode === "RULA_DESK" || occluded) {
    return "Seated Desk Mode";
  }
  return "Standing & Lifting Mode";
}

export function humanAlertNote(note: string): string {
  if (!note) return "";
  let cleaned = note
    .replace(/Simulated fall alert from URFD Holdout\s*[—-]\s*Fall #16/gi, "Alert drill using Hallway Slip sample")
    .replace(/Simulated fall alert from URFD Holdout\s*[—-]\s*Fall #17/gi, "Alert drill using Forward Trip sample")
    .replace(/Simulated fall alert from URFD Holdout\s*[—-]\s*Fall #18/gi, "Alert drill using Sideways Collapse sample")
    .replace(/Simulated fall alert from URFD Holdout\s*[—-]\s*Fall #19/gi, "Alert drill using Room Edge Fall sample")
    .replace(/Simulated fall alert from URFD Holdout\s*[—-]?\s*/gi, "Alert drill using ")
    .replace(/URFD Holdout/gi, "sample library")
    .replace(/\s*—\s*/g, ", ")
    .replace(/—/g, ", ")
    .replace(/\s+--\s+/g, ", ");
  return cleaned;
}
