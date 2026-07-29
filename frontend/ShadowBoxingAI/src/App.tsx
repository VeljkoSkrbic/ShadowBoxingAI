import React, { useRef, useEffect, useState } from "react";
import Webcam from "react-webcam";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore - Teachable Machine library doesn't have TypeScript types
import * as tmPose from "@teachablemachine/pose";
import { PoseLandmarker, FilesetResolver, DrawingUtils } from "@mediapipe/tasks-vision";
import { Card, CardContent, CardHeader, CardTitle } from "./components/ui/card";
import { Badge } from "./components/ui/badge";
import { Activity, Camera, BarChart3 } from "lucide-react";
import type { Keypoint } from "./utils/biomechanics";
import { evaluateJab } from "./utils/jabRules";
import type { JabEvaluation } from "./utils/jabRules";
import { evaluateGuard } from "./utils/guardRules";
import type { GuardEvaluation } from "./utils/guardRules";
import { evaluateIdle } from "./utils/idleRules";
import type { IdleEvaluation } from "./utils/idleRules";
import { FeedbackPanel } from "./components/FeedbackPanel";

// Define what a prediction looks like
interface Prediction {
  className: string;
  probability: number;
}

const App: React.FC = () => {
  const webcamRef = useRef<Webcam>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [tmModel, setTmModel] = useState<any>(null); // Teachable Machine model
  const [poseLandmarker, setPoseLandmarker] = useState<PoseLandmarker | null>(null); // MediaPipe Pose
  
  // Store ALL predictions, not just the best one
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  
  // Store evaluation results for different actions
  const [jabFeedback, setJabFeedback] = useState<JabEvaluation | null>(null);
  const [guardFeedback, setGuardFeedback] = useState<GuardEvaluation | null>(null);
  const [idleFeedback, setIdleFeedback] = useState<IdleEvaluation | null>(null);
  
  const [action, setAction] = useState<string>("Loading Models...");
  const [poseStatus, setPoseStatus] = useState<string>("Initializing...");

  // CONSTANTS
  const WIDTH = 640;
  const HEIGHT = 480;

  // Load MediaPipe Pose Landmarker
  useEffect(() => {
    const loadMediaPipe = async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.0/wasm"
        );
        
        const landmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
            delegate: "GPU"
          },
          runningMode: "VIDEO",
          numPoses: 1
        });
        
        setPoseLandmarker(landmarker);
        setPoseStatus("MediaPipe Ready");
      } catch (error) {
        console.error("Error loading MediaPipe:", error);
        setPoseStatus("MediaPipe Error");
      }
    };
    loadMediaPipe();
  }, []);

  // Load Teachable Machine model for punch classification
  useEffect(() => {
    const loadModel = async () => {
      // ⚠️ YOUR MODEL URL
      const URL = "https://teachablemachine.withgoogle.com/models/9UcdJja08/"; 
      const modelURL = URL + "model.json";
      const metadataURL = URL + "metadata.json";

      try {
        const loadedModel = await tmPose.load(modelURL, metadataURL);
        setTmModel(loadedModel);
        if (poseStatus === "MediaPipe Ready") {
          setAction("Ready");
        }
      } catch (error) {
        console.error("Error loading Teachable Machine:", error);
      }
    };
    loadModel();
  }, [poseStatus]);

  useEffect(() => {
    let animationId: number;
    let lastVideoTime = -1;

    const loop = async () => {
      if (
        tmModel &&
        poseLandmarker &&
        webcamRef.current &&
        webcamRef.current.video &&
        webcamRef.current.video.readyState === 4
      ) {
        const video = webcamRef.current.video;
        const canvas = canvasRef.current;

        // Only process if video time has changed
        if (video.currentTime !== lastVideoTime) {
          lastVideoTime = video.currentTime;

          // 1. MEDIAPIPE POSE DETECTION (Better skeleton)
          let mediaPipeKeypoints: Keypoint[] | null = null;
          if (poseLandmarker && canvas) {
            const results = poseLandmarker.detectForVideo(video, performance.now());
            
            if (results.landmarks && results.landmarks.length > 0) {
              // MediaPipe returns landmarks as array of 33 points
              const landmarks = results.landmarks[0];
              const validKeypoints: Keypoint[] = [];
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              landmarks.forEach((lm: any) => {
                const x = (lm.x || 0) * WIDTH;
                const y = (lm.y || 0) * HEIGHT;
                // Validate to prevent NaN
                if (!isNaN(x) && !isNaN(y) && isFinite(x) && isFinite(y)) {
                  validKeypoints.push({
                    x,
                    y,
                    score: lm.visibility || lm.z || 0,
                  });
                }
              });
              if (validKeypoints.length > 0) {
                mediaPipeKeypoints = validKeypoints;
              }

              // Draw MediaPipe skeleton
              const ctx = canvas.getContext("2d");
              if (ctx) {
                canvas.width = WIDTH;
                canvas.height = HEIGHT;
                ctx.clearRect(0, 0, WIDTH, HEIGHT);
                
                // Mirror the canvas
                ctx.save();
                ctx.translate(WIDTH, 0);
                ctx.scale(-1, 1);

                const drawingUtils = new DrawingUtils(ctx);
                
                // Draw connections (skeleton)
                drawingUtils.drawConnectors(
                  landmarks,
                  PoseLandmarker.POSE_CONNECTIONS,
                  { color: "#00FF00", lineWidth: 4 }
                );
                
                // Draw landmarks (keypoints)
                drawingUtils.drawLandmarks(landmarks, {
                  color: "#FF0000",
                  fillColor: "#FF0000",
                  radius: 6
                });
                
                ctx.restore();
              }
            }
          }

          // 2. TEACHABLE MACHINE PUNCH CLASSIFICATION
          // Use MediaPipe pose output for classification
          let predictionResult: Prediction[] = [];
          try {
            // Get pose from Teachable Machine for classification
            const { posenetOutput } = await tmModel.estimatePose(video);
            predictionResult = await tmModel.predict(posenetOutput);
            setPredictions(predictionResult);
          } catch (error) {
            console.error("Error with Teachable Machine:", error);
          }

          // 3. FIND THE WINNER (For the main badge)
          let highestProb = 0;
          let bestClass = "";
          predictionResult.forEach((pred: Prediction) => {
            if (pred.probability > highestProb) {
              highestProb = pred.probability;
              bestClass = pred.className;
            }
          });
          setAction(bestClass || "Ready");

          // 4. EVALUATE ACTION BASED ON DETECTED CLASS (using MediaPipe keypoints - much better!)
          if (mediaPipeKeypoints && mediaPipeKeypoints.length > 0) {
            try {
              if (bestClass === "Jab") {
                const evaluation = evaluateJab(mediaPipeKeypoints);
                if (evaluation && !isNaN(evaluation.score) && isFinite(evaluation.score)) {
                  setJabFeedback(evaluation);
                  setGuardFeedback(null);
                  setIdleFeedback(null);
                } else {
                  setJabFeedback(null);
                }
              } else if (bestClass === "Guard") {
                const evaluation = evaluateGuard(mediaPipeKeypoints);
                if (evaluation && !isNaN(evaluation.score) && isFinite(evaluation.score)) {
                  setGuardFeedback(evaluation);
                  setJabFeedback(null);
                  setIdleFeedback(null);
                } else {
                  setGuardFeedback(null);
                }
              } else if (bestClass === "Nothing" || bestClass === "Idle") {
                const evaluation = evaluateIdle(mediaPipeKeypoints);
                if (evaluation && !isNaN(evaluation.score) && isFinite(evaluation.score)) {
                  setIdleFeedback(evaluation);
                  setJabFeedback(null);
                  setGuardFeedback(null);
                } else {
                  setIdleFeedback(null);
                }
              } else {
                // Clear all feedback for unknown actions
                setJabFeedback(null);
                setGuardFeedback(null);
                setIdleFeedback(null);
              }
            } catch (error) {
              console.error("Error evaluating action:", error);
              setJabFeedback(null);
              setGuardFeedback(null);
              setIdleFeedback(null);
            }
          } else {
            // Clear all feedback if no keypoints
            setJabFeedback(null);
            setGuardFeedback(null);
            setIdleFeedback(null);
          }
        }
      }
      animationId = requestAnimationFrame(loop);
    };

    loop();
    return () => cancelAnimationFrame(animationId);
  }, [tmModel, poseLandmarker]);

  // Helper to get colors similar to Teachable Machine
  const getBarColor = (className: string) => {
    if (className === "Jab") return "bg-orange-400";
    if (className === "Guard") return "bg-pink-400";
    if (className === "Nothing" || className === "Idle") return "bg-purple-500";
    return "bg-blue-500";
  };

  return (
    <div className="min-h-screen bg-slate-900 p-8 flex flex-col items-center text-white font-sans">
      <div className="mb-8 text-center">
        <h1 className="text-4xl font-bold flex items-center gap-3 justify-center mb-2">
          <Activity className="text-green-400" /> ShadowBoxing AI
        </h1>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 items-start">
        
        {/* LEFT COLUMN: CAMERA */}
        <div style={{ width: WIDTH, position: "relative" }}>
          <Card className="bg-slate-800 border-slate-700 shadow-2xl">
            <CardHeader>
              <CardTitle className="flex justify-between items-center text-white">
                <span className="flex items-center gap-2"><Camera /> Camera Feed</span>
                <Badge className="bg-green-600 text-lg px-4 py-1">
                  {action}
                </Badge>
              </CardTitle>
            </CardHeader>
            
            <CardContent className="p-0 overflow-hidden relative" style={{ height: HEIGHT }}>
              <Webcam
                ref={webcamRef}
                width={WIDTH}
                height={HEIGHT}
                mirrored={true} 
                style={{ position: "absolute", left: 0, top: 0, zIndex: 10 }}
                videoConstraints={{ width: WIDTH, height: HEIGHT }}
              />
              <canvas
                ref={canvasRef}
                width={WIDTH}
                height={HEIGHT}
                style={{ position: "absolute", left: 0, top: 0, zIndex: 20 }}
              />
            </CardContent>
          </Card>
        </div>

        {/* RIGHT COLUMN: STATS (Teachable Machine UI) */}
        <div className="w-full lg:w-80 space-y-6">
          <Card className="bg-slate-800 border-slate-700 text-white">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="text-purple-400" />
                Live Probabilities
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              
              {/* LOOP THROUGH ALL PREDICTIONS */}
              {predictions.map((pred, index) => (
                <div key={index} className="space-y-1">
                  <div className="flex justify-between text-sm font-medium">
                    <span>{pred.className}</span>
                    <span>{(pred.probability * 100).toFixed(0)}%</span>
                  </div>
                  
                  {/* Progress Bar Container */}
                  <div className="h-4 w-full bg-slate-700 rounded-full overflow-hidden">
                    {/* The Moving Bar */}
                    <div 
                      className={`h-full rounded-full ${getBarColor(pred.className)} transition-all duration-100 ease-out`}
                      style={{ width: `${pred.probability * 100}%` }}
                    />
                  </div>
                </div>
              ))}

              {predictions.length === 0 && (
                <div className="text-center text-slate-500 py-4">
                  Loading Model Data...
                </div>
              )}

            </CardContent>
          </Card>

          {/* Feedback Panel - Show when action is detected */}
          {action === "Jab" && jabFeedback && (
            <FeedbackPanel evaluation={jabFeedback} actionType="Jab" />
          )}
          {action === "Guard" && guardFeedback && (
            <FeedbackPanel evaluation={guardFeedback} actionType="Guard" />
          )}
          {(action === "Nothing" || action === "Idle") && idleFeedback && (
            <FeedbackPanel evaluation={idleFeedback} actionType={action as "Nothing" | "Idle"} />
          )}

          {/* Instructions */}
          <Card className="bg-slate-800/50 border-slate-700/50 text-slate-400">
            <CardContent className="pt-6 text-sm">
              <p>1. Stand back so skeleton appears.</p>
              <p>2. Perform actions to see bars move.</p>
              {action === "Jab" && (
                <p className="mt-2 text-green-400">3. Check feedback below for jab quality!</p>
              )}
            </CardContent>
          </Card>
        </div>

      </div>
    </div>
  );
};

export default App;