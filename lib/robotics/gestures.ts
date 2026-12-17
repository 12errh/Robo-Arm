import { clamp, WORKSPACE_BOUNDS, type Vec3 } from './kinematics';

export interface LandmarkPoint {
  x: number; // Normalized [0, 1] from camera left to right
  y: number; // Normalized [0, 1] from top to bottom
  z: number; // Normalized depth relative to wrist
}

export type GestureType =
  | 'NONE'
  | 'OPEN_PALM'
  | 'CLOSED_FIST'
  | 'PINCH_PRECISION'
  | 'POINT_TRACK';

export interface HandGestureResult {
  detected: boolean;
  gesture: GestureType;
  gestureLabel: string;
  palmCenter: { x: number; y: number; z: number };
  openness: number; // 0 (closed fist) to 1 (fully open palm)
  pinchRatio: number; // distance(thumbTip, indexTip) / palmSize
  precisionMode: boolean;
  gripperTarget: number; // 0 (closed) to 1 (open)
  workspaceTarget: Vec3;
  fingerExtensions: {
    thumb: boolean;
    index: boolean;
    middle: boolean;
    ring: boolean;
    pinky: boolean;
  };
}

export interface HandMappingConfig {
  precisionScale: number; // e.g., 0.35 when pinching
  mirrorX: boolean;
  baseDepthZ: number;
}

const DEFAULT_CONFIG: HandMappingConfig = {
  precisionScale: 0.35,
  mirrorX: true,
  baseDepthZ: 0.85,
};

function dist2D(a: LandmarkPoint, b: LandmarkPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function dist3D(a: LandmarkPoint, b: LandmarkPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

/**
 * Classifies 21 MediaPipe-format hand landmarks into robotic control commands:
 * - Hand Left/Right -> Robot X / Base Rotation
 * - Hand Up/Down -> Robot Y Height
 * - Hand Depth / Size -> Robot Z Reach
 * - Open Palm -> Gripper Open
 * - Closed Fist -> Gripper Close
 * - Thumb-Index Pinch -> Precision-Control Mode (damped micro-movements)
 */
export function classifyHandLandmarks(
  landmarks: LandmarkPoint[] | null | undefined,
  prevTarget?: Vec3,
  prevGripper = 1,
  config: Partial<HandMappingConfig> = {}
): HandGestureResult {
  const cfg = { ...DEFAULT_CONFIG, ...config };
  const fallbackTarget = prevTarget ?? { x: 0, y: 1.05, z: 0.85 };

  if (!landmarks || landmarks.length < 21) {
    return {
      detected: false,
      gesture: 'NONE',
      gestureLabel: 'No hand detected',
      palmCenter: { x: 0.5, y: 0.5, z: 0 },
      openness: prevGripper,
      pinchRatio: 1,
      precisionMode: false,
      gripperTarget: prevGripper,
      workspaceTarget: fallbackTarget,
      fingerExtensions: {
        thumb: false,
        index: false,
        middle: false,
        ring: false,
        pinky: false,
      },
    };
  }

  const wrist = landmarks[0];
  const thumbTip = landmarks[4];
  const thumbIp = landmarks[3];
  const indexMcp = landmarks[5];
  const indexPip = landmarks[6];
  const indexTip = landmarks[8];
  const middleMcp = landmarks[9];
  const middlePip = landmarks[10];
  const middleTip = landmarks[12];
  const ringPip = landmarks[14];
  const ringTip = landmarks[16];
  const pinkyMcp = landmarks[17];
  const pinkyPip = landmarks[18];
  const pinkyTip = landmarks[20];

  // Palm center (average of wrist, index MCP, middle MCP, pinky MCP)
  const palmX = (wrist.x + indexMcp.x + middleMcp.x + pinkyMcp.x) / 4;
  const palmY = (wrist.y + indexMcp.y + middleMcp.y + pinkyMcp.y) / 4;
  const palmZ = (wrist.z + indexMcp.z + middleMcp.z + pinkyMcp.z) / 4;

  // Palm reference scale (distance from wrist to middle MCP)
  const palmScale = Math.max(0.05, dist2D(wrist, middleMcp));

  // Finger extension ratios relative to wrist vs PIP joint
  const indexExtended = dist2D(wrist, indexTip) > dist2D(wrist, indexPip) * 1.12;
  const middleExtended = dist2D(wrist, middleTip) > dist2D(wrist, middlePip) * 1.12;
  const ringExtended = dist2D(wrist, ringTip) > dist2D(wrist, ringPip) * 1.12;
  const pinkyExtended = dist2D(wrist, pinkyTip) > dist2D(wrist, pinkyPip) * 1.12;
  const thumbExtended = dist2D(pinkyMcp, thumbTip) > dist2D(pinkyMcp, thumbIp) * 1.08;

  const extendedCount =
    Number(indexExtended) +
    Number(middleExtended) +
    Number(ringExtended) +
    Number(pinkyExtended);

  // Average tip-to-wrist ratio normalized by palm scale
  const avgTipNorm =
    (dist2D(wrist, indexTip) +
      dist2D(wrist, middleTip) +
      dist2D(wrist, ringTip) +
      dist2D(wrist, pinkyTip)) /
    (4 * palmScale);

  const openness = clamp((avgTipNorm - 0.95) / 0.95, 0, 1);

  // Pinch distance between thumb tip and index tip normalized by palm scale
  const pinchRatio = dist3D(thumbTip, indexTip) / palmScale;
  const isPinching = pinchRatio < 0.36 && (middleExtended || ringExtended || openness > 0.32);

  let gesture: GestureType = 'POINT_TRACK';
  let gestureLabel = 'Tracking Hand';
  let gripperTarget = prevGripper;
  let precisionMode = false;

  if (isPinching) {
    gesture = 'PINCH_PRECISION';
    gestureLabel = 'Pinch · Precision Mode';
    precisionMode = true;
    // Maintain current gripper state or half-closed for precision placement
    gripperTarget = prevGripper;
  } else if (extendedCount >= 3 || openness > 0.65) {
    gesture = 'OPEN_PALM';
    gestureLabel = 'Open Palm · Gripper Open';
    gripperTarget = 1;
  } else if (extendedCount === 0 && openness < 0.35) {
    gesture = 'CLOSED_FIST';
    gestureLabel = 'Closed Fist · Gripper Closed';
    gripperTarget = 0;
  } else {
    gesture = 'POINT_TRACK';
    gestureLabel = 'Hand Tracking';
  }

  // Map normalized palm coordinates [0..1] into robot workspace bounds
  // Mirror X for natural webcam ergonomics (moving hand right moves robot right)
  const normX = cfg.mirrorX ? 1 - palmX : palmX;
  const normY = 1 - palmY; // Raising hand (smaller screen Y) raises robot (+Y)

  // Map apparent palm scale (0.12 far .. 0.30 close) to Z reach
  const depthNorm = clamp((palmScale - 0.12) / 0.18, 0, 1);

  const mappedX =
    WORKSPACE_BOUNDS.minX +
    clamp((normX - 0.15) / 0.7, 0, 1) *
      (WORKSPACE_BOUNDS.maxX - WORKSPACE_BOUNDS.minX);
  const mappedY =
    WORKSPACE_BOUNDS.minY +
    clamp((normY - 0.15) / 0.7, 0, 1) *
      (WORKSPACE_BOUNDS.maxY - WORKSPACE_BOUNDS.minY);
  const mappedZ =
    WORKSPACE_BOUNDS.minZ +
    (1 - depthNorm) * (WORKSPACE_BOUNDS.maxZ - WORKSPACE_BOUNDS.minZ) * 0.65 +
    0.18;

  const rawTarget: Vec3 = {
    x: clamp(mappedX, WORKSPACE_BOUNDS.minX, WORKSPACE_BOUNDS.maxX),
    y: clamp(mappedY, WORKSPACE_BOUNDS.minY, WORKSPACE_BOUNDS.maxY),
    z: clamp(mappedZ, WORKSPACE_BOUNDS.minZ, WORKSPACE_BOUNDS.maxZ),
  };

  // In precision mode, attenuate delta relative to previous target
  const workspaceTarget: Vec3 =
    precisionMode && prevTarget
      ? {
          x: clamp(
            prevTarget.x + (rawTarget.x - prevTarget.x) * cfg.precisionScale,
            WORKSPACE_BOUNDS.minX,
            WORKSPACE_BOUNDS.maxX
          ),
          y: clamp(
            prevTarget.y + (rawTarget.y - prevTarget.y) * cfg.precisionScale,
            WORKSPACE_BOUNDS.minY,
            WORKSPACE_BOUNDS.maxY
          ),
          z: clamp(
            prevTarget.z + (rawTarget.z - prevTarget.z) * cfg.precisionScale,
            WORKSPACE_BOUNDS.minZ,
            WORKSPACE_BOUNDS.maxZ
          ),
        }
      : rawTarget;

  return {
    detected: true,
    gesture,
    gestureLabel,
    palmCenter: { x: palmX, y: palmY, z: palmZ },
    openness,
    pinchRatio,
    precisionMode,
    gripperTarget,
    workspaceTarget,
    fingerExtensions: {
      thumb: thumbExtended,
      index: indexExtended,
      middle: middleExtended,
      ring: ringExtended,
      pinky: pinkyExtended,
    },
  };
}

/**
 * Generates a realistic 21-point hand skeleton for the Virtual Hand Pad
 * so simulated gestures pass through the exact same computer-vision classifier.
 */
export function generateSyntheticHandLandmarks(
  centerX: number, // [0..1]
  centerY: number, // [0..1]
  depthScale = 0.21, // controls apparent palm size (~0.12..0.30)
  openness = 1, // 0 = closed fist, 1 = open palm
  pinching = false
): LandmarkPoint[] {
  const s = clamp(depthScale, 0.12, 0.3);
  const cx = clamp(centerX, 0.1, 0.9);
  const cy = clamp(centerY, 0.1, 0.9);

  // Wrist at bottom of palm
  const wrist: LandmarkPoint = { x: cx, y: cy + s * 0.55, z: 0 };

  const fingerOffsets = [-0.26, -0.09, 0.09, 0.25];
  const fingerLengths = [0.75, 0.85, 0.78, 0.62];

  const points: LandmarkPoint[] = new Array(21);
  points[0] = wrist;

  // Thumb (1..4)
  const thumbSpread = pinching ? 0.14 : 0.38 * openness + 0.16;
  points[1] = { x: cx - s * 0.22, y: cy + s * 0.36, z: -0.01 };
  points[2] = { x: cx - s * 0.34, y: cy + s * 0.18, z: -0.02 };
  points[3] = {
    x: cx - s * (0.28 + thumbSpread * 0.35),
    y: cy + s * (pinching ? -0.15 : 0.02),
    z: -0.02,
  };
  points[4] = pinching
    ? { x: cx - s * 0.14, y: cy - s * 0.32, z: -0.03 }
    : {
        x: cx - s * (0.25 + thumbSpread * 0.55),
        y: cy - s * (0.14 * openness),
        z: -0.03,
      };

  // Index, Middle, Ring, Pinky (each 4 landmarks: MCP, PIP, DIP, TIP)
  for (let f = 0; f < 4; f++) {
    const baseIndex = 5 + f * 4;
    const xOff = fingerOffsets[f] * s;
    const mcp: LandmarkPoint = { x: cx + xOff, y: cy - s * 0.15, z: 0 };

    // When pinching, index bends toward thumb while middle/ring/pinky stay open
    const isIndexPinch = f === 0 && pinching;
    const fOpen = isIndexPinch ? 0.55 : openness;
    const len = fingerLengths[f] * s;

    const pip: LandmarkPoint = {
      x: mcp.x + xOff * 0.15 * fOpen,
      y: mcp.y - len * (0.42 * fOpen - 0.05 * (1 - fOpen)),
      z: -0.01 * (1 - fOpen),
    };
    const dip: LandmarkPoint = {
      x: isIndexPinch ? cx - s * 0.11 : mcp.x + xOff * 0.22 * fOpen,
      y: isIndexPinch
        ? cy - s * 0.35
        : pip.y - len * (0.32 * fOpen - 0.14 * (1 - fOpen)),
      z: -0.02 * (1 - fOpen),
    };
    const tip: LandmarkPoint = {
      x: isIndexPinch ? cx - s * 0.13 : mcp.x + xOff * 0.28 * fOpen,
      y: isIndexPinch
        ? cy - s * 0.33
        : dip.y - len * (0.28 * fOpen - 0.22 * (1 - fOpen)),
      z: -0.03 * (1 - fOpen),
    };

    points[baseIndex] = mcp;
    points[baseIndex + 1] = pip;
    points[baseIndex + 2] = dip;
    points[baseIndex + 3] = tip;
  }

  return points;
}
