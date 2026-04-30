import type { Landmark } from "./pose";

type FeedbackTone = "good" | "warning" | "danger" | "neutral";

export type Feedback = {
  tone: FeedbackTone;
  text: string;
};

const requiredLandmarks = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];

export function evaluateShuangShouTuoTian(
  landmarks: Landmark[] | null,
): Feedback[] {
  if (!landmarks) {
    return [
      {
        tone: "neutral",
        text: "请站到镜头前，让全身进入画面。",
      },
    ];
  }

  const missing = requiredLandmarks.filter((index) => {
    const point = landmarks[index];
    return !point || (point.visibility ?? point.presence ?? 1) < 0.45;
  });

  if (missing.length > 2) {
    return [
      {
        tone: "warning",
        text: "请往后站一点，尽量让头、手、脚都进入画面。",
      },
      {
        tone: "neutral",
        text: "保持光线充足，摄像头更容易识别动作。",
      },
    ];
  }

  const nose = landmarks[0];
  const leftShoulder = landmarks[11];
  const rightShoulder = landmarks[12];
  const leftElbow = landmarks[13];
  const rightElbow = landmarks[14];
  const leftWrist = landmarks[15];
  const rightWrist = landmarks[16];
  const leftHip = landmarks[23];
  const rightHip = landmarks[24];

  const feedback: Feedback[] = [];
  const shoulderWidth = Math.max(
    Math.abs(leftShoulder.x - rightShoulder.x),
    0.12,
  );
  const shoulderCenterY = (leftShoulder.y + rightShoulder.y) / 2;
  const hipCenterY = (leftHip.y + rightHip.y) / 2;
  const torsoHeight = Math.max(hipCenterY - shoulderCenterY, 0.18);

  const wristsAboveHead = leftWrist.y < nose.y - 0.02 && rightWrist.y < nose.y - 0.02;
  if (!wristsAboveHead) {
    feedback.push({
      tone: "danger",
      text: "双手再向上托，手腕要高过头顶。",
    });
  }

  const wristLevelDiff = Math.abs(leftWrist.y - rightWrist.y);
  if (wristLevelDiff > torsoHeight * 0.22) {
    feedback.push({
      tone: "warning",
      text: "左右手高度不一致，试着把双手托平。",
    });
  }

  const shoulderLevelDiff = Math.abs(leftShoulder.y - rightShoulder.y);
  if (shoulderLevelDiff > torsoHeight * 0.16) {
    feedback.push({
      tone: "warning",
      text: "肩膀有点歪，放松脖子，让两肩保持水平。",
    });
  }

  const leftArmAngle = getAngle(leftShoulder, leftElbow, leftWrist);
  const rightArmAngle = getAngle(rightShoulder, rightElbow, rightWrist);
  if (leftArmAngle < 150 || rightArmAngle < 150) {
    feedback.push({
      tone: "warning",
      text: "双臂再伸展一点，肘部不要弯得太多。",
    });
  }

  const wristDistance = Math.abs(leftWrist.x - rightWrist.x);
  if (wristDistance > shoulderWidth * 1.85) {
    feedback.push({
      tone: "neutral",
      text: "双手距离可以收窄一点，感觉向上托住一条直线。",
    });
  }

  if (feedback.length === 0) {
    return [
      {
        tone: "good",
        text: "动作不错，保持呼吸稳定，继续向上伸展。",
      },
    ];
  }

  return feedback.slice(0, 3);
}

function getAngle(a: Landmark, b: Landmark, c: Landmark) {
  const ab = { x: a.x - b.x, y: a.y - b.y };
  const cb = { x: c.x - b.x, y: c.y - b.y };
  const dot = ab.x * cb.x + ab.y * cb.y;
  const magA = Math.hypot(ab.x, ab.y);
  const magC = Math.hypot(cb.x, cb.y);
  const cosine = dot / Math.max(magA * magC, 0.0001);

  return (Math.acos(Math.min(1, Math.max(-1, cosine))) * 180) / Math.PI;
}
