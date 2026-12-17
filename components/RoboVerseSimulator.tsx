'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  forwardKinematics,
  HOME_JOINTS,
  type JointAnglesDeg,
  type Vec3,
} from '@/lib/robotics/kinematics';
import { createInitialObjects } from '@/lib/robotics/physics';
import {
  RoboVerseScene,
  type CameraPreset,
  type SceneTelemetry,
} from '@/lib/robotics/robotScene';
import type { HandGestureResult } from '@/lib/robotics/gestures';
import ControlDrawer, {
  type DrawerTab,
  type JogDirection,
  type JogSpeed,
} from './ControlDrawer';
import HandTrackerPanel from './HandTrackerPanel';
import ScienceLabModal, { type ActiveModal } from './ScienceLabModal';
import ClassroomDock, {
  MissionCelebration,
  MissionCoach,
} from './classroom/ClassroomDock';
import MissionBoardModal from './classroom/MissionBoardModal';
import TeacherGuideModal from './classroom/TeacherGuideModal';
import WelcomeModal from './classroom/WelcomeModal';
import CameraConsentModal from './classroom/CameraConsentModal';
import {
  CLASSROOM_STORAGE_KEY,
  EMPTY_CONTEXT,
  EMPTY_PROGRESS,
  MISSIONS,
  completeMission,
  getMission,
  isMissionObjectiveMet,
  markOnboarded,
  nextMissionId,
  parseProgress,
  resetProgress,
  serializeProgress,
  setActiveMission,
  type ClassroomProgress,
  type ClassroomSnapshot,
  type EvaluationContext,
  type MissionId,
} from '@/lib/classroom/lessons';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/hooks/use-mobile';

const INITIAL_FK = forwardKinematics(HOME_JOINTS);

const INITIAL_TELEMETRY: SceneTelemetry = {
  joints: { ...HOME_JOINTS },
  tcp: { ...INITIAL_FK.tcp },
  target: { ...INITIAL_FK.tcp },
  gripperOpen: 1,
  reachable: true,
  graspedObjectId: null,
  nearestObjectId: null,
  placedCount: 0,
  objects: createInitialObjects(),
  modelLoaded: false,
  modelSource: 'procedural',
  autoDemoStep: null,
};

const INITIAL_HAND_STATE: HandGestureResult = {
  detected: false,
  gesture: 'NONE',
  gestureLabel: 'Virtual Hand Ready',
  palmCenter: { x: 0.5, y: 0.45, z: 0 },
  openness: 1,
  pinchRatio: 1,
  precisionMode: false,
  gripperTarget: 1,
  workspaceTarget: { ...INITIAL_FK.tcp },
  fingerExtensions: {
    thumb: true,
    index: true,
    middle: true,
    ring: true,
    pinky: true,
  },
};

const ATTRACT_IDLE_MS = 45_000;

export default function RoboVerseSimulator() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<RoboVerseScene | null>(null);
  const reduceMotion = useReducedMotion();

  const [telemetry, setTelemetry] = useState<SceneTelemetry>(INITIAL_TELEMETRY);
  const [handState, setHandState] = useState<HandGestureResult>(INITIAL_HAND_STATE);
  const [inputSource, setInputSource] = useState<'webcam' | 'virtual' | 'manual'>('virtual');

  // Camera intent is owned by this component; live/loading are reported by the
  // tracker. Keeping intent separate stops a status report from toggling the
  // camera off while it is still starting.
  const [webcamEnabled, setWebcamEnabled] = useState(false);
  const [webcamLive, setWebcamLive] = useState(false);
  const [webcamLoading, setWebcamLoading] = useState(false);
  const [webcamError, setWebcamError] = useState<string | null>(null);

  const [precisionLocked, setPrecisionLocked] = useState(false);
  const [kinematicsOverlay, setKinematicsOverlay] = useState(false);
  const [activeModal, setActiveModal] = useState<ActiveModal>('none');

  // Single-drawer UI state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const isMobile = useIsMobile();
  const [activeTab, setActiveTab] = useState<DrawerTab>('move');
  const [jogSpeed, setJogSpeed] = useState<JogSpeed>('normal');
  const [cameraPreset, setCameraPresetState] = useState<CameraPreset>('overview');

  // Attract mode (kiosk idle orbit)
  const [attract, setAttract] = useState(false);

  // Fullscreen (View tab)
  const [fullscreenSupported, setFullscreenSupported] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Jog state shared by the drawer buttons and the keyboard
  const [activeJogs, setActiveJogs] = useState<JogDirection[]>([]);

  // Classroom layer: missions, onboarding, teacher tools and camera consent
  type ClassroomModal = 'none' | 'missions' | 'teacher' | 'camera-consent';
  const [progress, setProgress] = useState<ClassroomProgress>({
    ...EMPTY_PROGRESS,
    completed: [],
  });
  const [progressLoaded, setProgressLoaded] = useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [classroomModal, setClassroomModal] =
    useState<ClassroomModal>('none');
  const [cameraConsent, setCameraConsent] = useState<
    'unknown' | 'granted' | 'declined'
  >('unknown');
  const [celebration, setCelebration] = useState<MissionId | null>(null);
  const [autoCtx, setAutoCtx] = useState<EvaluationContext>(EMPTY_CONTEXT);

  const precisionLockedRef = useRef(precisionLocked);
  const handStateRef = useRef(handState);
  const webcamEnabledRef = useRef(webcamEnabled);
  const jogSpeedRef = useRef(jogSpeed);
  const activeJogRef = useRef<Set<JogDirection>>(new Set());
  const attractRef = useRef(attract);
  const rootRef = useRef<HTMLDivElement>(null);
  const drawerOpenRef = useRef(drawerOpen);
  const activeModalRef = useRef(activeModal);
  const autoDemoStepRef = useRef<string | null>(null);
  const overlayOpenRef = useRef(false);
  const teacherFromWelcomeRef = useRef(false);

  useEffect(() => {
    precisionLockedRef.current = precisionLocked;
    handStateRef.current = handState;
    webcamEnabledRef.current = webcamEnabled;
    jogSpeedRef.current = jogSpeed;
    attractRef.current = attract;
    drawerOpenRef.current = drawerOpen;
    activeModalRef.current = activeModal;
    autoDemoStepRef.current = telemetry.autoDemoStep;
    overlayOpenRef.current =
      welcomeOpen || classroomModal !== 'none' || celebration !== null;
  }, [
    precisionLocked,
    handState,
    webcamEnabled,
    jogSpeed,
    attract,
    drawerOpen,
    activeModal,
    telemetry.autoDemoStep,
    welcomeOpen,
    classroomModal,
    celebration,
  ]);

  // Restore saved classroom progress after hydration. Camera consent is
  // intentionally session-only so a shared classroom device asks each learner.
  useEffect(() => {
    let storedProgress: string | null = null;
    try {
      storedProgress = window.localStorage.getItem(CLASSROOM_STORAGE_KEY);
    } catch {
      // Storage can be blocked by school device policies; run in-memory.
    }
    const loaded = parseProgress(storedProgress);
    // Classroom state lives in localStorage, so it can only be restored after mount.
    setProgress(loaded);
    if (!loaded.onboarded) setWelcomeOpen(true);
    setProgressLoaded(true);
  }, []);

  useEffect(() => {
    if (!progressLoaded) return;
    try {
      window.localStorage.setItem(
        CLASSROOM_STORAGE_KEY,
        serializeProgress(progress)
      );
    } catch {
      // Progress still works for this session if storage is unavailable.
    }
  }, [progress, progressLoaded]);

  const activeMission = useMemo(
    () => getMission(progress.activeMissionId),
    [progress.activeMissionId]
  );
  const activeComplete = activeMission
    ? progress.completed.includes(activeMission.id)
    : false;
  const nextMission = useMemo(
    () => getMission(nextMissionId(progress)),
    [progress]
  );
  const classroomSnapshot = useMemo<ClassroomSnapshot>(
    () => ({
      joints: telemetry.joints,
      graspedObjectId: telemetry.graspedObjectId,
      placedCount: telemetry.placedCount,
      autoDemoStep: telemetry.autoDemoStep,
      inputSource,
      handDetected: handState.detected,
      handGesture: handState.gesture,
      handGripperTarget: handState.gripperTarget,
    }),
    [
      telemetry.joints,
      telemetry.graspedObjectId,
      telemetry.placedCount,
      telemetry.autoDemoStep,
      inputSource,
      handState.detected,
      handState.gesture,
      handState.gripperTarget,
    ]
  );

  // Complete the active mission the moment its objective is observed.
  useEffect(() => {
    if (!progressLoaded || !activeMission || activeComplete) return;
    if (!isMissionObjectiveMet(activeMission.id, classroomSnapshot, autoCtx)) {
      return;
    }
    // Completion is derived from live simulator telemetry rather than an event.
    setProgress((prev) =>
      prev.completed.includes(activeMission.id)
        ? prev
        : completeMission(prev, activeMission.id)
    );
    setCelebration(activeMission.id);
  }, [progressLoaded, activeMission, activeComplete, classroomSnapshot, autoCtx]);

  useEffect(() => {
    if (!celebration) return;
    const timer = window.setTimeout(() => setCelebration(null), 8000);
    return () => window.clearTimeout(timer);
  }, [celebration]);

  // Direct manipulation in the scene (jog, drag, tap) takes the arm back from
  // hand tracking and switches the input source to manual.
  const handleUserControl = useCallback(() => {
    if (webcamEnabledRef.current) {
      setWebcamError(null);
      setWebcamEnabled(false);
      setWebcamLive(false);
      setWebcamLoading(false);
    }
    setInputSource('manual');
  }, []);

  // Mount Three.js scene once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const controller = new RoboVerseScene(mount, {
      onTelemetry: (next) => {
        setTelemetry(next);
      },
      onUserControl: handleUserControl,
    });
    sceneRef.current = controller;

    return () => {
      controller.dispose();
      sceneRef.current = null;
    };
  }, [handleUserControl]);

  // Lens-shift the 3D scene away from the open control drawer so the arm,
  // workbench and pickable parts stay in the unobstructed part of the viewport.
  useEffect(() => {
    const root = rootRef.current;
    const scene = sceneRef.current;
    if (!root || !scene) return;
    const drawer = root.querySelector<HTMLElement>('[data-testid="control-drawer"]');
    if (!drawer) return;

    const apply = () => {
      if (!drawerOpenRef.current) {
        scene.setViewShift(0, 0);
        return;
      }
      const rect = drawer.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (vw >= 768) {
        // Left-anchored desktop drawer: pan the scene right into free space.
        const right = Math.min(rect.width * 0.46, vw * 0.13);
        scene.setViewShift(0, Math.round(right));
      } else {
        // Bottom sheet on phones: lift the scene so it centres above the sheet.
        const lift = Math.max(0, Math.min(0.44 * vh - rect.top * 0.5, vh * 0.34));
        scene.setViewShift(Math.round(lift), 0);
      }
    };

    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(drawer);
    window.addEventListener('resize', apply);
    const settle = window.setTimeout(apply, 330);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', apply);
      window.clearTimeout(settle);
    };
  }, [drawerOpen, isMobile]);

  // ── Jog engine ──────────────────────────────────────────────────────────
  const syncActiveJogs = useCallback(() => {
    setActiveJogs(Array.from(activeJogRef.current));
  }, []);

  const startJog = useCallback(
    (direction: JogDirection) => {
      if (attractRef.current) return;
      if (activeJogRef.current.has(direction)) return;
      activeJogRef.current.add(direction);
      syncActiveJogs();
    },
    [syncActiveJogs]
  );

  const endJog = useCallback(
    (direction: JogDirection) => {
      if (!activeJogRef.current.delete(direction)) return;
      syncActiveJogs();
    },
    [syncActiveJogs]
  );

  const stopAllJogs = useCallback(() => {
    if (activeJogRef.current.size === 0) return;
    activeJogRef.current.clear();
    syncActiveJogs();
  }, [syncActiveJogs]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let hold = 0;

    const step = (now: number) => {
      raf = requestAnimationFrame(step);
      const dt = Math.min(Math.max((now - last) / 1000, 0), 0.05);
      last = now;
      const dirs = activeJogRef.current;
      if (dirs.size === 0) {
        hold = 0;
        return;
      }

      // Easy-start ramp: gentle for the first fraction of a second, then brisk.
      hold = Math.min(hold + dt / 0.8, 1);
      const speed =
        (0.14 + 0.36 * hold) *
        (jogSpeedRef.current === 'fine' ? 0.3 : 1);

      let forward = 0;
      let right = 0;
      let up = 0;
      if (dirs.has('forward')) forward += 1;
      if (dirs.has('back')) forward -= 1;
      if (dirs.has('right')) right += 1;
      if (dirs.has('left')) right -= 1;
      if (dirs.has('up')) up += 1;
      if (dirs.has('down')) up -= 1;
      if (forward !== 0 && right !== 0) {
        forward *= Math.SQRT1_2;
        right *= Math.SQRT1_2;
      }

      sceneRef.current?.jogCameraRelative({
        forward: forward * speed * dt,
        right: right * speed * dt,
        up: up * speed * dt,
      });
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);

  // ── Attract mode ────────────────────────────────────────────────────────
  const lastActivityRef = useRef(0);

  const wakeAttract = useCallback(() => {
    if (!attractRef.current) return;
    attractRef.current = false;
    activeJogRef.current.clear();
    setActiveJogs([]);
    setAttract(false);
    lastActivityRef.current = Date.now();
    sceneRef.current?.setAttractMode(false);
    sceneRef.current?.setCameraPreset('overview');
    setCameraPresetState('overview');
  }, []);

  // Idle clock: any visitor input restarts it, and the interval enters the
  // kiosk orbit once the exhibit has been untouched and quiet for a while.
  useEffect(() => {
    lastActivityRef.current = Date.now();

    const activity = () => {
      lastActivityRef.current = Date.now();
    };

    const interval = window.setInterval(() => {
      if (
        attractRef.current ||
        document.visibilityState === 'hidden' ||
        drawerOpenRef.current ||
        activeModalRef.current !== 'none' ||
        overlayOpenRef.current ||
        webcamEnabledRef.current ||
        autoDemoStepRef.current
      ) {
        return;
      }
      if (Date.now() - lastActivityRef.current < ATTRACT_IDLE_MS) return;
      attractRef.current = true;
      activeJogRef.current.clear();
      setActiveJogs([]);
      setAttract(true);
      sceneRef.current?.setAttractMode(true);
    }, 1000);

    window.addEventListener('pointerdown', activity, { passive: true });
    window.addEventListener('pointermove', activity, { passive: true });
    window.addEventListener('keydown', activity);
    window.addEventListener('wheel', activity, { passive: true });
    window.addEventListener('touchstart', activity, { passive: true });
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pointerdown', activity);
      window.removeEventListener('pointermove', activity);
      window.removeEventListener('keydown', activity);
      window.removeEventListener('wheel', activity);
      window.removeEventListener('touchstart', activity);
    };
  }, []);

  // ── Keyboard shortcuts ──────────────────────────────────────────────────
  useEffect(() => {
    const isTypingTarget = (target: EventTarget | null) =>
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      (target instanceof HTMLElement && target.isContentEditable);

    const keyToDirection = (key: string): JogDirection | null => {
      switch (key) {
        case 'ArrowUp':
          return 'forward';
        case 'ArrowDown':
          return 'back';
        case 'ArrowLeft':
          return 'left';
        case 'ArrowRight':
          return 'right';
        case 'q':
        case 'Q':
          return 'down';
        case 'e':
        case 'E':
          return 'up';
        default:
          return null;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (attractRef.current) {
        wakeAttract();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (overlayOpenRef.current) return;

      if (e.key === 'Escape') {
        if (activeModalRef.current !== 'none') {
          setActiveModal('none');
        } else if (drawerOpenRef.current) {
          setDrawerOpen(false);
          if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
          }
        }
        return;
      }

      if (isTypingTarget(e.target)) return;

      if (e.key === 'p' || e.key === 'P') {
        setPrecisionLocked((prev) => {
          const next = !prev;
          sceneRef.current?.setPrecisionMode(
            next || handStateRef.current.precisionMode
          );
          return next;
        });
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        sceneRef.current?.resetHome();
        return;
      }

      const direction = keyToDirection(e.key);
      if (direction) {
        e.preventDefault();
        if (!e.repeat) startJog(direction);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const direction = keyToDirection(e.key);
      if (direction) endJog(direction);
    };

    const onBlur = () => stopAllJogs();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [startJog, endJog, stopAllJogs, wakeAttract]);

  // ── Fullscreen ──────────────────────────────────────────────────────────
  useEffect(() => {
    // Feature detection only exists on the client, so this syncs after mount.
    setFullscreenSupported(Boolean(document.fullscreenEnabled));
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    const run = async () => {
      try {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
        } else {
          await document.documentElement.requestFullscreen();
        }
      } catch {
        // Fullscreen can be rejected by the browser or a policy.
      }
    };
    void run();
  }, []);

  // The camera stays off until the learner explicitly opts in.
  const handleToggleWebcam = useCallback(() => {
    setWebcamError(null);
    if (webcamEnabled) {
      setWebcamEnabled(false);
      setWebcamLive(false);
      setWebcamLoading(false);
      return;
    }
    if (cameraConsent !== 'granted') {
      setClassroomModal('camera-consent');
      return;
    }
    setWebcamEnabled(true);
    setWebcamLive(false);
    setWebcamLoading(false);
  }, [webcamEnabled, cameraConsent]);

  const handleWebcamStatusChange = useCallback(
    (live: boolean, loading: boolean, error?: string) => {
      if (error) {
        setWebcamError(error);
        setWebcamEnabled(false);
        setWebcamLive(false);
        setWebcamLoading(false);
        return;
      }
      setWebcamLive(live);
      setWebcamLoading(loading);
      if (live) setWebcamError(null);
    },
    []
  );

  const handleHandCommand = useCallback(
    (result: HandGestureResult, source: 'webcam' | 'virtual') => {
      setHandState(result);
      setInputSource(source);
      const effectivePrecision = result.precisionMode || precisionLockedRef.current;
      sceneRef.current?.applyHandControl(
        result.workspaceTarget,
        result.gripperTarget,
        effectivePrecision
      );
    },
    []
  );

  const handleTogglePrecision = useCallback(() => {
    setPrecisionLocked((prev) => {
      const next = !prev;
      sceneRef.current?.setPrecisionMode(next || handState.precisionMode);
      return next;
    });
  }, [handState.precisionMode]);

  const handleToggleKinematicsOverlay = useCallback(() => {
    setKinematicsOverlay((prev) => {
      const next = !prev;
      sceneRef.current?.setKinematicsOverlay(next);
      return next;
    });
  }, []);

  const handleChangeJoint = useCallback(
    (joint: keyof JointAnglesDeg, value: number) => {
      setInputSource('manual');
      sceneRef.current?.setManualJoints({ [joint]: value });
    },
    []
  );

  const handleChangeTarget = useCallback((axis: keyof Vec3, value: number) => {
    setInputSource('manual');
    sceneRef.current?.moveTarget({ [axis]: value });
  }, []);

  const handleChangeGripper = useCallback((value: number) => {
    sceneRef.current?.setGripperTarget(value);
  }, []);

  // Choosing a view or starting the demo is a "show me" action, so the drawer
  // gets out of the way and the scene can be seen in full.
  const handleCameraPreset = useCallback((preset: CameraPreset) => {
    setCameraPresetState(preset);
    sceneRef.current?.setCameraPreset(preset);
    setDrawerOpen(false);
  }, []);

  const handleAutoPickDemo = useCallback(() => {
    setAutoCtx({
      autoStarted: true,
      placedAtAutoStart: telemetry.placedCount,
    });
    sceneRef.current?.startAutoPickAndPlace();
    setDrawerOpen(false);
  }, [telemetry.placedCount]);

  const handleStopAutoDemo = useCallback(() => {
    sceneRef.current?.stopAutoDemo();
    setAutoCtx(EMPTY_CONTEXT);
  }, []);

  const handleGuideOverObject = useCallback(() => {
    handleUserControl();
    sceneRef.current?.guideOverObject();
  }, [handleUserControl]);

  const handleGuideOverStation = useCallback(() => {
    handleUserControl();
    sceneRef.current?.guideOverStation();
  }, [handleUserControl]);

  const handleResetHome = useCallback(() => {
    sceneRef.current?.resetHome();
  }, []);

  const handleResetObjects = useCallback(() => {
    sceneRef.current?.resetObjects();
    setAutoCtx(EMPTY_CONTEXT);
  }, []);

  const handleOpenLearn = useCallback((modal: Exclude<ActiveModal, 'none'>) => {
    setActiveModal(modal);
  }, []);

  const handleOpenBoard = useCallback(() => {
    wakeAttract();
    setClassroomModal('missions');
  }, [wakeAttract]);

  const handleCloseClassroomModal = useCallback(() => {
    setClassroomModal('none');
    if (teacherFromWelcomeRef.current) {
      teacherFromWelcomeRef.current = false;
      setWelcomeOpen(true);
    }
  }, []);

  const handleOpenTeacherGuide = useCallback(() => {
    teacherFromWelcomeRef.current = false;
    setClassroomModal('teacher');
  }, []);

  const handleOpenTeacherFromWelcome = useCallback(() => {
    teacherFromWelcomeRef.current = true;
    setWelcomeOpen(false);
    setClassroomModal('teacher');
  }, []);

  const handleStartFromWelcome = useCallback(() => {
    setProgress((prev) => markOnboarded(setActiveMission(prev, 'meet')));
    setWelcomeOpen(false);
    setActiveTab('move');
    setDrawerOpen(true);
  }, []);

  const handleExploreFromWelcome = useCallback(() => {
    setProgress((prev) => markOnboarded(prev));
    setWelcomeOpen(false);
    setDrawerOpen(true);
  }, []);

  const handleAllowCamera = useCallback(() => {
    setCameraConsent('granted');
    setClassroomModal('none');
    setWebcamError(null);
    setWebcamEnabled(true);
    setWebcamLive(false);
    setWebcamLoading(false);
  }, []);

  const handleDeclineCamera = useCallback(() => {
    setCameraConsent('declined');
    setClassroomModal('none');
  }, []);

  const handleSelectMission = useCallback((missionId: MissionId) => {
    const mission = getMission(missionId);
    setProgress((prev) => setActiveMission(prev, missionId));
    setCelebration(null);
    setClassroomModal('none');
    if (!mission) return;
    setActiveTab(mission.controlTab);
    setDrawerOpen(true);
  }, []);

  const handleResetProgress = useCallback(() => {
    setProgress((prev) => resetProgress(prev, true));
    setCelebration(null);
    setAutoCtx(EMPTY_CONTEXT);
    setClassroomModal('none');
    setCameraConsent('unknown');
    setWebcamEnabled(false);
    setWebcamLive(false);
    setWebcamLoading(false);
    setWebcamError(null);
  }, []);

  const handleNextMission = useCallback(() => {
    if (nextMission) {
      handleSelectMission(nextMission.id);
    } else {
      setCelebration(null);
    }
  }, [nextMission, handleSelectMission]);

  const handleDockPrimaryAction = useCallback(() => {
    if (!activeMission) {
      handleOpenBoard();
      return;
    }
    if (activeComplete) {
      if (nextMission) {
        handleSelectMission(nextMission.id);
      } else {
        handleOpenBoard();
      }
      return;
    }
    if (activeMission.id === 'automate') {
      handleAutoPickDemo();
      return;
    }
    setActiveTab(activeMission.controlTab);
    setDrawerOpen(true);
  }, [
    activeMission,
    activeComplete,
    nextMission,
    handleOpenBoard,
    handleSelectMission,
    handleAutoPickDemo,
  ]);

  const handPanel = (
    <HandTrackerPanel
      active={drawerOpen && activeTab === 'hand' && !attract}
      webcamEnabled={webcamEnabled}
      webcamLive={webcamLive}
      webcamLoading={webcamLoading}
      cameraError={webcamError}
      onToggleWebcam={handleToggleWebcam}
      onWebcamStatusChange={handleWebcamStatusChange}
      onHandCommand={handleHandCommand}
      precisionLocked={precisionLocked}
      onTogglePrecision={handleTogglePrecision}
    />
  );

  return (
    <div
      ref={rootRef}
      className="relative h-[100dvh] w-full overflow-hidden bg-[#08090c] overscroll-none"
      data-placed-count={telemetry.placedCount}
      data-model-source={telemetry.modelSource}
      data-attract={attract ? 'true' : 'false'}
      data-drawer-open={drawerOpen ? 'true' : 'false'}
      data-active-tab={activeTab}
      data-active-mission={progress.activeMissionId ?? 'none'}
      data-completed-missions={progress.completed.length}
    >
      <main
        aria-label="3D Six-Axis Robotic Arm Simulation Viewport"
        className="absolute inset-0"
      >
        <div ref={canvasMountRef} className="h-full w-full" />
      </main>

      <div className="viewport-vignette" aria-hidden="true" />

      {/* Minimal brand chrome; fades away in attract mode. */}
      <div
        className={cn(
          'pointer-events-none absolute inset-0 z-20 transition-opacity duration-700',
          attract ? 'opacity-0' : 'opacity-100'
        )}
      >
        <div
          className="absolute left-4 flex items-center gap-2.5 sm:left-5"
          style={{ top: 'max(16px, env(safe-area-inset-top))' }}
        >
          <span className="grid h-8 w-8 place-items-center rounded-full bg-white/[0.06] ring-1 ring-inset ring-white/[0.08] backdrop-blur-md">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden="true">
              <path
                d="M12 13.5V4.5"
                stroke="white"
                strokeOpacity="0.85"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
              <path
                d="M12 13.5L5.5 17.8"
                stroke="white"
                strokeOpacity="0.55"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
              <path
                d="M12 13.5L18.5 17.8"
                stroke="white"
                strokeOpacity="0.55"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
              <circle cx="12" cy="13.5" r="1.7" fill="white" fillOpacity="0.92" />
            </svg>
          </span>
          <span className="leading-tight">
            <span className="block text-[13px] font-semibold tracking-[-0.01em] text-white/90">
              RoboVerse
            </span>
            <span className="block text-[10px] text-white/40">
              {webcamLive
                ? 'Hand tracking live'
                : 'Six-axis robot arm studio'}
            </span>
          </span>
        </div>
      </div>

      {/* Single pull-out control drawer */}
      <div
        className={cn(
          'pointer-events-none absolute inset-0 z-30 transition-opacity duration-500',
          attract ? 'opacity-0' : 'opacity-100'
        )}
        inert={attract}
        aria-hidden={attract}
      >
        <ControlDrawer
          open={drawerOpen}
          onOpenChange={setDrawerOpen}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          telemetry={telemetry}
          cameraPreset={cameraPreset}
          onCameraPreset={handleCameraPreset}
          jogSpeed={jogSpeed}
          onJogSpeedChange={setJogSpeed}
          activeJogs={activeJogs}
          onJogStart={startJog}
          onJogEnd={endJog}
          onResetHome={handleResetHome}
          onChangeGripper={handleChangeGripper}
          onChangeJoint={handleChangeJoint}
          onChangeTarget={handleChangeTarget}
          onAutoPickDemo={handleAutoPickDemo}
          onStopAutoDemo={handleStopAutoDemo}
          onGuideOverObject={handleGuideOverObject}
          onGuideOverStation={handleGuideOverStation}
          onResetObjects={handleResetObjects}
          missionCoach={
            <MissionCoach
              activeMission={activeMission}
              onOpenBoard={handleOpenBoard}
            />
          }
          onOpenTeacherGuide={handleOpenTeacherGuide}
          kinematicsOverlay={kinematicsOverlay}
          onToggleKinematicsOverlay={handleToggleKinematicsOverlay}
          fullscreenSupported={fullscreenSupported}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          onOpenLearn={handleOpenLearn}
          handPanel={handPanel}
        />
      </div>

      {/* Classroom mission dock: top-right on desktop, under the brand on phones */}
      <div
        className={cn(
          'pointer-events-none absolute left-3 right-3 top-[max(68px,calc(env(safe-area-inset-top)+56px))] z-20 flex justify-center transition-opacity duration-500 sm:left-auto sm:right-5 sm:top-[max(16px,env(safe-area-inset-top))] sm:w-[340px]',
          attract || welcomeOpen || classroomModal !== 'none' || !progressLoaded
            ? 'opacity-0'
            : 'opacity-100'
        )}
        inert={
          attract || welcomeOpen || classroomModal !== 'none' || !progressLoaded
        }
        aria-hidden={
          attract || welcomeOpen || classroomModal !== 'none' || !progressLoaded
        }
      >
        <ClassroomDock
          activeMission={activeMission}
          completedCount={progress.completed.length}
          totalCount={MISSIONS.length}
          activeComplete={activeComplete}
          nextMission={nextMission}
          onOpenBoard={handleOpenBoard}
          onPrimaryAction={handleDockPrimaryAction}
          onNextMission={handleNextMission}
        />
      </div>

      {/* Attract mode invitation */}
      {attract && (
        <motion.button
          key="attract-overlay"
          type="button"
          aria-label="Touch to begin"
          data-testid="attract-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: reduceMotion ? 0.01 : 0.7 }}
          onPointerDown={(event) => {
            event.preventDefault();
            wakeAttract();
          }}
          onClick={wakeAttract}
          className="absolute inset-0 z-40 flex cursor-pointer items-end justify-center pb-[max(56px,calc(env(safe-area-inset-bottom)+44px))] outline-none"
        >
          <span className="flex flex-col items-center gap-2.5 text-center">
            <span className="text-[10px] font-medium uppercase tracking-[0.28em] text-white/30">
              RoboVerse
            </span>
            <span
              className={cn(
                'text-[15px] font-medium tracking-[-0.01em] text-white/80',
                !reduceMotion && 'animate-pulse'
              )}
            >
              Touch to begin
            </span>
            <span className="text-[10px] text-white/30">
              Six-axis robot arm studio
            </span>
          </span>
        </motion.button>
      )}

      <ScienceLabModal
        activeModal={activeModal}
        onClose={() => setActiveModal('none')}
        joints={telemetry.joints}
        tcp={telemetry.tcp}
      />

      <WelcomeModal
        open={welcomeOpen}
        onStart={handleStartFromWelcome}
        onExplore={handleExploreFromWelcome}
        onOpenTeacherGuide={handleOpenTeacherFromWelcome}
        onClose={handleExploreFromWelcome}
      />

      <MissionBoardModal
        open={classroomModal === 'missions'}
        progress={progress}
        onClose={handleCloseClassroomModal}
        onSelectMission={handleSelectMission}
        onResetProgress={handleResetProgress}
        onOpenTeacherGuide={handleOpenTeacherGuide}
      />

      <TeacherGuideModal
        open={classroomModal === 'teacher'}
        onClose={handleCloseClassroomModal}
      />

      <CameraConsentModal
        open={classroomModal === 'camera-consent'}
        onAllow={handleAllowCamera}
        onDecline={handleDeclineCamera}
        onClose={handleCloseClassroomModal}
      />

      <MissionCelebration
        mission={getMission(celebration)}
        nextMission={celebration ? nextMission : null}
        onNext={handleNextMission}
        onClose={() => setCelebration(null)}
      />
    </div>
  );
}
