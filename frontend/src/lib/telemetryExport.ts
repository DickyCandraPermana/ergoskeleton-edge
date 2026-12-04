export interface TelemetryCsvRow {
  timestamp: string;
  cameraName: string;
  privacyMode: string;
  predictedClass: string;
  fallProb: number;
  postFallAlert: boolean;
  roiBreach: boolean;
  neckDeg: number;
  trunkDeg: number;
  rulaScore: number;
  rebaScore: number | null;
  actionLevel: string;
}

function csvCell(val: string | number | boolean | null): string {
  const s = val === null ? "" : String(val);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function downloadTelemetryCsv(rows: TelemetryCsvRow[], filenamePrefix = "ergoskeleton-telemetry"): void {
  const headers = [
    "timestamp",
    "camera_name",
    "privacy_mode",
    "predicted_class",
    "fall_prob",
    "post_fall_alert",
    "roi_breach",
    "neck_flexion_deg",
    "trunk_flexion_deg",
    "rula_score",
    "reba_score",
    "action_level",
  ];

  const lines = [
    headers.join(","),
    ...rows.map((r) =>
      [
        r.timestamp,
        r.cameraName,
        r.privacyMode,
        r.predictedClass,
        r.fallProb.toFixed(4),
        r.postFallAlert,
        r.roiBreach,
        r.neckDeg.toFixed(2),
        r.trunkDeg.toFixed(2),
        r.rulaScore,
        r.rebaScore,
        r.actionLevel,
      ]
        .map(csvCell)
        .join(",")
    ),
  ];

  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${filenamePrefix}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
