export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface JointAnglesDeg {
  j1: number; // Base yaw (-170 to 170 deg)
  j2: number; // Shoulder pitch (-95 to 95 deg)
  j3: number; // Elbow pitch (-110 to 85 deg)
  j4: number; // Forearm roll (-180 to 180 deg)
  j5: number; // Wrist pitch (-120 to 120 deg)
  j6: number; // Flange roll (-180 to 180 deg)
}

export interface JointLimit {
  min: number;
  max: number;
  label: string;
  axis: string;
}

export const JOINT_LIMITS: Record<keyof JointAnglesDeg, JointLimit> = {
  j1: { min: -170, max: 170, label: 'Base Yaw', axis: 'Y' },
  j2: { min: -95, max: 95, label: 'Shoulder Pitch', axis: 'X' },
  j3: { min: -110, max: 85, label: 'Elbow Pitch', axis: 'X' },
  j4: { min: -180, max: 180, label: 'Forearm Roll', axis: 'Z' },
  j5: { min: -120, max: 120, label: 'Wrist Pitch', axis: 'X' },
  j6: { min: -180, max: 180, label: 'Flange Roll', axis: 'Y' },
};

// Exact link offsets derived from public/models/robot-arm.glb node hierarchy (in meters)
export const ROBOT_GEOMETRY = {
  basePos: { x: 0, y: 0.55, z: -0.55 },
  shoulderOffsetInAxis1: { x: 0, y: 0.52000004, z: 0.20000002 },
  elbowOffsetInAxis2: { x: 0, y: 1.01881039, z: 0.25401798 },
  axis4OffsetInAxis3: { x: 0, y: 0.18766069, z: 0.02972255 },
  axis5OffsetInAxis4: { x: 0, y: -0.18459272, z: 1.16547227 },
  axis6OffsetInAxis5: { x: 0, y: -0.16999996, z: 0 },
  tcpOffsetInAxis6: { x: 0, y: -0.255, z: 0 },
} as const;

export const LINK_LENGTHS = {
  a1: ROBOT_GEOMETRY.shoulderOffsetInAxis1.z,
  L2: Math.hypot(
    ROBOT_GEOMETRY.elbowOffsetInAxis2.y,
    ROBOT_GEOMETRY.elbowOffsetInAxis2.z
  ),
  alpha2: Math.atan2(
    ROBOT_GEOMETRY.elbowOffsetInAxis2.z,
    ROBOT_GEOMETRY.elbowOffsetInAxis2.y
  ),
  forearmY:
    ROBOT_GEOMETRY.axis4OffsetInAxis3.y + ROBOT_GEOMETRY.axis5OffsetInAxis4.y,
  forearmZ:
    ROBOT_GEOMETRY.axis4OffsetInAxis3.z + ROBOT_GEOMETRY.axis5OffsetInAxis4.z,
  L3: Math.hypot(
    ROBOT_GEOMETRY.axis4OffsetInAxis3.y + ROBOT_GEOMETRY.axis5OffsetInAxis4.y,
    ROBOT_GEOMETRY.axis4OffsetInAxis3.z + ROBOT_GEOMETRY.axis5OffsetInAxis4.z
  ),
  alpha3: Math.atan2(
    ROBOT_GEOMETRY.axis4OffsetInAxis3.z + ROBOT_GEOMETRY.axis5OffsetInAxis4.z,
    ROBOT_GEOMETRY.axis4OffsetInAxis3.y + ROBOT_GEOMETRY.axis5OffsetInAxis4.y
  ),
  L_tool:
    Math.abs(ROBOT_GEOMETRY.axis6OffsetInAxis5.y) +
    Math.abs(ROBOT_GEOMETRY.tcpOffsetInAxis6.y),
};

export const WORKSPACE_BOUNDS = {
  minX: 0.5,
  maxX: 1.2,
  minY: 0.64,
  maxY: 1.62,
  minZ: 0.25,
  maxZ: 1.12,
  workbenchY: 0.64,
};

export const HOME_JOINTS: JointAnglesDeg = {
  j1: 38,
  j2: 6,
  j3: 18,
  j4: 0,
  j5: -24,
  j6: 0,
};

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function clampJoints(joints: JointAnglesDeg): JointAnglesDeg {
  return {
    j1: clamp(joints.j1, JOINT_LIMITS.j1.min, JOINT_LIMITS.j1.max),
    j2: clamp(joints.j2, JOINT_LIMITS.j2.min, JOINT_LIMITS.j2.max),
    j3: clamp(joints.j3, JOINT_LIMITS.j3.min, JOINT_LIMITS.j3.max),
    j4: clamp(joints.j4, JOINT_LIMITS.j4.min, JOINT_LIMITS.j4.max),
    j5: clamp(joints.j5, JOINT_LIMITS.j5.min, JOINT_LIMITS.j5.max),
    j6: clamp(joints.j6, JOINT_LIMITS.j6.min, JOINT_LIMITS.j6.max),
  };
}

function rotateX(v: Vec3, rad: number): Vec3 {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: v.x, y: v.y * c - v.z * s, z: v.y * s + v.z * c };
}

function rotateY(v: Vec3, rad: number): Vec3 {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: v.x * c + v.z * s, y: v.y, z: -v.x * s + v.z * c };
}

function rotateZ(v: Vec3, rad: number): Vec3 {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c, z: v.z };
}

function addVec(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export interface FKResult {
  jointPositions: {
    base: Vec3;
    shoulder: Vec3;
    elbow: Vec3;
    wrist: Vec3;
    flange: Vec3;
    tcp: Vec3;
  };
  tcp: Vec3;
  toolDirection: Vec3; // unit vector pointing out of the gripper
  reachFromShoulder: number;
}

/**
 * Exact 6-DOF Forward Kinematics matching the transform hierarchy of robot-arm.glb.
 */
export function forwardKinematics(rawJoints: JointAnglesDeg): FKResult {
  const j = clampJoints(rawJoints);
  const r1 = j.j1 * DEG2RAD;
  const r2 = j.j2 * DEG2RAD;
  const r3 = j.j3 * DEG2RAD;
  const r4 = j.j4 * DEG2RAD;
  const r5 = j.j5 * DEG2RAD;
  const r6 = j.j6 * DEG2RAD;

  // Build points from the tip back or chain rotations forward.
  // Chain transform helper: apply local rotation then parent rotations.
  const applyFromAxis6 = (p: Vec3) =>
    rotateY(
      rotateX(
        rotateZ(
          rotateX(rotateX(rotateY(p, r6), r5), r4), // wait: inner-most first!
          0
        ),
        0
      ),
      0
    );
  void applyFromAxis6;

  // Compute each joint position in world space by composing transformations from root -> leaf
  const base: Vec3 = { ...ROBOT_GEOMETRY.basePos };

  const shoulderLocal = ROBOT_GEOMETRY.shoulderOffsetInAxis1;
  const shoulder = addVec(base, rotateY(shoulderLocal, r1));

  const elbowInAxis1 = addVec(
    shoulderLocal,
    rotateX(ROBOT_GEOMETRY.elbowOffsetInAxis2, r2)
  );
  const elbow = addVec(base, rotateY(elbowInAxis1, r1));

  // axis4 -> axis5 -> axis6 -> tcp
  const tcpInAxis5 = addVec(
    ROBOT_GEOMETRY.axis6OffsetInAxis5,
    rotateY(ROBOT_GEOMETRY.tcpOffsetInAxis6, r6)
  );
  const flangeInAxis5 = ROBOT_GEOMETRY.axis6OffsetInAxis5;

  const tcpInAxis4 = addVec(
    ROBOT_GEOMETRY.axis5OffsetInAxis4,
    rotateX(tcpInAxis5, r5)
  );
  const flangeInAxis4 = addVec(
    ROBOT_GEOMETRY.axis5OffsetInAxis4,
    rotateX(flangeInAxis5, r5)
  );
  const wristInAxis4 = ROBOT_GEOMETRY.axis5OffsetInAxis4;

  const tcpInAxis3 = addVec(
    ROBOT_GEOMETRY.axis4OffsetInAxis3,
    rotateZ(tcpInAxis4, r4)
  );
  const flangeInAxis3 = addVec(
    ROBOT_GEOMETRY.axis4OffsetInAxis3,
    rotateZ(flangeInAxis4, r4)
  );
  const wristInAxis3 = addVec(
    ROBOT_GEOMETRY.axis4OffsetInAxis3,
    rotateZ(wristInAxis4, r4)
  );

  const tcpInAxis2 = addVec(
    ROBOT_GEOMETRY.elbowOffsetInAxis2,
    rotateX(tcpInAxis3, r3)
  );
  const flangeInAxis2 = addVec(
    ROBOT_GEOMETRY.elbowOffsetInAxis2,
    rotateX(flangeInAxis3, r3)
  );
  const wristInAxis2 = addVec(
    ROBOT_GEOMETRY.elbowOffsetInAxis2,
    rotateX(wristInAxis3, r3)
  );

  const tcpInAxis1 = addVec(shoulderLocal, rotateX(tcpInAxis2, r2));
  const flangeInAxis1 = addVec(shoulderLocal, rotateX(flangeInAxis2, r2));
  const wristInAxis1 = addVec(shoulderLocal, rotateX(wristInAxis2, r2));

  const wrist = addVec(base, rotateY(wristInAxis1, r1));
  const flange = addVec(base, rotateY(flangeInAxis1, r1));
  const tcp = addVec(base, rotateY(tcpInAxis1, r1));

  // Tool pointing vector (local -Y of axis_6)
  const dir5 = rotateX({ x: 0, y: -1, z: 0 }, r5);
  const dir4 = rotateZ(dir5, r4);
  const dir3 = rotateX(dir4, r3);
  const dir2 = rotateX(dir3, r2);
  const toolDirection = rotateY(dir2, r1);

  const reachFromShoulder = Math.hypot(
    wrist.x - shoulder.x,
    wrist.y - shoulder.y,
    wrist.z - shoulder.z
  );

  return {
    jointPositions: { base, shoulder, elbow, wrist, flange, tcp },
    tcp,
    toolDirection,
    reachFromShoulder,
  };
}

export interface IKResult {
  joints: JointAnglesDeg;
  reachable: boolean;
  clampedTarget: Vec3;
  errorMeters: number;
  fk: FKResult;
}

/**
 * Analytical 6-DOF Inverse Kinematics solver (elbow-up configuration).
 * Keeps J4 = 0 so the wrist moves cleanly in the sagittal plane while J5 maintains
 * vertical/pitched tool orientation and J6 controls tool yaw/roll.
 */
export function inverseKinematics(
  target: Vec3,
  toolPitchDeg = 0,
  toolRollDeg = 0
): IKResult {
  const phi = clamp(toolPitchDeg, -45, 45) * DEG2RAD;
  const dz = target.z - ROBOT_GEOMETRY.basePos.z;
  const dx = target.x - ROBOT_GEOMETRY.basePos.x;

  // Base yaw J1
  let j1Rad = Math.atan2(dx, dz);
  j1Rad = clamp(
    j1Rad,
    JOINT_LIMITS.j1.min * DEG2RAD,
    JOINT_LIMITS.j1.max * DEG2RAD
  );

  const rTarget = Math.hypot(dx, dz);
  const rWrist = rTarget + LINK_LENGTHS.L_tool * Math.sin(phi);
  const yWrist = target.y + LINK_LENGTHS.L_tool * Math.cos(phi);

  const shoulderY =
    ROBOT_GEOMETRY.basePos.y + ROBOT_GEOMETRY.shoulderOffsetInAxis1.y;
  const dr = rWrist - LINK_LENGTHS.a1;
  const dy = yWrist - shoulderY;

  const minReach = Math.abs(LINK_LENGTHS.L2 - LINK_LENGTHS.L3) + 0.08;
  const maxReach = LINK_LENGTHS.L2 + LINK_LENGTHS.L3 - 0.03;

  const rawDist = Math.hypot(dr, dy);
  const reachable = rawDist >= minReach && rawDist <= maxReach;
  const dist = clamp(rawDist, minReach, maxReach);

  // Target direction in sagittal plane from shoulder (angle from +Y toward +Z)
  const gamma = Math.atan2(dr, dy);

  // Law of cosines for elbow-up solution
  const cosBeta = clamp(
    (LINK_LENGTHS.L2 * LINK_LENGTHS.L2 +
      dist * dist -
      LINK_LENGTHS.L3 * LINK_LENGTHS.L3) /
      (2 * LINK_LENGTHS.L2 * dist),
    -1,
    1
  );
  const beta = Math.acos(cosBeta);

  const cosKappa = clamp(
    (LINK_LENGTHS.L2 * LINK_LENGTHS.L2 +
      LINK_LENGTHS.L3 * LINK_LENGTHS.L3 -
      dist * dist) /
      (2 * LINK_LENGTHS.L2 * LINK_LENGTHS.L3),
    -1,
    1
  );
  const kappa = Math.acos(cosKappa);

  const j2Rad = gamma - beta - LINK_LENGTHS.alpha2;
  const j3Rad = LINK_LENGTHS.alpha2 - LINK_LENGTHS.alpha3 + Math.PI - kappa;
  const j5Rad = phi - j2Rad - j3Rad;

  const rawJoints: JointAnglesDeg = {
    j1: j1Rad * RAD2DEG,
    j2: j2Rad * RAD2DEG,
    j3: j3Rad * RAD2DEG,
    j4: 0,
    j5: j5Rad * RAD2DEG,
    j6: toolRollDeg,
  };

  const joints = clampJoints(rawJoints);
  const fk = forwardKinematics(joints);
  const errorMeters = Math.hypot(
    fk.tcp.x - target.x,
    fk.tcp.y - target.y,
    fk.tcp.z - target.z
  );

  // Compute clamped target if original was unreachable
  const scale = rawDist > 1e-6 ? dist / rawDist : 1;
  const clampedR = LINK_LENGTHS.a1 + dr * scale - LINK_LENGTHS.L_tool * Math.sin(phi);
  const clampedY = shoulderY + dy * scale - LINK_LENGTHS.L_tool * Math.cos(phi);
  const clampedTarget: Vec3 = {
    x: ROBOT_GEOMETRY.basePos.x + clampedR * Math.sin(j1Rad),
    y: clampedY,
    z: ROBOT_GEOMETRY.basePos.z + clampedR * Math.cos(j1Rad),
  };

  return {
    joints,
    reachable: reachable && errorMeters < 0.03,
    clampedTarget,
    errorMeters,
    fk,
  };
}

export function clampWorkspaceTarget(pos: Vec3): Vec3 {
  return {
    x: clamp(pos.x, WORKSPACE_BOUNDS.minX, WORKSPACE_BOUNDS.maxX),
    y: clamp(pos.y, WORKSPACE_BOUNDS.minY, WORKSPACE_BOUNDS.maxY),
    z: clamp(pos.z, WORKSPACE_BOUNDS.minZ, WORKSPACE_BOUNDS.maxZ),
  };
}

export function dampValue(
  current: number,
  target: number,
  lambda: number,
  dt: number
): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export function dampJoints(
  current: JointAnglesDeg,
  target: JointAnglesDeg,
  lambda: number,
  dt: number
): JointAnglesDeg {
  return {
    j1: dampValue(current.j1, target.j1, lambda, dt),
    j2: dampValue(current.j2, target.j2, lambda, dt),
    j3: dampValue(current.j3, target.j3, lambda, dt),
    j4: dampValue(current.j4, target.j4, lambda, dt),
    j5: dampValue(current.j5, target.j5, lambda, dt),
    j6: dampValue(current.j6, target.j6, lambda, dt),
  };
}
