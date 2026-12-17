'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  GraduationCap,
  ListChecks,
  X,
} from 'lucide-react';
import type { Mission } from '@/lib/classroom/lessons';
import { cn } from '@/lib/utils';

interface ClassroomDockProps {
  activeMission: Mission | null;
  completedCount: number;
  totalCount: number;
  activeComplete: boolean;
  nextMission: Mission | null;
  onOpenBoard: () => void;
  onPrimaryAction: () => void;
  onNextMission: () => void;
}

export default function ClassroomDock({
  activeMission,
  completedCount,
  totalCount,
  activeComplete,
  nextMission,
  onOpenBoard,
  onPrimaryAction,
  onNextMission,
}: ClassroomDockProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [showSteps, setShowSteps] = useState(false);

  if (!activeMission) {
    return (
      <div
        data-testid="classroom-dock"
        data-state="idle"
        className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-white/[0.08] bg-[#101216]/85 py-1.5 pl-2.5 pr-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.45)] backdrop-blur-xl"
      >
        <span className="grid h-8 w-8 place-items-center rounded-full bg-[#0A84FF]/15 text-[#7CC0FF]">
          <GraduationCap className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="text-[12.5px] font-medium text-white/80">
          Guided missions
          <span className="ml-2 font-mono text-[11px] tabular-nums text-white/45">
            {completedCount}/{totalCount}
          </span>
        </span>
        <button
          type="button"
          onClick={onOpenBoard}
          data-testid="dock-board"
          className="press inline-flex h-9 items-center gap-1.5 rounded-full bg-white/[0.09] px-3.5 text-[12px] font-semibold text-white transition-colors hover:bg-white/[0.15] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
        >
          {completedCount === 0 ? 'Choose' : 'Review'}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  const primaryLabel =
    activeComplete && !nextMission
      ? 'All missions'
      : activeComplete && nextMission
        ? `Next: ${nextMission.title}`
        : activeMission.actionLabel;
  const handlePrimary = () => {
    if (activeComplete) {
      if (nextMission) onNextMission();
      else onOpenBoard();
      return;
    }
    onPrimaryAction();
  };

  return (
    <div
      data-testid="classroom-dock"
      data-state={collapsed ? 'collapsed' : 'expanded'}
      data-mission={activeMission.id}
      className={cn(
        'pointer-events-auto overflow-hidden rounded-[20px] border border-white/[0.09] bg-[#101216]/88 shadow-[0_18px_50px_rgba(0,0,0,0.5)] backdrop-blur-xl',
        collapsed ? 'w-auto' : 'w-full max-w-[360px]'
      )}
    >
      {collapsed ? (
        <div className="flex items-center gap-2 py-1.5 pl-3 pr-1.5">
          <span
            className={cn(
              'grid h-7 w-7 place-items-center rounded-full',
              activeComplete
                ? 'bg-[#30D158]/20 text-[#6BE58B]'
                : 'bg-[#0A84FF] text-white'
            )}
          >
            {activeComplete ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <span className="font-mono text-[11px] font-semibold">
                {activeMission.order}
              </span>
            )}
          </span>
          <span className="max-w-[190px] truncate text-[12.5px] font-semibold text-white/85">
            {activeMission.title}
          </span>
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            aria-label="Expand mission guide"
            aria-expanded={false}
            data-testid="dock-toggle"
            className="press grid h-8 w-8 place-items-center rounded-full text-white/55 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
          >
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2 px-4 pt-3">
            <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#7CC0FF]">
              Mission {activeMission.order} of {totalCount}
            </span>
            <span
              className="ml-auto flex items-center gap-1"
              aria-label={`${completedCount} of ${totalCount} missions complete`}
            >
              {Array.from({ length: totalCount }).map((_, index) => (
                <span
                  key={index}
                  className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    index < completedCount
                      ? 'bg-[#30D158]'
                      : index === activeMission.order - 1
                        ? 'bg-[#0A84FF]'
                        : 'bg-white/15'
                  )}
                />
              ))}
            </span>
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse mission guide"
              aria-expanded={true}
              data-testid="dock-toggle"
              className="press -mr-1.5 grid h-8 w-8 place-items-center rounded-full text-white/45 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
            >
              <ChevronDown className="h-4 w-4 rotate-180" aria-hidden="true" />
            </button>
          </div>

          <div className="px-4 pb-3.5 pt-1">
            <div className="flex items-start gap-2">
              <h3 className="flex-1 text-[15.5px] font-semibold leading-snug tracking-[-0.01em] text-white">
                {activeMission.title}
              </h3>
              {activeComplete && (
                <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full bg-[#30D158]/15 px-2 py-0.5 text-[10.5px] font-semibold text-[#6BE58B]">
                  <Check className="h-3 w-3" aria-hidden="true" />
                  Done
                </span>
              )}
            </div>
            <p className="mt-1 text-[12.5px] leading-relaxed text-white/60">
              {activeMission.goal}
            </p>

            <button
              type="button"
              onClick={() => setShowSteps((prev) => !prev)}
              aria-expanded={showSteps}
              className="press mt-2 inline-flex items-center gap-1.5 rounded-full py-0.5 text-[11.5px] font-medium text-white/50 transition-colors hover:text-white/85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
            >
              <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
              {showSteps ? 'Hide steps' : 'Show steps'}
              <ChevronDown
                className={cn(
                  'h-3.5 w-3.5 transition-transform',
                  showSteps && 'rotate-180'
                )}
                aria-hidden="true"
              />
            </button>

            {showSteps && (
              <ol className="mt-2 space-y-1.5 rounded-[14px] border border-white/[0.06] bg-white/[0.03] p-3">
                {activeMission.steps.map((step, index) => (
                  <li
                    key={step}
                    className="flex gap-2 text-[12.5px] leading-relaxed text-white/70"
                  >
                    <span className="mt-[1px] font-mono text-[11px] font-semibold text-[#8FC4FF]">
                      {index + 1}.
                    </span>
                    {step}
                  </li>
                ))}
                <li className="border-t border-white/[0.06] pt-1.5 text-[12px] leading-relaxed text-white/45">
                  Tip: {activeMission.tip}
                </li>
              </ol>
            )}

            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrimary}
                data-testid="dock-primary"
                className="press inline-flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full bg-white px-4 text-[12.5px] font-semibold text-[#08090c] transition-colors hover:bg-white/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
              >
                <span className="truncate">{primaryLabel}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onOpenBoard}
                data-testid="dock-board"
                className="press inline-flex h-10 shrink-0 items-center rounded-full border border-white/[0.1] px-3.5 text-[12px] font-medium text-white/70 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
              >
                All missions
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function MissionCoach({
  activeMission,
  onOpenBoard,
}: {
  activeMission: Mission | null;
  onOpenBoard: () => void;
}) {
  if (!activeMission) return null;
  return (
    <div
      data-testid="mission-coach"
      className="mx-3 mt-2 flex items-center gap-2 rounded-[12px] border border-[#0A84FF]/25 bg-[#0A84FF]/[0.08] px-2.5 py-2 sm:mx-3.5"
    >
      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#0A84FF] font-mono text-[10.5px] font-semibold text-white">
        {activeMission.order}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[11.5px] font-semibold text-white/90">
          {activeMission.title}
        </span>
        <span className="block truncate text-[10.5px] text-white/50">
          {activeMission.goal}
        </span>
      </span>
      <button
        type="button"
        onClick={onOpenBoard}
        className="press shrink-0 rounded-full px-2 py-1 text-[10.5px] font-medium text-[#8FC4FF] transition-colors hover:bg-white/[0.07] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
      >
        Missions
      </button>
    </div>
  );
}

interface MissionCelebrationProps {
  mission: Mission | null;
  nextMission: Mission | null;
  onNext: () => void;
  onClose: () => void;
}

export function MissionCelebration({
  mission,
  nextMission,
  onNext,
  onClose,
}: MissionCelebrationProps) {
  const reduceMotion = useReducedMotion();

  return (
    <AnimatePresence>
      {mission && (
        <motion.div
          key="mission-celebration"
          initial={{ opacity: 0, y: reduceMotion ? 0 : 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: reduceMotion ? 0 : 10 }}
          transition={{ duration: reduceMotion ? 0.01 : 0.28, ease: [0.22, 0.8, 0.22, 1] }}
          className="pointer-events-none fixed inset-x-0 bottom-[max(92px,calc(env(safe-area-inset-bottom)+84px))] z-40 flex justify-center px-4"
        >
          <div
            role="status"
            aria-live="polite"
            data-testid="mission-celebration"
            className="pointer-events-auto flex w-full max-w-[460px] items-center gap-3 rounded-[20px] border border-[#30D158]/25 bg-[#0F1A13]/95 p-3 pl-3.5 shadow-[0_20px_60px_rgba(0,0,0,0.55)] backdrop-blur-xl"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#30D158]/20 text-[#6BE58B]">
              <Check className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#6BE58B]">
                Mission complete
              </p>
              <p className="mt-0.5 truncate text-[13.5px] font-semibold text-white/90">
                {mission.title}
              </p>
            </div>
            {nextMission ? (
              <button
                type="button"
                onClick={onNext}
                data-testid="celebration-next"
                className="press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-white px-4 text-[12.5px] font-semibold text-[#08090c] transition-colors hover:bg-white/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
              >
                Next mission
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <span className="shrink-0 rounded-full bg-[#30D158]/15 px-3 py-1.5 text-[12px] font-semibold text-[#9BF0B0]">
                Class complete
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              data-testid="celebration-close"
              aria-label="Dismiss mission complete message"
              className="press grid h-9 w-9 shrink-0 place-items-center rounded-full text-white/45 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
