'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Crosshair,
  Grip,
  Hand,
  Loader2,
} from 'lucide-react';
import type { HandLandmarker } from '@mediapipe/tasks-vision';
import { cn } from '@/lib/utils';
import Slider from './ui/Slider';
import {
  classifyHandLandmarks,
  generateSyntheticHandLandmarks,
  type HandGestureResult,
  type LandmarkPoint,
} from '@/lib/robotics/gestures';
import type { Vec3 } from '@/lib/robotics/kinematics';

interface HandTrackerPanelProps {
  /** True while the Hand tab is visible in the drawer. */
  active: boolean;
  webcamEnabled: boolean;
  webcamLive: boolean;
  webcamLoading: boolean;
  cameraError: string | null;
  onToggleWebcam: () => void;
  onWebcamStatusChange: (active: boolean, loading: boolean, error?: string) => void;
  onHandCommand: (result: HandGestureResult, source: 'webcam' | 'virtual') => void;
  precisionLocked: boolean;
  onTogglePrecision: () => void;
}

const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

// Layout effect on the client, plain effect during pre-render.
const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? React.useLayoutEffect : React.useEffect;

function describeCameraError(error: unknown): string {
  if (error instanceof DOMException) {
    switch (error.name) {
      case 'NotAllowedError':
      case 'SecurityError':
        return 'Camera access was denied. Allow camera access for this site, then try again.';
      case 'NotFoundError':
      case 'DevicesNotFoundError':
        return 'No camera was found on this device.';
      case 'NotReadableError':
      case 'TrackStartError':
        return 'The camera is busy in another app. Close it there, then try again.';
      case 'OverconstrainedError':
        return 'This camera does not support the requested video mode.';
      default:
        break;
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return 'The camera could not be started.';
}

/**
 * A GPU delegate on a software rasterizer is far slower than CPU inference.
 * Detect that case before MediaPipe downloads and initialises its GPU backend.
 */
function prefersCpuDelegate(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2') ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return true;
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(
      gl.getParameter(debugInfo ? debugInfo.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
    );
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer);
  } catch {
    return true;
  }
}

export default function HandTrackerPanel({
  active,
  webcamEnabled,
  webcamLive,
  webcamLoading,
  cameraError,
  onToggleWebcam,
  onWebcamStatusChange,
  onHandCommand,
  precisionLocked,
  onTogglePrecision,
}: HandTrackerPanelProps) {
  const [tab, setTab] = useState<'virtual' | 'webcam'>('virtual');

  // Virtual hand pad state
  const [padPos, setPadPos] = useState({ x: 0.5, y: 0.45 });
  const [padDepth, setPadDepth] = useState(0.2);
  const [virtualGesture, setVirtualGesture] = useState<'open' | 'fist' | 'pinch'>('open');
  const [draggingPad, setDraggingPad] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const virtualCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevTargetRef = useRef<Vec3>({ x: 0, y: 1.0, z: 0.85 });
  const prevGripperRef = useRef<number>(1);

  // The camera effect must not restart when these change mid-session.
  const statusRef = useRef(onWebcamStatusChange);
  const commandRef = useRef(onHandCommand);
  const precisionLockedRef = useRef(precisionLocked);

  useEffect(() => {
    statusRef.current = onWebcamStatusChange;
    commandRef.current = onHandCommand;
    precisionLockedRef.current = precisionLocked;
  }, [onWebcamStatusChange, onHandCommand, precisionLocked]);

  // Enabling the camera reveals the preview. The layout effect commits the
  // preview <video> element before the passive camera effect runs, so the
  // stream always has a surface to attach to.
  useIsomorphicLayoutEffect(() => {
    if (webcamEnabled) {
      setTab('webcam');
    }
  }, [webcamEnabled]);

  // Once a running camera is stopped, return to the virtual pad.
  const wasEnabledRef = useRef(webcamEnabled);
  useEffect(() => {
    if (wasEnabledRef.current && !webcamEnabled && !cameraError) {
      setTab('virtual');
    }
    wasEnabledRef.current = webcamEnabled;
  }, [webcamEnabled, cameraError]);

  const drawSkeleton = useCallback(
    (
      canvas: HTMLCanvasElement | null,
      landmarks: LandmarkPoint[],
      mirrored: boolean,
      precision: boolean,
      fist: boolean
    ) => {
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Fine calibration grid on the virtual pad only.
      if (!mirrored) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
        ctx.lineWidth = 1;
        for (let gx = 0; gx <= w; gx += w / 4) {
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, h);
          ctx.stroke();
        }
        for (let gy = 0; gy <= h; gy += h / 4) {
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(w, gy);
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.beginPath();
        ctx.moveTo(w / 2 - 4, h / 2);
        ctx.lineTo(w / 2 + 4, h / 2);
        ctx.moveTo(w / 2, h / 2 - 4);
        ctx.lineTo(w / 2, h / 2 + 4);
        ctx.stroke();
      }

      const toPx = (pt: LandmarkPoint) => ({
        x: (mirrored ? 1 - pt.x : pt.x) * w,
        y: pt.y * h,
      });

      const lineColor = precision
        ? '#FF9F0A'
        : fist
          ? '#64B5FF'
          : 'rgba(255, 255, 255, 0.7)';

      ctx.lineWidth = mirrored ? 2.5 : 2;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      if (mirrored) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
        ctx.shadowBlur = 3;
      }
      ctx.strokeStyle = lineColor;
      for (const [a, b] of HAND_CONNECTIONS) {
        const pa = toPx(landmarks[a]);
        const pb = toPx(landmarks[b]);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }

      for (let i = 0; i < landmarks.length; i += 1) {
        const p = toPx(landmarks[i]);
        const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
        ctx.fillStyle = isTip ? '#ffffff' : lineColor;
        ctx.beginPath();
        ctx.arc(p.x, p.y, isTip ? 4 : 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.shadowBlur = 0;
    },
    []
  );

  const emitVirtualHand = useCallback(
    (
      pos: { x: number; y: number },
      depth: number,
      gesture: 'open' | 'fist' | 'pinch'
    ) => {
      const openness = gesture === 'fist' ? 0 : gesture === 'pinch' ? 0.85 : 1;
      const pinching = gesture === 'pinch' || precisionLocked;
      const landmarks = generateSyntheticHandLandmarks(
        1 - pos.x, // mirror so dragging right moves the arm right
        pos.y,
        depth,
        openness,
        pinching
      );

      const res = classifyHandLandmarks(
        landmarks,
        prevTargetRef.current,
        prevGripperRef.current,
        { mirrorX: true }
      );
      prevTargetRef.current = res.workspaceTarget;
      prevGripperRef.current = res.gripperTarget;

      drawSkeleton(
        virtualCanvasRef.current,
        landmarks,
        true,
        res.precisionMode,
        res.gesture === 'CLOSED_FIST'
      );
      commandRef.current(res, 'virtual');
    },
    [drawSkeleton, precisionLocked]
  );

  // The virtual pad drives the arm only while the Hand tab is on screen, so it
  // never fights manual jogging or a dragged target elsewhere.
  useEffect(() => {
    if (!active || webcamEnabled || tab !== 'virtual') return;
    emitVirtualHand(padPos, padDepth, virtualGesture);
  }, [active, webcamEnabled, tab, padPos, padDepth, virtualGesture, emitVirtualHand]);

  // MediaPipe webcam loop. Depends only on the enabled intent so a precision
  // toggle or a status update can never tear down a running camera.
  useEffect(() => {
    if (!webcamEnabled) return;

    let cancelled = false;
    let stream: MediaStream | null = null;
    let rafId = 0;
    let landmarker: HandLandmarker | null = null;
    let videoEl: HTMLVideoElement | null = null;

    const report = statusRef.current;
    const stopStream = () => {
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
    };

    const startVision = async () => {
      report(false, true);

      const waitForVideo = async () => {
        for (let attempt = 0; attempt < 90; attempt += 1) {
          if (videoRef.current) return videoRef.current;
          await new Promise<void>((resolve) =>
            requestAnimationFrame(() => resolve())
          );
        }
        return null;
      };

      try {
        if (typeof window !== 'undefined' && !window.isSecureContext) {
          throw new Error('Camera needs HTTPS or localhost to start.');
        }
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('This browser does not expose a camera API.');
        }

        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              width: { ideal: 640 },
              height: { ideal: 480 },
              facingMode: 'user',
            },
            audio: false,
          });
        } catch (error) {
          const retryable =
            error instanceof DOMException &&
            (error.name === 'OverconstrainedError' || error.name === 'NotFoundError');
          if (!retryable) throw error;
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        if (cancelled) {
          stopStream();
          return;
        }

        const video = await waitForVideo();
        if (!video) {
          throw new Error('Camera preview is not ready yet.');
        }
        videoEl = video;
        if (cancelled) {
          stopStream();
          return;
        }

        video.srcObject = stream;
        video.muted = true;
        await video.play();

        if (cancelled) {
          stopStream();
          return;
        }

        const visionPkg = await import('@mediapipe/tasks-vision');
        const fileset = await visionPkg.FilesetResolver.forVisionTasks(
          '/mediapipe/wasm'
        );

        const createLandmarker = (delegate: 'GPU' | 'CPU') =>
          visionPkg.HandLandmarker.createFromOptions(fileset, {
            baseOptions: {
              modelAssetPath: '/mediapipe/hand_landmarker.task',
              delegate,
            },
            runningMode: 'VIDEO',
            numHands: 1,
          });

        try {
          landmarker = prefersCpuDelegate()
            ? await createLandmarker('CPU')
            : await createLandmarker('GPU');
        } catch {
          // Some browsers expose WebGL but reject the GPU delegate.
          landmarker = await createLandmarker('CPU');
        }

        if (cancelled) {
          landmarker.close();
          landmarker = null;
          stopStream();
          return;
        }

        report(true, false);

        let lastVideoTime = -1;
        const loop = () => {
          if (cancelled) return;
          const videoEl = videoRef.current;
          if (
            videoEl &&
            videoEl.readyState >= 2 &&
            landmarker &&
            videoEl.currentTime !== lastVideoTime
          ) {
            lastVideoTime = videoEl.currentTime;
            try {
              const detection = landmarker.detectForVideo(
                videoEl,
                performance.now()
              );
              const landmarks = detection.landmarks?.[0];

              if (landmarks && landmarks.length >= 21) {
                const res = classifyHandLandmarks(
                  landmarks,
                  prevTargetRef.current,
                  prevGripperRef.current,
                  { mirrorX: true }
                );
                prevTargetRef.current = res.workspaceTarget;
                prevGripperRef.current = res.gripperTarget;

                drawSkeleton(
                  overlayCanvasRef.current,
                  landmarks,
                  true,
                  res.precisionMode || precisionLockedRef.current,
                  res.gesture === 'CLOSED_FIST'
                );

                commandRef.current(
                  precisionLockedRef.current
                    ? { ...res, precisionMode: true }
                    : res,
                  'webcam'
                );
              } else {
                const ctx = overlayCanvasRef.current?.getContext('2d');
                if (ctx && overlayCanvasRef.current) {
                  ctx.clearRect(
                    0,
                    0,
                    overlayCanvasRef.current.width,
                    overlayCanvasRef.current.height
                  );
                }
              }
            } catch {
              // A single dropped inference frame should not stop the stream.
            }
          }
          rafId = requestAnimationFrame(loop);
        };

        rafId = requestAnimationFrame(loop);
      } catch (error) {
        if (cancelled) return;
        const message = describeCameraError(error);
        setTab('webcam');
        report(false, false, message);
        stopStream();
      }
    };

    void startVision();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      try {
        landmarker?.close();
      } catch {
        // The landmarker may already be closed by the cancelled branch.
      }
      landmarker = null;
      if (videoEl) videoEl.srcObject = null;
      stopStream();
    };
  }, [webcamEnabled, drawSkeleton]);

  const handlePadPointer = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.max(
      0.12,
      Math.min(0.88, (event.clientX - rect.left) / rect.width)
    );
    const y = Math.max(
      0.12,
      Math.min(0.88, (event.clientY - rect.top) / rect.height)
    );
    setPadPos({ x, y });
  };

  const selectVirtual = () => {
    if (webcamEnabled) onToggleWebcam();
    setTab('virtual');
  };

  const statusDotClass = webcamLoading
    ? 'bg-[#FF9F0A]'
    : webcamLive
      ? 'bg-[#30D158]'
      : tab === 'webcam' && cameraError
        ? 'bg-[#FF453A]'
        : webcamEnabled
          ? 'bg-[#FF9F0A]'
          : 'bg-white/30';

  const statusText = webcamLoading
    ? 'Starting camera…'
    : webcamLive
      ? 'Camera live'
      : webcamEnabled
        ? 'Camera starting'
        : tab === 'webcam' && cameraError
          ? 'Camera unavailable'
          : precisionLocked
            ? 'Virtual pad · Precision'
            : 'Virtual pad';

  const cameraSelected = webcamEnabled || tab === 'webcam';
  const virtualSelected = !webcamEnabled && tab === 'virtual';

  return (
    <div className="mx-auto w-full max-w-[380px] space-y-2.5">
      <div className="flex items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Hand input source"
          className="grid flex-1 grid-cols-2 gap-0.5 rounded-[11px] bg-white/[0.04] p-0.5"
        >
          <button
            type="button"
            onClick={selectVirtual}
            aria-pressed={virtualSelected}
            className={cn(
              'press h-8 rounded-[9px] text-[11px] font-medium transition-colors',
              virtualSelected
                ? 'bg-white/[0.09] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                : 'text-white/40 hover:text-white/75'
            )}
          >
            Virtual pad
          </button>
          <button
            type="button"
            onClick={() => setTab('webcam')}
            aria-pressed={cameraSelected}
            className={cn(
              'press h-8 rounded-[9px] text-[11px] font-medium transition-colors',
              cameraSelected
                ? 'bg-white/[0.09] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                : 'text-white/40 hover:text-white/75'
            )}
          >
            Camera
          </button>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 text-[10px] text-white/40">
          <span
            className={cn('h-1.5 w-1.5 rounded-full', statusDotClass)}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">{statusText}</span>
        </span>
      </div>

      {cameraSelected ? (
        webcamEnabled ? (
          <div>
            <div className="relative aspect-[4/3] overflow-hidden rounded-[16px] bg-black ring-1 ring-inset ring-white/[0.06]">
              <video
                ref={videoRef}
                playsInline
                muted
                className="h-full w-full -scale-x-100 object-cover"
              />
              <canvas
                ref={overlayCanvasRef}
                width={320}
                height={240}
                className="pointer-events-none absolute inset-0 h-full w-full"
              />

              {webcamLive && (
                <span className="absolute left-2 top-2 inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2 py-1 backdrop-blur-md">
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-[#30D158]"
                    aria-hidden="true"
                  />
                  <span className="text-[9px] font-medium text-white/80">
                    Live
                  </span>
                </span>
              )}

              {webcamLoading && (
                <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/55 backdrop-blur-sm">
                  <Loader2
                    className="h-4 w-4 animate-spin text-white/70"
                    aria-hidden="true"
                  />
                  <span className="text-[10px] text-white/60">
                    Starting camera…
                  </span>
                </span>
              )}
            </div>

            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-[9px] text-white/30">
                {webcamLive
                  ? '21 landmarks · live · palm open, fist close, pinch fine'
                  : 'Camera starting'}
              </span>
              <button
                type="button"
                onClick={onToggleWebcam}
                className="press shrink-0 rounded-full px-1 text-[10px] font-medium text-white/45 transition-colors hover:text-white"
              >
                Stop camera
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center rounded-[16px] bg-white/[0.03] px-4 py-7 text-center ring-1 ring-inset ring-white/[0.05]">
            <span
              className={cn(
                'grid h-10 w-10 place-items-center rounded-full',
                cameraError
                  ? 'bg-[#FF453A]/10 text-[#FF6961]'
                  : 'bg-white/[0.05] text-white/55'
              )}
            >
              {cameraError ? (
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Camera className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
            <p className="mt-2 text-[12px] font-medium text-white/80">
              {cameraError ? 'Camera unavailable' : 'Live hand tracking'}
            </p>
            <p className="mt-1 max-w-[240px] text-[10px] leading-relaxed text-white/40">
              {cameraError ??
                'Use your webcam to steer the arm with open palm, fist, and pinch gestures.'}
            </p>
            <button
              type="button"
              onClick={onToggleWebcam}
              className="press mt-3 h-8 rounded-full bg-white px-3.5 text-[11px] font-semibold text-[#08090c] transition-colors hover:bg-white/90"
            >
              {cameraError ? 'Try again' : 'Enable camera'}
            </button>
            {cameraError && (
              <button
                type="button"
                onClick={selectVirtual}
                className="press mt-1.5 h-7 rounded-full px-2.5 text-[10px] font-medium text-white/45 transition-colors hover:text-white"
              >
                Use virtual pad instead
              </button>
            )}
            <p className="mt-2 text-[9px] text-white/25">
              Video stays on this device.
            </p>
          </div>
        )
      ) : (
        <div>
          <div className="relative aspect-[4/3] overflow-hidden rounded-[16px] bg-[#0a0c11] ring-1 ring-inset ring-white/[0.06]">
            <canvas
              ref={virtualCanvasRef}
              width={320}
              height={240}
              data-testid="virtual-hand-pad"
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                setDraggingPad(true);
                handlePadPointer(event);
              }}
              onPointerMove={(event) => {
                if (draggingPad) handlePadPointer(event);
              }}
              onPointerUp={() => setDraggingPad(false)}
              onPointerCancel={() => setDraggingPad(false)}
              onLostPointerCapture={() => setDraggingPad(false)}
              className="h-full w-full cursor-crosshair touch-none"
            />
            <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/45 to-transparent px-2.5 pb-2 pt-6 text-[9px] text-white/40">
              <span>Drag to move · palm opens · fist closes</span>
              <span className="font-mono tabular-nums">
                {padPos.x.toFixed(2)} · {padPos.y.toFixed(2)}
              </span>
            </span>
          </div>

          <div className="mt-2.5 flex items-center gap-2.5">
            <span className="w-9 shrink-0 text-[10px] font-medium text-white/35">
              Depth
            </span>
            <Slider
              value={padDepth}
              min={0.12}
              max={0.3}
              step={0.01}
              onValueChange={setPadDepth}
              ariaLabel="Virtual hand depth"
              className="flex-1"
            />
            <span className="w-8 shrink-0 text-right font-mono text-[10px] tabular-nums text-white/50">
              {padDepth.toFixed(2)}
            </span>
          </div>

          <div
            role="group"
            aria-label="Virtual gesture"
            className="mt-2.5 grid grid-cols-3 gap-0.5 rounded-[11px] bg-white/[0.04] p-0.5"
          >
            {(
              [
                ['open', 'Open', Hand],
                ['fist', 'Fist', Grip],
                ['pinch', 'Pinch', Crosshair],
              ] as const
            ).map(([gesture, label, Icon]) => {
              const isActive = virtualGesture === gesture;
              return (
                <button
                  key={gesture}
                  type="button"
                  onClick={() => setVirtualGesture(gesture)}
                  aria-pressed={isActive}
                  className={cn(
                    'press flex h-8 items-center justify-center gap-1.5 rounded-[9px] text-[11px] font-medium transition-colors',
                    isActive
                      ? gesture === 'pinch'
                        ? 'bg-[#FF9F0A]/10 text-[#FFB340]'
                        : 'bg-white/[0.09] text-white'
                      : 'text-white/40 hover:text-white/75'
                  )}
                >
                  <Icon className="h-3 w-3" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-3 rounded-[12px] bg-white/[0.03] px-2.5 py-2">
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-white/75">Precision</p>
          <p className="mt-0.5 text-[10px] text-white/35">
            0.35× finer hand control
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={precisionLocked}
          aria-label="Precision mode"
          onClick={onTogglePrecision}
          className={cn(
            'press relative h-6 w-10 shrink-0 rounded-full p-[3px] transition-colors duration-200',
            precisionLocked ? 'bg-[#FF9F0A]' : 'bg-white/[0.14]'
          )}
        >
          <span
            className={cn(
              'block h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-transform duration-200 ease-out',
              precisionLocked ? 'translate-x-[16px]' : 'translate-x-0'
            )}
          />
        </button>
      </div>
    </div>
  );
}
