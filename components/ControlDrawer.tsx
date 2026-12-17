'use client';

import React, { useRef, useState } from 'react';
import {
  Aperture,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Box,
  ChevronDown,
  ChevronsDown,
  ChevronsUp,
  ChevronUp,
  Grip,
  GraduationCap,
  Hand,
  House,
  Maximize2,
  Minimize2,
  Move,
  Play,
  RotateCcw,
  Scan,
  type LucideIcon,
} from 'lucide-react';
import {
  JOINT_LIMITS,
  WORKSPACE_BOUNDS,
  type JointAnglesDeg,
  type Vec3,
} from '@/lib/robotics/kinematics';
import { TARGET_ZONES } from '@/lib/robotics/physics';
import type { CameraPreset, SceneTelemetry } from '@/lib/robotics/robotScene';
import type { ActiveModal } from './ScienceLabModal';
import { cn } from '@/lib/utils';
import Slider from './ui/Slider';

export type DrawerTab = 'move' | 'pick' | 'view' | 'hand' | 'learn';
export type JogDirection =
  | 'forward'
  | 'back'
  | 'left'
  | 'right'
  | 'up'
  | 'down';
export type JogSpeed = 'normal' | 'fine';

interface ControlDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeTab: DrawerTab;
  onTabChange: (tab: DrawerTab) => void;
  telemetry: SceneTelemetry;
  cameraPreset: CameraPreset;
  onCameraPreset: (preset: CameraPreset) => void;
  jogSpeed: JogSpeed;
  onJogSpeedChange: (speed: JogSpeed) => void;
  activeJogs: JogDirection[];
  onJogStart: (direction: JogDirection) => void;
  onJogEnd: (direction: JogDirection) => void;
  onResetHome: () => void;
  onChangeGripper: (value: number) => void;
  onChangeJoint: (joint: keyof JointAnglesDeg, value: number) => void;
  onChangeTarget: (axis: keyof Vec3, value: number) => void;
  onAutoPickDemo: () => void;
  onStopAutoDemo: () => void;
  onGuideOverObject: () => void;
  onGuideOverStation: () => void;
  onResetObjects: () => void;
  missionCoach?: React.ReactNode;
  onOpenTeacherGuide?: () => void;
  kinematicsOverlay: boolean;
  onToggleKinematicsOverlay: () => void;
  fullscreenSupported: boolean;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onOpenLearn: (modal: Exclude<ActiveModal, 'none'>) => void;
  handPanel: React.ReactNode;
}

const TABS: Array<{ id: DrawerTab; label: string; icon: LucideIcon }> = [
  { id: 'move', label: 'Move', icon: Move },
  { id: 'pick', label: 'Pick', icon: Box },
  { id: 'view', label: 'View', icon: Aperture },
  { id: 'hand', label: 'Hand', icon: Hand },
  { id: 'learn', label: 'Learn', icon: BookOpen },
];

const CAMERA_PRESETS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'workbench', label: 'Bench' },
  { id: 'side', label: 'Side' },
  { id: 'wrist', label: 'Wrist' },
];

const JOINT_KEYS = ['j1', 'j2', 'j3', 'j4', 'j5', 'j6'] as const;

const TARGET_AXES: Array<{
  axis: keyof Vec3;
  label: string;
  min: number;
  max: number;
}> = [
  { axis: 'x', label: 'X · lateral', min: WORKSPACE_BOUNDS.minX, max: WORKSPACE_BOUNDS.maxX },
  { axis: 'y', label: 'Y · height', min: WORKSPACE_BOUNDS.minY, max: WORKSPACE_BOUNDS.maxY },
  { axis: 'z', label: 'Z · reach', min: WORKSPACE_BOUNDS.minZ, max: WORKSPACE_BOUNDS.maxZ },
];

function JogButton({
  direction,
  label,
  hint,
  icon: Icon,
  active,
  onStart,
  onEnd,
  className,
}: {
  direction: JogDirection;
  label: string;
  hint?: string;
  icon: LucideIcon;
  active: boolean;
  onStart: (direction: JogDirection) => void;
  onEnd: (direction: JogDirection) => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      data-testid={`jog-${direction}`}
      aria-label={`Jog ${label} (hold)`}
      onPointerDown={(event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        event.preventDefault();
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Pointer capture is best-effort.
        }
        onStart(direction);
      }}
      onPointerUp={(event) => {
        try {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
        } catch {
          // Ignore capture release failures.
        }
        onEnd(direction);
      }}
      onPointerCancel={() => onEnd(direction)}
      onLostPointerCapture={() => onEnd(direction)}
      onKeyDown={(event) => {
        if (event.key === ' ' || event.key === 'Enter') {
          event.preventDefault();
          if (!event.repeat) onStart(direction);
        }
      }}
      onKeyUp={(event) => {
        if (event.key === ' ' || event.key === 'Enter') {
          event.preventDefault();
          onEnd(direction);
        }
      }}
      onBlur={() => onEnd(direction)}
      onContextMenu={(event) => event.preventDefault()}
      className={cn(
        'press flex touch-none select-none flex-col items-center justify-center gap-0.5 rounded-[14px] px-1.5 text-[10.5px] font-medium ring-1 ring-inset transition-colors',
        active
          ? 'bg-[#0A84FF]/25 text-white ring-[#4DA3FF]/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
          : 'bg-white/[0.055] text-white/75 ring-white/[0.05] hover:bg-white/[0.09] hover:text-white',
        className
      )}
    >
      <Icon
        className={cn(
          'h-3.5 w-3.5 shrink-0 transition-colors',
          active ? 'text-[#8FC4FF]' : 'text-white/55'
        )}
        aria-hidden="true"
      />
      <span className="leading-none">{label}</span>
      {hint && (
        <span className="text-[9px] font-normal leading-none text-white/30">
          {hint}
        </span>
      )}
    </button>
  );
}

function ToggleRow({
  title,
  description,
  checked,
  onChange,
  icon: Icon,
  disabled,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: () => void;
  icon: LucideIcon;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={title}
      onClick={onChange}
      disabled={disabled}
      className="press flex w-full items-center gap-3 rounded-[14px] bg-white/[0.035] px-3 py-2.5 text-left ring-1 ring-inset ring-white/[0.04] transition-colors hover:bg-white/[0.06] disabled:cursor-default disabled:opacity-40 disabled:hover:bg-white/[0.035]"
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/[0.05] text-white/60">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[12px] font-medium text-white/85">
          {title}
        </span>
        <span className="mt-0.5 block text-[10px] leading-snug text-white/35">
          {description}
        </span>
      </span>
      <span
        className={cn(
          'relative h-6 w-10 shrink-0 rounded-full p-[3px] transition-colors duration-200',
          checked ? 'bg-[#0A84FF]' : 'bg-white/[0.14]'
        )}
        aria-hidden="true"
      >
        <span
          className={cn(
            'block h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-transform duration-200 ease-out',
            checked ? 'translate-x-[16px]' : 'translate-x-0'
          )}
        />
      </span>
    </button>
  );
}

export default function ControlDrawer({
  open,
  onOpenChange,
  activeTab,
  onTabChange,
  telemetry,
  cameraPreset,
  onCameraPreset,
  jogSpeed,
  onJogSpeedChange,
  activeJogs,
  onJogStart,
  onJogEnd,
  onResetHome,
  onChangeGripper,
  onChangeJoint,
  onChangeTarget,
  onAutoPickDemo,
  onStopAutoDemo,
  onGuideOverObject,
  onGuideOverStation,
  onResetObjects,
  missionCoach,
  onOpenTeacherGuide,
  kinematicsOverlay,
  onToggleKinematicsOverlay,
  fullscreenSupported,
  isFullscreen,
  onToggleFullscreen,
  onOpenLearn,
  handPanel,
}: ControlDrawerProps) {
  const {
    joints,
    tcp,
    target,
    gripperOpen,
    reachable,
    objects,
    placedCount,
    autoDemoStep,
  } = telemetry;

  const activeMeta = TABS.find((tab) => tab.id === activeTab) ?? TABS[0];
  const ActiveIcon = activeMeta.icon;
  const graspedObject = objects.find((o) => o.grasped) ?? null;
  const graspedZone = graspedObject
    ? TARGET_ZONES.find((zone) => zone.id === graspedObject.targetZoneId) ?? null
    : null;

  // Pull gesture on the handle: drag down to collapse, up to expand, tap to toggle.
  const [dragOffset, setDragOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ id: number; startY: number } | null>(null);

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    dragRef.current = { id: event.pointerId, startY: event.clientY };
    setDragging(true);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is best-effort.
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    const dy = event.clientY - drag.startY;
    setDragOffset(Math.max(-26, Math.min(26, dy * 0.4)));
  };

  const finishHandleDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    dragRef.current = null;
    const dy = event.clientY - drag.startY;
    setDragOffset(0);
    setDragging(false);
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore capture release failures.
    }
    if (dy > 28) {
      onOpenChange(false);
    } else if (dy < -28) {
      onOpenChange(true);
    } else if (Math.abs(dy) < 8) {
      onOpenChange(!open);
    }
  };

  const cancelHandleDrag = () => {
    dragRef.current = null;
    setDragOffset(0);
    setDragging(false);
  };

  const collapsedSubtitle = `TCP ${Math.round(tcp.x * 1000)} · ${Math.round(
    tcp.y * 1000
  )} · ${Math.round(tcp.z * 1000)} mm`;
  const expandedSubtitle = autoDemoStep
    ? `Auto · ${autoDemoStep}`
    : graspedObject
      ? `Holding ${graspedObject.name}`
      : `${placedCount} of ${objects.length} placed · ${
          reachable ? 'target reachable' : 'target clamped to envelope'
        }`;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-2.5 sm:px-4 md:inset-x-auto md:bottom-3 md:left-3 md:right-auto md:justify-start md:px-0"
      style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}
    >
      <section
        aria-label="Robot controls"
        data-testid="control-drawer"
        data-open={open ? 'true' : 'false'}
        className={cn(
          'pointer-events-auto w-full overflow-hidden rounded-[24px] transition-[max-width,width] duration-300 ease-[cubic-bezier(0.22,0.8,0.22,1)]',
          open
            ? 'glass-strong max-w-[420px] md:w-[340px] md:max-w-[340px]'
            : 'glass max-w-[380px] md:w-[300px] md:max-w-[300px]'
        )}
      >
        <div
          role="button"
          tabIndex={0}
          aria-label={open ? 'Collapse controls' : 'Expand controls'}
          aria-expanded={open}
          data-testid="drawer-handle"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishHandleDrag}
          onPointerCancel={cancelHandleDrag}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              onOpenChange(!open);
            }
          }}
          className="flex cursor-grab touch-none select-none justify-center pb-0.5 pt-2 active:cursor-grabbing"
          style={{
            transform: `translateY(${dragOffset}px)`,
            transition: dragging ? 'none' : 'transform 200ms ease',
          }}
        >
          <span
            className={cn(
              'h-1.5 rounded-full transition-colors',
              open ? 'w-11 bg-white/25' : 'w-10 bg-white/25'
            )}
            aria-hidden="true"
          />
        </div>

        <button
          type="button"
          onClick={() => onOpenChange(!open)}
          aria-expanded={open}
          aria-controls="robo-drawer-body"
          className="press flex w-full items-center gap-2.5 px-3 pb-2 pt-0.5 text-left sm:px-3.5"
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/[0.06] text-white/75 ring-1 ring-inset ring-white/[0.06]">
            <ActiveIcon className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold tracking-[-0.01em] text-white/90">
              {open ? activeMeta.label : 'Controls'}
            </span>
            <span
              className={cn(
                'mt-0.5 block truncate text-[10px] text-white/40',
                !open && 'font-mono tabular-nums'
              )}
            >
              {open ? expandedSubtitle : collapsedSubtitle}
            </span>
          </span>
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/[0.05] text-white/50">
            {open ? (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            )}
          </span>
        </button>

        <div
          id="robo-drawer-body"
          aria-hidden={!open}
          inert={!open}
          className={cn(
            'grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,0.8,0.22,1)]',
            open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
          )}
        >
          <div className="min-h-0 overflow-hidden">
            <div className="px-3 sm:px-4">
              <div
                role="tablist"
                aria-label="Control sections"
                className="grid grid-cols-5 gap-1 rounded-[14px] bg-white/[0.035] p-1"
              >
                {TABS.map(({ id, label, icon: Icon }) => {
                  const selected = activeTab === id;
                  return (
                    <button
                      key={id}
                      id={`drawer-tab-${id}`}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      aria-controls={`drawer-panel-${id}`}
                      tabIndex={selected ? 0 : -1}
                      onClick={() => onTabChange(id)}
                      className={cn(
                        'press flex h-8 items-center justify-center gap-1.5 rounded-[10px] px-1 text-[10.5px] font-medium transition-colors',
                        selected
                          ? 'bg-white/[0.1] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.07)]'
                          : 'text-white/45 hover:bg-white/[0.04] hover:text-white/80'
                      )}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-1.5 flex items-center gap-2.5 overflow-hidden whitespace-nowrap px-3 pb-1 font-mono text-[9.5px] tabular-nums text-white/35 sm:px-3.5">
              <span className="truncate">
                TCP {Math.round(tcp.x * 1000)} · {Math.round(tcp.y * 1000)} ·{' '}
                {Math.round(tcp.z * 1000)} mm
              </span>
              <span className="ml-auto shrink-0">
                Grip {Math.round(gripperOpen * 100)}%
              </span>
              <span className="shrink-0 text-white/25" aria-hidden="true">
                |
              </span>
              <span className="shrink-0">
                Placed {placedCount}/{objects.length}
              </span>
            </div>

            {missionCoach}

            <div className="scrollbar-thin max-h-[min(31dvh,250px)] overflow-y-auto overscroll-contain px-3 pb-3 pt-1.5 sm:px-3.5 sm:pb-3.5 md:max-h-[calc(100dvh-12rem)]">
              {/* ── Move ─────────────────────────────────────────────── */}
              <div
                role="tabpanel"
                id="drawer-panel-move"
                aria-labelledby="drawer-tab-move"
                hidden={activeTab !== 'move'}
                className="space-y-2.5"
              >
                <div className="flex items-stretch gap-2">
                  <div className="grid h-[146px] flex-1 grid-cols-3 grid-rows-3 gap-1.5 sm:h-[156px] sm:max-w-[300px]">
                    <span aria-hidden="true" />
                    <JogButton
                      direction="forward"
                      label="Forward"
                      hint="away"
                      icon={ArrowUp}
                      active={activeJogs.includes('forward')}
                      onStart={onJogStart}
                      onEnd={onJogEnd}
                    />
                    <span aria-hidden="true" />
                    <JogButton
                      direction="left"
                      label="Left"
                      icon={ArrowLeft}
                      active={activeJogs.includes('left')}
                      onStart={onJogStart}
                      onEnd={onJogEnd}
                    />
                    <button
                      type="button"
                      data-testid="drawer-home"
                      onClick={onResetHome}
                      aria-label="Reset arm to home pose"
                      className="press flex touch-none select-none flex-col items-center justify-center gap-1 rounded-[16px] bg-white/[0.03] text-[10px] font-medium text-white/50 ring-1 ring-inset ring-white/[0.04] transition-colors hover:bg-white/[0.07] hover:text-white"
                    >
                      <House className="h-4 w-4" aria-hidden="true" />
                      <span>Home</span>
                    </button>
                    <JogButton
                      direction="right"
                      label="Right"
                      icon={ArrowRight}
                      active={activeJogs.includes('right')}
                      onStart={onJogStart}
                      onEnd={onJogEnd}
                    />
                    <span aria-hidden="true" />
                    <JogButton
                      direction="back"
                      label="Back"
                      hint="nearer"
                      icon={ArrowDown}
                      active={activeJogs.includes('back')}
                      onStart={onJogStart}
                      onEnd={onJogEnd}
                    />
                    <span aria-hidden="true" />
                  </div>

                  <div className="grid w-[84px] flex-none grid-cols-1 grid-rows-2 gap-1.5 sm:w-[104px]">
                    <JogButton
                      direction="up"
                      label="Up"
                      hint="height"
                      icon={ChevronsUp}
                      active={activeJogs.includes('up')}
                      onStart={onJogStart}
                      onEnd={onJogEnd}
                    />
                    <JogButton
                      direction="down"
                      label="Down"
                      hint="height"
                      icon={ChevronsDown}
                      active={activeJogs.includes('down')}
                      onStart={onJogStart}
                      onEnd={onJogEnd}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-medium text-white/35">
                      Jog speed
                    </span>
                    <div
                      role="group"
                      aria-label="Jog speed"
                      className="grid grid-cols-2 gap-0.5 rounded-[10px] bg-white/[0.04] p-0.5"
                    >
                      {(
                        [
                          ['normal', 'Normal'],
                          ['fine', 'Fine · 0.3×'],
                        ] as const
                      ).map(([speed, label]) => (
                        <button
                          key={speed}
                          type="button"
                          onClick={() => onJogSpeedChange(speed)}
                          aria-pressed={jogSpeed === speed}
                          className={cn(
                            'press h-7 rounded-[8px] px-2.5 text-[11px] font-medium transition-colors',
                            jogSpeed === speed
                              ? 'bg-white/[0.1] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                              : 'text-white/40 hover:text-white/75'
                          )}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <span
                    className={cn(
                      'ml-auto inline-flex items-center gap-1.5 text-[10px] font-medium',
                      reachable ? 'text-[#30D158]' : 'text-[#FFB340]'
                    )}
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-current"
                      aria-hidden="true"
                    />
                    {reachable ? 'Target reachable' : 'Clamped to envelope'}
                  </span>
                </div>

                <div className="rounded-[16px] bg-white/[0.03] p-2.5">
                  <p className="text-[10px] font-medium text-white/35">
                    Target position
                  </p>
                  <div className="mt-1.5 grid grid-cols-3 gap-3">
                    {TARGET_AXES.map(({ axis, label, min, max }) => (
                      <div key={axis}>
                        <div className="flex items-baseline justify-between gap-1.5 text-[10px]">
                          <label
                            htmlFor={`drawer-target-${axis}`}
                            className="truncate text-white/40"
                          >
                            {label}
                          </label>
                          <span className="shrink-0 font-mono tabular-nums text-white/75">
                            {Math.round(target[axis] * 1000)}
                            <span className="ml-0.5 text-white/25">mm</span>
                          </span>
                        </div>
                        <Slider
                          id={`drawer-target-${axis}`}
                          value={target[axis]}
                          min={min}
                          max={max}
                          step={0.01}
                          onValueChange={(value) => onChangeTarget(axis, value)}
                          ariaLabel={`Target ${axis.toUpperCase()} position in millimeters`}
                          className="mt-0.5"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <p className="px-1 text-[10px] leading-relaxed text-white/30">
                  Hold a direction to jog the arm · drag the blue target in the
                  scene, or tap the worktop to send the arm there. Keyboard:
                  arrows move · Q / E lower and raise · R home · P precision.
                </p>
              </div>

              {/* ── Pick ─────────────────────────────────────────────── */}
              <div
                role="tabpanel"
                id="drawer-panel-pick"
                aria-labelledby="drawer-tab-pick"
                hidden={activeTab !== 'pick'}
                className="space-y-3"
              >
                <section className="rounded-[16px] bg-white/[0.035] p-3 ring-1 ring-inset ring-white/[0.04]">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-[10px] font-medium text-white/35">
                      Guided assist
                    </p>
                    <span className="text-[10px] text-white/25">
                      Step-by-step help
                    </span>
                  </div>
                  <div className="mt-2 grid gap-1.5 sm:grid-cols-2 md:grid-cols-1">
                    <button
                      type="button"
                      data-testid="guide-object"
                      onClick={onGuideOverObject}
                      className="press inline-flex h-9 items-center justify-center gap-1.5 rounded-[11px] bg-white/[0.07] px-3 text-[11.5px] font-medium text-white/85 transition-colors hover:bg-white/[0.12] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
                    >
                      Move above a payload
                    </button>
                    <button
                      type="button"
                      data-testid="guide-station"
                      onClick={onGuideOverStation}
                      disabled={!graspedObject}
                      className="press inline-flex h-9 items-center justify-center gap-1.5 rounded-[11px] bg-white/[0.07] px-3 text-[11.5px] font-medium text-white/85 transition-colors hover:bg-white/[0.12] hover:text-white disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
                    >
                      {graspedZone
                        ? `Fly to ${graspedZone.label}`
                        : 'Fly to matching station'}
                    </button>
                  </div>
                  <p className="mt-1.5 text-[10px] leading-snug text-white/35">
                    {graspedObject
                      ? `Holding ${graspedObject.name}. Fly to ${graspedZone?.label ?? 'its station'}, wait for arrival, then open the gripper.`
                      : 'Moves the tool above the next payload so you can close the gripper and pick it up.'}
                  </p>
                </section>

                <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-1">
                  <section className="rounded-[16px] bg-white/[0.035] p-3 ring-1 ring-inset ring-white/[0.04]">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-[10px] font-medium text-white/35">
                        Gripper
                      </p>
                      <span className="font-mono text-[10px] tabular-nums text-[#FFB340]">
                        {Math.round(gripperOpen * 100)}%
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-center gap-2.5">
                      <Slider
                        id="drawer-gripper"
                        tone="amber"
                        value={gripperOpen}
                        min={0}
                        max={1}
                        step={0.02}
                        onValueChange={onChangeGripper}
                        ariaLabel="Gripper aperture"
                        className="flex-1"
                      />
                      <button
                        type="button"
                        data-testid="gripper-toggle"
                        onClick={() =>
                          onChangeGripper(gripperOpen > 0.5 ? 0.04 : 1)
                        }
                        className="press inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-white/[0.07] px-3 text-[11px] font-medium text-white/80 transition-colors hover:bg-white/[0.11] hover:text-white"
                      >
                        <Grip className="h-3 w-3" aria-hidden="true" />
                        {gripperOpen > 0.5 ? 'Close' : 'Open'}
                      </button>
                    </div>
                    <p className="mt-1.5 text-[10px] leading-snug text-white/35">
                      {graspedObject
                        ? `Holding ${graspedObject.name}`
                        : 'Close near a payload to pick it up.'}
                    </p>
                  </section>

                  <section className="rounded-[16px] bg-white/[0.035] p-3 ring-1 ring-inset ring-white/[0.04]">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-[10px] font-medium text-white/35">
                        Auto pick &amp; place
                      </p>
                      <span className="font-mono text-[10px] tabular-nums text-white/40">
                        {placedCount} / {objects.length}
                      </span>
                    </div>
                    <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className="h-full rounded-full bg-[#30D158] transition-[width] duration-500"
                        style={{
                          width: `${
                            objects.length > 0
                              ? (placedCount / objects.length) * 100
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                    <div className="mt-2.5 flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid="auto-pick"
                        onClick={onAutoPickDemo}
                        className="press inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[11px] bg-white px-3 text-[12px] font-semibold text-[#08090c] transition-colors hover:bg-white/90"
                      >
                        {autoDemoStep ? (
                          <span
                            className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-[#08090c]"
                            aria-hidden="true"
                          />
                        ) : (
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {autoDemoStep
                          ? 'Restart'
                          : placedCount === objects.length && objects.length > 0
                            ? 'Run again'
                            : 'Run sequence'}
                      </button>
                      {autoDemoStep && (
                        <button
                          type="button"
                          data-testid="auto-stop"
                          onClick={onStopAutoDemo}
                          className="press h-9 shrink-0 rounded-[11px] bg-white/[0.06] px-3 text-[11px] font-medium text-white/70 transition-colors hover:bg-white/[0.1] hover:text-white"
                        >
                          Stop
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onResetObjects}
                        className="press h-9 shrink-0 rounded-[11px] bg-white/[0.06] px-3 text-[11px] font-medium text-white/70 transition-colors hover:bg-white/[0.1] hover:text-white"
                      >
                        Reset objects
                      </button>
                    </div>
                    <p className="mt-1.5 truncate text-[10px] leading-snug text-white/35">
                      {autoDemoStep ??
                        'Lifts each payload, carries it to its station, and scores placement error.'}
                    </p>
                  </section>
                </div>

                <div>
                  <div className="flex items-baseline justify-between px-1 pb-1.5">
                    <p className="text-[10px] font-medium text-white/35">
                      Payloads
                    </p>
                    <p className="text-[10px] text-white/25">
                      Four pieces · three stations
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 md:grid-cols-1">
                    {objects.map((object) => {
                      const zone = TARGET_ZONES.find(
                        (candidate) => candidate.id === object.targetZoneId
                      );
                      const status = object.grasped
                        ? 'Grasped'
                        : object.placedZoneId
                          ? `Placed · ±${object.placementErrorMm ?? 0} mm`
                          : 'On bench';

                      return (
                        <div
                          key={object.id}
                          className="flex items-center gap-3 rounded-[12px] bg-white/[0.03] px-3 py-2.5 ring-1 ring-inset ring-white/[0.035]"
                        >
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                            style={{ backgroundColor: object.color }}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[12px] font-medium text-white/85">
                              {object.name}
                            </p>
                            <p className="truncate text-[10px] text-white/35">
                              To {zone?.label ?? 'unassigned'}
                            </p>
                          </div>
                          <span
                            className={cn(
                              'shrink-0 font-mono text-[10px] tabular-nums',
                              object.grasped
                                ? 'text-[#FFB340]'
                                : object.placedZoneId
                                  ? 'text-[#30D158]'
                                  : 'text-white/35'
                            )}
                          >
                            {status}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* ── View ─────────────────────────────────────────────── */}
              <div
                role="tabpanel"
                id="drawer-panel-view"
                aria-labelledby="drawer-tab-view"
                hidden={activeTab !== 'view'}
                className="space-y-3"
              >
                <div className="rounded-[16px] bg-white/[0.03] p-3">
                  <p className="text-[10px] font-medium text-white/35">
                    Camera
                  </p>
                  <div className="mt-1.5 grid grid-cols-4 gap-0.5 rounded-[11px] bg-white/[0.04] p-0.5">
                    {CAMERA_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onCameraPreset(preset.id)}
                        aria-pressed={cameraPreset === preset.id}
                        className={cn(
                          'press h-8 rounded-[9px] text-[11px] font-medium transition-colors',
                          cameraPreset === preset.id
                            ? 'bg-white/[0.1] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                            : 'text-white/40 hover:text-white/75'
                        )}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-1">
                  <ToggleRow
                    title="Kinematic skeleton"
                    description="Show joint chain and tool centre point"
                    icon={Scan}
                    checked={kinematicsOverlay}
                    onChange={onToggleKinematicsOverlay}
                  />
                  <ToggleRow
                    title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                    description={
                      fullscreenSupported
                        ? 'Fill the whole display for exhibition'
                        : 'Not available in this browser'
                    }
                    icon={isFullscreen ? Minimize2 : Maximize2}
                    checked={isFullscreen}
                    onChange={onToggleFullscreen}
                    disabled={!fullscreenSupported}
                  />
                </div>

                <div className="rounded-[16px] bg-white/[0.03] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-medium text-white/35">
                      Manual joints
                    </p>
                    <button
                      type="button"
                      onClick={onResetHome}
                      className="press inline-flex h-7 items-center gap-1.5 rounded-full bg-white/[0.06] px-2.5 text-[10px] font-medium text-white/60 transition-colors hover:bg-white/[0.1] hover:text-white"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      Home pose
                    </button>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2.5">
                    {JOINT_KEYS.map((key, index) => {
                      const limit = JOINT_LIMITS[key];
                      return (
                        <div key={key}>
                          <div className="flex items-baseline justify-between gap-2 text-[10px]">
                            <label
                              htmlFor={`drawer-${key}`}
                              className="truncate text-white/40"
                            >
                              <span className="text-white/70">
                                J{index + 1}
                              </span>{' '}
                              {limit.label}
                            </label>
                            <span className="font-mono tabular-nums text-white/80">
                              {Math.round(joints[key])}°
                            </span>
                          </div>
                          <Slider
                            id={`drawer-${key}`}
                            value={joints[key]}
                            min={limit.min}
                            max={limit.max}
                            step={1}
                            onValueChange={(value) =>
                              onChangeJoint(key, value)
                            }
                            ariaLabel={`Joint ${index + 1} ${limit.label}`}
                            className="mt-0.5"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

                <p className="px-1 text-[10px] leading-relaxed text-white/30">
                  Drag to orbit · scroll or pinch to zoom · tap the worktop to
                  move the target · Esc closes the controls.
                </p>
              </div>

              {/* ── Hand ─────────────────────────────────────────────── */}
              <div
                role="tabpanel"
                id="drawer-panel-hand"
                aria-labelledby="drawer-tab-hand"
                hidden={activeTab !== 'hand'}
                className="pt-0.5"
              >
                {handPanel}
              </div>

              {/* ── Learn ────────────────────────────────────────────── */}
              <div
                role="tabpanel"
                id="drawer-panel-learn"
                aria-labelledby="drawer-tab-learn"
                hidden={activeTab !== 'learn'}
                className="space-y-2.5"
              >
                <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-1">
                  <button
                    type="button"
                    onClick={() => onOpenLearn('kinematics')}
                    className="press group rounded-[16px] bg-white/[0.035] p-3.5 text-left ring-1 ring-inset ring-white/[0.04] transition-colors hover:bg-white/[0.065]"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#0A84FF]/15 text-[#6FB7FF]">
                        <Aperture className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <span className="text-[13px] font-semibold text-white/90">
                        Kinematics
                      </span>
                    </div>
                    <p className="mt-2 text-[11px] leading-relaxed text-white/45">
                      See the live joint vector, tool centre point, transform
                      chain and measured link geometry behind every move.
                    </p>
                    <span className="mt-2 inline-block text-[10px] font-medium text-[#8FC4FF] opacity-80 transition-opacity group-hover:opacity-100">
                      Open kinematics →
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenLearn('science')}
                    className="press group rounded-[16px] bg-white/[0.035] p-3.5 text-left ring-1 ring-inset ring-white/[0.04] transition-colors hover:bg-white/[0.065]"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/[0.06] text-white/70">
                        <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <span className="text-[13px] font-semibold text-white/90">
                        Science
                      </span>
                    </div>
                    <p className="mt-2 text-[11px] leading-relaxed text-white/45">
                      How computer vision, gesture mapping, kinematics and
                      pick-and-place automation work together as one system.
                    </p>
                    <span className="mt-2 inline-block text-[10px] font-medium text-white/50 transition-colors group-hover:text-white/80">
                      Open the science guide →
                    </span>
                  </button>

                  {onOpenTeacherGuide && (
                    <button
                      type="button"
                      data-testid="open-teacher-guide"
                      onClick={onOpenTeacherGuide}
                      className="press group rounded-[16px] bg-white/[0.035] p-3.5 text-left ring-1 ring-inset ring-white/[0.04] transition-colors hover:bg-white/[0.065] sm:col-span-2 md:col-span-1"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#30D158]/15 text-[#6BE58B]">
                          <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                        <span className="text-[13px] font-semibold text-white/90">
                          Teacher guide
                        </span>
                      </div>
                      <p className="mt-2 text-[11px] leading-relaxed text-white/45">
                        Lesson plan, discussion prompts, exit ticket, privacy
                        notes and accessibility options for Grades 6–12.
                      </p>
                      <span className="mt-2 inline-block text-[10px] font-medium text-[#8FC4FF] opacity-80 transition-opacity group-hover:opacity-100">
                        Open teacher guide →
                      </span>
                    </button>
                  )}
                </div>

                <div className="rounded-[16px] bg-white/[0.03] p-3.5 ring-1 ring-inset ring-white/[0.035]">
                  <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-white/30">
                    About this exhibit
                  </p>
                  <p className="mt-2 text-[12px] leading-relaxed text-white/50">
                    RoboVerse is an interactive six-axis robot arm studio.
                    Everything runs locally in this browser — the camera feed
                    never leaves the device.
                  </p>
                  <dl className="mt-3 grid gap-x-5 gap-y-2 text-[11px] sm:grid-cols-2 md:grid-cols-1">
                    <div>
                      <dt className="text-[10px] text-white/30">
                        Robot arm model
                      </dt>
                      <dd className="mt-0.5 text-white/60">
                        tevy.dev industrial cell — arm geometry isolated for
                        this stage
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-white/30">
                        Studio lighting
                      </dt>
                      <dd className="mt-0.5 text-white/60">
                        photo_studio_01 — Poly Haven, CC0
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-white/30">
                        Hand tracking
                      </dt>
                      <dd className="mt-0.5 text-white/60">
                        MediaPipe Hand Landmarker — 21 landmarks, on-device
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-white/30">
                        Built with
                      </dt>
                      <dd className="mt-0.5 text-white/60">
                        Three.js · Next.js · React
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
