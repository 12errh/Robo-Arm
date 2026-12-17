'use client';

import React from 'react';
import { ArrowRight, Compass, GraduationCap, Hand, ShieldCheck } from 'lucide-react';
import ClassroomDialog from './ClassroomDialog';

interface WelcomeModalProps {
  open: boolean;
  onStart: () => void;
  onExplore: () => void;
  onOpenTeacherGuide: () => void;
  onClose: () => void;
}

const HIGHLIGHTS = [
  {
    icon: Compass,
    title: '5 guided missions',
    body: 'Move, grasp, place, control with your hand, then automate — about 3 minutes each.',
  },
  {
    icon: Hand,
    title: 'No camera required',
    body: 'Use the virtual hand pad, keyboard, or touch controls. A webcam is always optional.',
  },
  {
    icon: ShieldCheck,
    title: 'Private by design',
    body: 'The camera starts off. If you enable it, video is processed on this device only.',
  },
] as const;

export default function WelcomeModal({
  open,
  onStart,
  onExplore,
  onOpenTeacherGuide,
  onClose,
}: WelcomeModalProps) {
  return (
    <ClassroomDialog
      open={open}
      onClose={onClose}
      eyebrow="RoboVerse Classroom"
      title="Learn robotics by moving a real industrial arm"
      size="lg"
      testId="welcome-modal"
    >
      <p className="text-[15px] leading-relaxed text-white/65">
        You have a six-axis robot arm, four payloads and three docking stations.
        Follow five short missions to learn how the arm moves, picks, places and
        repeats a job on its own.
      </p>

      <div className="mt-5 grid gap-2.5 sm:grid-cols-3">
        {HIGHLIGHTS.map(({ icon: Icon, title, body }) => (
          <div
            key={title}
            className="rounded-[18px] border border-white/[0.07] bg-white/[0.035] p-4"
          >
            <span className="grid h-9 w-9 place-items-center rounded-full bg-[#0A84FF]/15 text-[#7CC0FF]">
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            <h3 className="mt-3 text-[14px] font-semibold text-white/90">
              {title}
            </h3>
            <p className="mt-1 text-[13px] leading-relaxed text-white/50">
              {body}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={onStart}
          data-testid="welcome-start"
          className="press inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-white px-5 text-[14px] font-semibold text-[#08090c] transition-colors hover:bg-white/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
        >
          Start Mission 1
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onExplore}
          data-testid="welcome-explore"
          className="press inline-flex h-12 items-center justify-center rounded-full border border-white/[0.12] px-5 text-[14px] font-medium text-white/80 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
        >
          Explore freely
        </button>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-[12px] text-white/40">
        <span>15–20 minutes · Grades 6–12 · Works with mouse, touch or keyboard</span>
        <button
          type="button"
          onClick={onOpenTeacherGuide}
          data-testid="welcome-teacher"
          className="press inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[12px] font-medium text-[#8FC4FF] underline-offset-4 transition-colors hover:text-white hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
        >
          <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
          Teacher guide
        </button>
      </div>
    </ClassroomDialog>
  );
}
