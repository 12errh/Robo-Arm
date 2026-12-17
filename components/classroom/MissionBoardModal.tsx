'use client';

import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  GraduationCap,
  Play,
  RotateCcw,
} from 'lucide-react';
import {
  MISSIONS,
  type ClassroomProgress,
  type MissionId,
} from '@/lib/classroom/lessons';
import { cn } from '@/lib/utils';
import ClassroomDialog from './ClassroomDialog';

interface MissionBoardModalProps {
  open: boolean;
  progress: ClassroomProgress;
  onClose: () => void;
  onSelectMission: (missionId: MissionId) => void;
  onResetProgress: () => void;
  onOpenTeacherGuide: () => void;
}

export default function MissionBoardModal({
  open,
  progress,
  onClose,
  onSelectMission,
  onResetProgress,
  onOpenTeacherGuide,
}: MissionBoardModalProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    // Closing the board always discards an unconfirmed reset.
    if (!open) setConfirmReset(false);
  }, [open]);

  const completedCount = progress.completed.length;
  const allDone = completedCount === MISSIONS.length;

  return (
    <ClassroomDialog
      open={open}
      onClose={onClose}
      eyebrow="RoboVerse Classroom"
      title="Classroom missions"
      size="lg"
      testId="mission-board"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[14px] leading-relaxed text-white/60">
          {allDone
            ? 'All five missions are complete. Replay any mission or reset for the next class.'
            : 'Pick any mission to practise. Missions stay open so you can replay them.'}
        </p>
        <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1 font-mono text-[11px] tabular-nums text-white/60">
          {completedCount} / {MISSIONS.length} complete
        </span>
      </div>

      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
        <div
          className="h-full rounded-full bg-[#30D158] transition-[width] duration-500"
          style={{ width: `${(completedCount / MISSIONS.length) * 100}%` }}
        />
      </div>

      <ol className="mt-5 space-y-2.5">
        {MISSIONS.map((mission) => {
          const done = progress.completed.includes(mission.id);
          const active = progress.activeMissionId === mission.id;
          return (
            <li key={mission.id}>
              <button
                type="button"
                data-testid={`mission-card-${mission.id}`}
                onClick={() => onSelectMission(mission.id)}
                className={cn(
                  'press group flex w-full items-start gap-3.5 rounded-[18px] border p-4 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]',
                  active
                    ? 'border-[#0A84FF]/50 bg-[#0A84FF]/[0.08] hover:bg-[#0A84FF]/[0.12]'
                    : 'border-white/[0.07] bg-white/[0.03] hover:bg-white/[0.06]'
                )}
              >
                <span
                  className={cn(
                    'grid h-9 w-9 shrink-0 place-items-center rounded-full font-mono text-[13px] font-semibold',
                    done
                      ? 'bg-[#30D158]/20 text-[#6BE58B]'
                      : active
                        ? 'bg-[#0A84FF] text-white'
                        : 'bg-white/[0.07] text-white/60'
                  )}
                  aria-hidden="true"
                >
                  {done ? <Check className="h-4 w-4" /> : mission.order}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-[15px] font-semibold text-white/90">
                      {mission.title}
                    </span>
                    {active && !done && (
                      <span className="rounded-full bg-[#0A84FF]/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8FC4FF]">
                        Current
                      </span>
                    )}
                    {done && (
                      <span className="rounded-full bg-[#30D158]/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#6BE58B]">
                        Done
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 block text-[13px] text-white/50">
                    {mission.tagline} · {mission.concept}
                  </span>
                  <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-white/40">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {mission.duration}
                    </span>
                    <span className="text-white/30">{mission.goal}</span>
                  </span>
                </span>
                <span className="mt-1 hidden shrink-0 items-center gap-1 self-center text-[12px] font-medium text-[#8FC4FF] sm:inline-flex">
                  {done ? 'Replay' : 'Start'}
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
        <button
          type="button"
          onClick={onOpenTeacherGuide}
          data-testid="mission-teacher"
          className="press inline-flex h-10 items-center gap-2 rounded-full border border-white/[0.1] px-4 text-[13px] font-medium text-white/75 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
        >
          <GraduationCap className="h-4 w-4" aria-hidden="true" />
          Teacher guide
        </button>
        {confirmReset ? (
          <span className="inline-flex flex-wrap items-center gap-2 text-[12px] text-white/55">
            Reset all progress?
            <button
              type="button"
              data-testid="mission-reset-confirm"
              onClick={() => {
                onResetProgress();
                setConfirmReset(false);
              }}
              className="press inline-flex h-9 items-center gap-1.5 rounded-full bg-[#FF453A]/20 px-3.5 text-[12px] font-semibold text-[#FF8A82] transition-colors hover:bg-[#FF453A]/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Yes, reset
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="press inline-flex h-9 items-center rounded-full px-3 text-[12px] font-medium text-white/70 hover:bg-white/[0.06] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
            >
              Cancel
            </button>
          </span>
        ) : (
          <button
            type="button"
            data-testid="mission-reset"
            onClick={() => setConfirmReset(true)}
            disabled={completedCount === 0 && !progress.activeMissionId}
            className="press inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-[13px] font-medium text-white/45 transition-colors hover:bg-white/[0.06] hover:text-white/80 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset progress
          </button>
        )}
      </div>

      {allDone && (
        <div className="mt-4 flex items-center gap-2.5 rounded-[16px] border border-[#30D158]/20 bg-[#30D158]/[0.07] px-4 py-3 text-[13px] text-[#9BF0B0]">
          <Play className="h-4 w-4 shrink-0" aria-hidden="true" />
          Class complete — try replaying “Automate the job” or reset to start the
          next group.
        </div>
      )}
    </ClassroomDialog>
  );
}
