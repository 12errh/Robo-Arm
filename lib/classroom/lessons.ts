import { HOME_JOINTS, type JointAnglesDeg } from '@/lib/robotics/kinematics';
import type { GestureType } from '@/lib/robotics/gestures';

export type MissionId = 'meet' | 'reach' | 'place' | 'hand' | 'automate';

export interface Mission {
  id: MissionId;
  order: number;
  title: string;
  tagline: string;
  duration: string;
  concept: string;
  goal: string;
  steps: string[];
  tip: string;
  controlTab: 'move' | 'pick' | 'hand' | 'view';
  actionLabel: string;
  /** Teacher-facing objective and question for discussion. */
  teacherNote: string;
  discussionQuestion: string;
}

export const MISSIONS: Mission[] = [
  {
    id: 'meet',
    order: 1,
    title: 'Wake the robot',
    tagline: 'Meet the six-axis arm',
    duration: '3 min',
    concept: 'Joints and degrees of freedom',
    goal: 'Move any joint at least 10° away from the Home pose.',
    steps: [
      'Open Move controls.',
      'Hold an arrow or drag the blue target in the scene.',
      'Watch the joint angles change in the status strip.',
    ],
    tip: 'Press Home at any time to bring the arm back to its starting pose.',
    controlTab: 'move',
    actionLabel: 'Open Move controls',
    teacherNote:
      'Students identify the six joints and observe how each rotation changes the tool position.',
    discussionQuestion: 'Which joint changes the arm’s height the most?',
  },
  {
    id: 'reach',
    order: 2,
    title: 'Reach for a payload',
    tagline: 'Position, then grasp',
    duration: '4 min',
    concept: 'Tool centre point (TCP) and gripper control',
    goal: 'Close the gripper around any payload on the bench.',
    steps: [
      'Use “Move above a payload” to bring the tool close.',
      'Wait until the arm arrives above the object.',
      'Close the gripper to pick it up.',
    ],
    tip: 'You can also steer the target yourself on the Pick tab — blue X, Y and Z sliders move the tool.',
    controlTab: 'pick',
    actionLabel: 'Open Pick controls',
    teacherNote:
      'Students relate Cartesian position (X, Y, Z) to the visual position of the end effector.',
    discussionQuestion: 'Why do you need to lower the arm before closing the gripper?',
  },
  {
    id: 'place',
    order: 3,
    title: 'Deliver it to a station',
    tagline: 'Carry, align, release',
    duration: '4 min',
    concept: 'Pick-and-place sequencing',
    goal: 'Place one payload onto a docking station.',
    steps: [
      'With a payload held, use “Fly to matching station”.',
      'Wait until the arm reaches the station.',
      'Open the gripper to release the payload.',
    ],
    tip: 'Each payload has a matching station letter and colour. Accuracy is shown in millimetres.',
    controlTab: 'pick',
    actionLabel: 'Open Pick controls',
    teacherNote:
      'Students sequence carry and release actions and compare placement accuracy across attempts.',
    discussionQuestion: 'What would make the placement more accurate?',
  },
  {
    id: 'hand',
    order: 4,
    title: 'Control it with your hand',
    tagline: 'No camera needed',
    duration: '3 min',
    concept: 'Gesture mapping and human–robot interfaces',
    goal: 'Make a Fist gesture on the virtual pad to close the gripper.',
    steps: [
      'Open the Hand tab. The virtual pad works without a camera.',
      'Drag the pad to steer the arm.',
      'Tap Fist to close the gripper — or enable the camera if you choose.',
    ],
    tip: 'The camera is optional and always off by default. Video is processed on this device and never uploaded or recorded.',
    controlTab: 'hand',
    actionLabel: 'Open Hand controls',
    teacherNote:
      'Students compare discrete controls with a natural gesture interface and discuss sensor privacy.',
    discussionQuestion: 'When is a hand gesture better than a button or slider?',
  },
  {
    id: 'automate',
    order: 5,
    title: 'Automate the job',
    tagline: 'Watch the robot work',
    duration: '3 min',
    concept: 'Automation and repeatability',
    goal: 'Run the automatic pick-and-place sequence and place one payload.',
    steps: [
      'Press “Run auto demo” below.',
      'Watch the arm approach, grasp, carry and release independently.',
      'Check the placed count in the Pick tab.',
    ],
    tip: 'Automation follows the same motions you practised manually — a robot program repeats them without getting tired.',
    controlTab: 'pick',
    actionLabel: 'Run auto demo',
    teacherNote:
      'Students contrast manual teleoperation with a stored automated sequence and identify each phase.',
    discussionQuestion: 'What could go wrong if a person walked into the robot’s path?',
  },
];

export function getMission(id: MissionId | null | undefined): Mission | null {
  if (!id) return null;
  return MISSIONS.find((mission) => mission.id === id) ?? null;
}

export interface ClassroomSnapshot {
  joints: JointAnglesDeg;
  graspedObjectId: string | null;
  placedCount: number;
  autoDemoStep: string | null;
  inputSource: 'webcam' | 'virtual' | 'manual';
  handDetected: boolean;
  handGesture: GestureType;
  handGripperTarget: number;
}

export interface EvaluationContext {
  autoStarted: boolean;
  placedAtAutoStart: number | null;
}

export const EMPTY_CONTEXT: EvaluationContext = {
  autoStarted: false,
  placedAtAutoStart: null,
};

export function jointDeviationFromHome(joints: JointAnglesDeg): number {
  const keys: Array<keyof JointAnglesDeg> = ['j1', 'j2', 'j3', 'j4', 'j5', 'j6'];
  return keys.reduce(
    (max, key) => Math.max(max, Math.abs(joints[key] - HOME_JOINTS[key])),
    0
  );
}

/** Pure completion rule for a mission, shared by the app and the unit tests. */
export function isMissionObjectiveMet(
  missionId: MissionId,
  snapshot: ClassroomSnapshot,
  ctx: EvaluationContext = EMPTY_CONTEXT
): boolean {
  switch (missionId) {
    case 'meet':
      return jointDeviationFromHome(snapshot.joints) >= 10;
    case 'reach':
      return snapshot.graspedObjectId !== null;
    case 'place':
      return snapshot.placedCount >= 1;
    case 'hand':
      return (
        snapshot.inputSource !== 'manual' &&
        snapshot.handDetected &&
        (snapshot.handGesture === 'CLOSED_FIST' ||
          snapshot.handGripperTarget < 0.35)
      );
    case 'automate':
      return (
        ctx.autoStarted &&
        ctx.placedAtAutoStart !== null &&
        snapshot.autoDemoStep !== null &&
        snapshot.placedCount > ctx.placedAtAutoStart
      );
    default:
      return false;
  }
}

export const CLASSROOM_STORAGE_KEY = 'roboverse:classroom:v1';

export interface ClassroomProgress {
  onboarded: boolean;
  completed: MissionId[];
  activeMissionId: MissionId | null;
  updatedAt: string | null;
}

export const EMPTY_PROGRESS: ClassroomProgress = {
  onboarded: false,
  completed: [],
  activeMissionId: null,
  updatedAt: null,
};

const MISSION_IDS = new Set<string>(MISSIONS.map((mission) => mission.id));

export function parseProgress(raw: unknown): ClassroomProgress {
  let value: unknown = raw;
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw);
    } catch {
      return { ...EMPTY_PROGRESS, completed: [] };
    }
  }
  if (!value || typeof value !== 'object') {
    return { ...EMPTY_PROGRESS, completed: [] };
  }
  const record = value as Record<string, unknown>;
  const completed = Array.isArray(record.completed)
    ? Array.from(
        new Set(
          record.completed.filter(
            (entry): entry is MissionId =>
              typeof entry === 'string' && MISSION_IDS.has(entry)
          )
        )
      )
    : [];
  completed.sort(
    (a, b) => (getMission(a)?.order ?? 99) - (getMission(b)?.order ?? 99)
  );
  const active =
    typeof record.activeMissionId === 'string' &&
    MISSION_IDS.has(record.activeMissionId)
      ? (record.activeMissionId as MissionId)
      : null;
  return {
    onboarded: record.onboarded === true,
    completed,
    activeMissionId: active,
    updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : null,
  };
}

export function serializeProgress(progress: ClassroomProgress): string {
  return JSON.stringify(progress);
}

export function markOnboarded(progress: ClassroomProgress): ClassroomProgress {
  return {
    ...progress,
    onboarded: true,
    updatedAt: new Date().toISOString(),
  };
}

export function setActiveMission(
  progress: ClassroomProgress,
  missionId: MissionId | null
): ClassroomProgress {
  return {
    ...progress,
    activeMissionId: missionId,
    updatedAt: new Date().toISOString(),
  };
}

export function completeMission(
  progress: ClassroomProgress,
  missionId: MissionId
): ClassroomProgress {
  if (progress.completed.includes(missionId)) return progress;
  const completed = [...progress.completed, missionId].sort(
    (a, b) => (getMission(a)?.order ?? 99) - (getMission(b)?.order ?? 99)
  );
  return {
    ...progress,
    onboarded: true,
    completed,
    updatedAt: new Date().toISOString(),
  };
}

export function nextMissionId(progress: ClassroomProgress): MissionId | null {
  const next = MISSIONS.find(
    (mission) => !progress.completed.includes(mission.id)
  );
  return next?.id ?? null;
}

export function resetProgress(
  progress: ClassroomProgress,
  keepOnboarded = true
): ClassroomProgress {
  return {
    onboarded: keepOnboarded ? progress.onboarded : false,
    completed: [],
    activeMissionId: null,
    updatedAt: new Date().toISOString(),
  };
}
