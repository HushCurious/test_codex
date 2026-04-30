import { useEffect, useRef, useState } from "react";
import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import {
  createPoseLandmarker,
  drawPose,
  getPrimaryPose,
  type Landmark,
} from "./pose";
import { evaluateShuangShouTuoTian, type Feedback } from "./rules";

type AppStatus = "idle" | "loading" | "camera" | "detecting" | "error";

const initialFeedback: Feedback[] = [
  {
    tone: "neutral",
    text: "点击开始摄像头后，站远一点，让全身进入画面。",
  },
];

export default function App() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const frameRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastVideoTimeRef = useRef(-1);

  const [status, setStatus] = useState<AppStatus>("idle");
  const [statusText, setStatusText] = useState("等待开始");
  const [feedback, setFeedback] = useState<Feedback[]>(initialFeedback);
  const [cameraError, setCameraError] = useState("");

  useEffect(() => {
    return () => {
      if (frameRef.current) {
        cancelAnimationFrame(frameRef.current);
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
      landmarkerRef.current?.close();
    };
  }, []);

  async function startCoach() {
    setCameraError("");
    setStatus("loading");
    setStatusText("正在加载姿态模型...");

    if (frameRef.current) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    lastVideoTimeRef.current = -1;

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("当前浏览器不支持摄像头访问，请换 Chrome 或 Safari 试试。");
      }

      landmarkerRef.current ??= await createPoseLandmarker();
      setStatusText("正在请求摄像头权限...");

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        throw new Error("页面视频组件还没有准备好。");
      }

      video.srcObject = stream;
      await video.play();

      setStatus("detecting");
      setStatusText("正在实时检测动作");
      runDetectionLoop();
    } catch (error) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }

      const message =
        error instanceof Error
          ? error.message
          : "摄像头启动失败，请检查浏览器权限。";
      setStatus("error");
      setStatusText("无法开始检测");
      setCameraError(message);
      setFeedback([
        {
          tone: "danger",
          text: "摄像头或姿态模型没有启动成功。",
        },
      ]);
    }
  }

  function runDetectionLoop() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const landmarker = landmarkerRef.current;

    if (!video || !canvas || !landmarker) {
      return;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }

    const detect = () => {
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        syncCanvasSize(canvas, video);

        let pose: Landmark[] | null = null;
        if (video.currentTime !== lastVideoTimeRef.current) {
          const result = landmarker.detectForVideo(video, performance.now());
          pose = getPrimaryPose(result);
          drawPose(ctx, pose, canvas.width, canvas.height);
          setFeedback(evaluateShuangShouTuoTian(pose));
          lastVideoTimeRef.current = video.currentTime;
        }
      }

      frameRef.current = requestAnimationFrame(detect);
    };

    detect();
  }

  function stopCoach() {
    if (frameRef.current) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }

    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (canvasRef.current) {
      const ctx = canvasRef.current.getContext("2d");
      ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    }

    lastVideoTimeRef.current = -1;
    setStatus("idle");
    setStatusText("已停止");
    setFeedback(initialFeedback);
  }

  const isRunning = status === "detecting" || status === "camera";
  const canStart = status === "idle" || status === "error";

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Baduanjin Pose Coach</p>
          <h1>双手托天理三焦</h1>
        </div>
        <div className="actions">
          <span className={`status-pill status-${status}`}>{statusText}</span>
          {canStart ? (
            <button className="primary-button" onClick={startCoach}>
              开始摄像头
            </button>
          ) : (
            <button className="secondary-button" onClick={stopCoach}>
              停止
            </button>
          )}
        </div>
      </header>

      <section className="training-grid">
        <article className="demo-panel" aria-label="标准动作演示">
          <div className="panel-heading">
            <p className="section-kicker">标准动作</p>
            <h2>向上托，肩放松，身体正</h2>
          </div>
          <div className="guide-stage">
            <StandardPose />
          </div>
          <div className="cue-list">
            <span>手腕高过头顶</span>
            <span>双肩保持水平</span>
            <span>手肘自然伸展</span>
            <span>站姿稳定，呼吸平</span>
          </div>
        </article>

        <article className="camera-panel" aria-label="用户实时动作跟踪">
          <div className="panel-heading compact">
            <p className="section-kicker">实时跟练</p>
            <h2>你的动作跟踪</h2>
          </div>
          <div className={`camera-stage ${isRunning ? "is-live" : ""}`}>
            <video ref={videoRef} playsInline muted />
            <canvas ref={canvasRef} />
            {!isRunning && (
              <div className="camera-placeholder">
                <strong>摄像头预览</strong>
                <span>点击开始后，骨架会叠加在你的身体上。</span>
              </div>
            )}
          </div>
          {cameraError && <p className="error-message">{cameraError}</p>}
        </article>
      </section>

      <section className="feedback-strip" aria-label="实时动作反馈">
        <div>
          <p className="section-kicker">Coach Feedback</p>
          <h2>实时提示</h2>
        </div>
        <div className="feedback-list">
          {feedback.map((item) => (
            <p className={`feedback-card feedback-${item.tone}`} key={item.text}>
              {item.text}
            </p>
          ))}
        </div>
      </section>
    </main>
  );
}

function syncCanvasSize(canvas: HTMLCanvasElement, video: HTMLVideoElement) {
  if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
  }
}

function StandardPose() {
  return (
    <div className="standard-figure" aria-hidden="true">
      <span className="head" />
      <span className="torso" />
      <span className="arm arm-left upper" />
      <span className="arm arm-left lower" />
      <span className="arm arm-right upper" />
      <span className="arm arm-right lower" />
      <span className="hand hand-left" />
      <span className="hand hand-right" />
      <span className="leg leg-left upper" />
      <span className="leg leg-left lower" />
      <span className="leg leg-right upper" />
      <span className="leg leg-right lower" />
      <span className="ground" />
    </div>
  );
}
