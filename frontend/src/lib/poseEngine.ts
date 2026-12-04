import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";

export const MEDIAPIPE_WASM_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm";

export const POSE_LANDMARKER_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

// 17-joint topology matching backend & ST-GCN ONNX training
export const JOINTS_17 = [0, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30] as const;

export const BONE_EDGES_17: [number, number][] = [
  [0, 1], [0, 2], [1, 3], [2, 4], [3, 4],
  [3, 5], [5, 7], [4, 6], [6, 8],
  [3, 9], [4, 10], [9, 10],
  [9, 11], [11, 13], [13, 15],
  [10, 12], [12, 14], [14, 16],
];

export interface NormalizedBBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface PoseExtractionResult {
  pts17: number[][];
  vis17: number[];
  imageLandmarks17: [number, number][];
  bbox: NormalizedBBox;
  anchorPoint: [number, number];
}

export function normalizePts17(raw: number[][]): number[][] {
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
  const torso =
    Math.hypot(midSh[0] - midHip[0], midSh[1] - midHip[1], midSh[2] - midHip[2]) + 1e-5;
  return raw.map((p) => [
    (p[0] - midHip[0]) / torso,
    (p[1] - midHip[1]) / torso,
    (p[2] - midHip[2]) / torso,
  ]);
}

export async function createPoseLandmarkerForDelegate(
  delegate: "GPU" | "CPU"
): Promise<PoseLandmarker> {
  const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
  return PoseLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: POSE_LANDMARKER_MODEL_URL,
      delegate,
    },
    runningMode: "VIDEO",
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
    outputSegmentationMasks: false,
  });
}

export async function createPoseLandmarkerWithFallback(): Promise<{
  landmarker: PoseLandmarker;
  delegate: "GPU" | "CPU";
}> {
  try {
    const landmarker = await createPoseLandmarkerForDelegate("GPU");
    return { landmarker, delegate: "GPU" };
  } catch {
    const landmarker = await createPoseLandmarkerForDelegate("CPU");
    return { landmarker, delegate: "CPU" };
  }
}

export class MonotonicTimestampTracker {
  private lastMs = 0;

  next(): number {
    const now = Math.floor(performance.now());
    const nextTs = now > this.lastMs ? now : this.lastMs + 1;
    this.lastMs = nextTs;
    return nextTs;
  }

  reset(): void {
    this.lastMs = Math.max(this.lastMs + 1, Math.floor(performance.now()));
  }
}

export function extractPoseFromVideoFrame(
  landmarker: PoseLandmarker,
  video: HTMLVideoElement,
  timestampMs: number,
  mirrored = false
): PoseExtractionResult | null {
  if (
    video.readyState < 2 ||
    video.videoWidth === 0 ||
    video.videoHeight === 0 ||
    video.paused ||
    video.ended
  ) {
    return null;
  }

  const res = landmarker.detectForVideo(video, timestampMs);
  if (!res.worldLandmarks || res.worldLandmarks.length === 0) {
    return null;
  }

  const world = res.worldLandmarks[0];
  const img = res.landmarks?.[0];

  const rawWorld17 = JOINTS_17.map((j) => [world[j].x, world[j].y, world[j].z]);
  const pts17 = normalizePts17(rawWorld17);
  const vis17 = JOINTS_17.map((j) => world[j].visibility ?? img?.[j]?.visibility ?? 1.0);

  const imageLandmarks17: [number, number][] = JOINTS_17.map((j, idx) => {
    if (img && img[j]) {
      const x = mirrored ? 1 - img[j].x : img[j].x;
      return [Math.max(0, Math.min(1, x)), Math.max(0, Math.min(1, img[j].y))];
    }
    const fallbackX = 0.5 + pts17[idx][0] * 0.16;
    const fallbackY = 0.5 + pts17[idx][1] * 0.25;
    return [Math.max(0, Math.min(1, fallbackX)), Math.max(0, Math.min(1, fallbackY))];
  });

  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;
  for (let i = 0; i < imageLandmarks17.length; i++) {
    const [x, y] = imageLandmarks17[i];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }

  const padX = 0.04;
  const padY = 0.05;
  const bbox: NormalizedBBox = {
    minX: Math.max(0, minX - padX),
    minY: Math.max(0, minY - padY),
    maxX: Math.min(1, maxX + padX),
    maxY: Math.min(1, maxY + padY),
  };

  const anchorPoint: [number, number] = [
    0.5 * (imageLandmarks17[9][0] + imageLandmarks17[10][0]),
    0.5 * (imageLandmarks17[9][1] + imageLandmarks17[10][1]),
  ];

  return {
    pts17,
    vis17,
    imageLandmarks17,
    bbox,
    anchorPoint,
  };
}

export function isPointInPolygon(point: [number, number], polygon: [number, number][]): boolean {
  if (polygon.length < 3) return false;
  const [px, py] = point;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}
