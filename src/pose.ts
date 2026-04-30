import {
  FilesetResolver,
  PoseLandmarker,
  type PoseLandmarkerResult,
} from "@mediapipe/tasks-vision";

export type Landmark = {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
  presence?: number;
};

export const POSE_CONNECTIONS: Array<[number, number]> = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
  [27, 29],
  [29, 31],
  [28, 30],
  [30, 32],
  [15, 17],
  [16, 18],
  [15, 19],
  [16, 20],
];

const TASKS_VERSION = "0.10.22-rc.20250304";

export async function createPoseLandmarker(): Promise<PoseLandmarker> {
  const vision = await FilesetResolver.forVisionTasks(
    `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${TASKS_VERSION}/wasm`,
  );

  return PoseLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath:
        "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task",
      delegate: "GPU",
    },
    runningMode: "VIDEO",
    numPoses: 1,
    minPoseDetectionConfidence: 0.55,
    minPosePresenceConfidence: 0.55,
    minTrackingConfidence: 0.55,
  });
}

export function getPrimaryPose(result: PoseLandmarkerResult): Landmark[] | null {
  return (result.landmarks?.[0] as Landmark[] | undefined) ?? null;
}

export function drawPose(
  ctx: CanvasRenderingContext2D,
  landmarks: Landmark[] | null,
  width: number,
  height: number,
) {
  ctx.clearRect(0, 0, width, height);
  if (!landmarks) {
    return;
  }

  ctx.lineWidth = Math.max(3, width * 0.006);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(52, 211, 153, 0.94)";

  for (const [start, end] of POSE_CONNECTIONS) {
    const a = landmarks[start];
    const b = landmarks[end];
    if (!a || !b || !isVisible(a) || !isVisible(b)) {
      continue;
    }

    ctx.beginPath();
    ctx.moveTo(a.x * width, a.y * height);
    ctx.lineTo(b.x * width, b.y * height);
    ctx.stroke();
  }

  landmarks.forEach((point, index) => {
    if (!isVisible(point)) {
      return;
    }

    const isCore = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28].includes(
      index,
    );
    const radius = isCore ? width * 0.011 : width * 0.007;

    ctx.beginPath();
    ctx.fillStyle = isCore ? "#f8fafc" : "rgba(148, 163, 184, 0.92)";
    ctx.arc(point.x * width, point.y * height, radius, 0, Math.PI * 2);
    ctx.fill();
  });
}

function isVisible(point: Landmark) {
  return (point.visibility ?? point.presence ?? 1) > 0.42;
}
