'use client';

import React, { useEffect, useId, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import {
  LINK_LENGTHS,
  type JointAnglesDeg,
  type Vec3,
} from '@/lib/robotics/kinematics';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/hooks/use-mobile';

export type ActiveModal = 'none' | 'kinematics' | 'science';

interface ScienceLabModalProps {
  activeModal: ActiveModal;
  onClose: () => void;
  joints: JointAnglesDeg;
  tcp: Vec3;
}

const SCIENCE_STEPS = [
  {
    title: 'Computer vision',
    body: 'Twenty-one 3D hand landmarks are read from the webcam, then reduced to finger-extension ratios and a thumb-to-index pinch distance.',
  },
  {
    title: 'Gesture mapping',
    body: 'Move left or right to rotate the base, raise or lower to change height, open the palm to release, close the fist to grasp, and pinch for fine control.',
  },
  {
    title: 'Forward & inverse kinematics',
    body: 'Manual joint sliders drive the arm forward from angles to Cartesian space. Hand and target control run the opposite way, solving all six angles analytically.',
  },
  {
    title: 'Pick-and-place automation',
    body: 'Four machined payloads sit on the bench. The arm lifts each one, carries it to its station, and reports the placement error in millimetres.',
  },
] as const;

export default function ScienceLabModal({
  activeModal,
  onClose,
  joints,
  tcp,
}: ScienceLabModalProps) {
  const reduceMotion = useReducedMotion();
  const isMobile = useIsMobile();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const titleId = useId();
  const open = activeModal !== 'none';

  // While the sheet animates out, AnimatePresence keeps the last rendered
  // content, so a plain fallback is enough here.
  const view: Exclude<ActiveModal, 'none'> =
    activeModal === 'none' ? 'kinematics' : activeModal;

  useEffect(() => {
    if (!open) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => closeRef.current?.focus(), 40);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [open, onClose]);

  const trapFocus = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab' || !panelRef.current) return;
    const focusable = panelRef.current.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])'
    );
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const geometry = [
    { label: 'Shoulder offset', value: LINK_LENGTHS.a1 },
    { label: 'Upper arm', value: LINK_LENGTHS.L2 },
    { label: 'Forearm', value: LINK_LENGTHS.L3 },
    { label: 'Tool flange', value: LINK_LENGTHS.L_tool },
  ];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="science-modal"
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0.01 : 0.2 }}
        >
          <div
            className="absolute inset-0 bg-black/55 backdrop-blur-md"
            onClick={onClose}
            aria-hidden="true"
          />

          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            onKeyDown={trapFocus}
            initial={
              reduceMotion
                ? { opacity: 0 }
                : { opacity: 0, y: isMobile ? 44 : 18, scale: 0.985 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              reduceMotion
                ? { opacity: 0 }
                : { opacity: 0, y: isMobile ? 30 : 12, scale: 0.99 }
            }
            transition={{
              type: reduceMotion ? 'tween' : 'spring',
              duration: reduceMotion ? 0.01 : 0.38,
              bounce: 0,
            }}
            className="glass-strong relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] sm:max-h-[86dvh] sm:max-w-[760px] sm:rounded-[28px]"
          >
            <div className="flex items-start justify-between gap-4 px-5 pb-4 pt-5 sm:px-7 sm:pt-6">
              <div className="min-w-0">
                <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-white/30">
                  {view === 'kinematics' ? 'Kinematics' : 'Science'}
                </p>
                <h2
                  id={titleId}
                  className="mt-1.5 text-[20px] font-semibold leading-tight tracking-[-0.025em] text-white/95 sm:text-[23px]"
                >
                  {view === 'kinematics'
                    ? 'Forward & inverse kinematics'
                    : 'How the studio works'}
                </h2>
                <p className="mt-1.5 max-w-[46ch] text-[12px] leading-relaxed text-white/40">
                  {view === 'kinematics'
                    ? 'Live six-axis transforms between joint space and the tool centre point.'
                    : 'Computer vision, robotics, and automation working as one system.'}
                </p>
              </div>

              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="press grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/[0.06] text-white/55 transition-colors hover:bg-white/[0.1] hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="scrollbar-thin flex-1 overflow-y-auto px-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:px-7 sm:pb-7">
              {view === 'kinematics' ? (
                <div className="space-y-3">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="rounded-[16px] bg-white/[0.04] p-4">
                      <p className="text-[10px] font-medium uppercase tracking-[0.1em] text-white/30">
                        Live joint vector
                      </p>
                      <p className="mt-2 font-mono text-[11.5px] tabular-nums leading-relaxed text-white/85">
                        [{joints.j1.toFixed(1)}, {joints.j2.toFixed(1)},{' '}
                        {joints.j3.toFixed(1)}, {joints.j4.toFixed(1)},{' '}
                        {joints.j5.toFixed(1)}, {joints.j6.toFixed(1)}]°
                      </p>
                    </div>

                    <div className="rounded-[16px] bg-white/[0.04] p-4">
                      <p className="text-[10px] font-medium uppercase tracking-[0.1em] text-white/30">
                        Tool centre point
                      </p>
                      <p className="mt-2 font-mono text-[11.5px] tabular-nums leading-relaxed text-white/85">
                        X {(tcp.x * 1000).toFixed(1)} · Y{' '}
                        {(tcp.y * 1000).toFixed(1)} · Z{' '}
                        {(tcp.z * 1000).toFixed(1)}
                        <span className="ml-1 text-white/30">mm</span>
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <article className="rounded-[16px] bg-white/[0.03] p-4">
                      <h3 className="text-[13px] font-semibold text-white/90">
                        Forward kinematics
                      </h3>
                      <p className="mt-1.5 text-[12px] leading-relaxed text-white/45">
                        Given six joint angles, homogeneous transforms compose
                        from the pedestal to the tool flange:
                      </p>
                      <p className="mt-3 rounded-[10px] bg-black/25 px-3 py-2 font-mono text-[10.5px] text-white/55">
                        T = T₁ · T₂ · T₃ · T₄ · T₅ · T₆
                      </p>
                    </article>

                    <article className="rounded-[16px] bg-white/[0.03] p-4">
                      <h3 className="text-[13px] font-semibold text-white/90">
                        Inverse kinematics
                      </h3>
                      <p className="mt-1.5 text-[12px] leading-relaxed text-white/45">
                        Given a target point, an analytical spherical-wrist
                        solver returns elbow-up angles in real time:
                      </p>
                      <p className="mt-3 rounded-[10px] bg-black/25 px-3 py-2 font-mono text-[10.5px] text-white/55">
                        J1 = atan2(dx, dz) · J5 locks the wrist vertical
                      </p>
                    </article>
                  </div>

                  <section className="pt-1">
                    <h3 className="px-1 text-[11px] font-medium text-white/40">
                      Measured link geometry
                    </h3>
                    <dl className="mt-2 grid grid-cols-2 gap-px overflow-hidden rounded-[14px] bg-white/[0.06] sm:grid-cols-4">
                      {geometry.map((item) => (
                        <div
                          key={item.label}
                          className="bg-[#0d0f14]/80 px-3 py-3"
                        >
                          <dt className="text-[10px] text-white/35">
                            {item.label}
                          </dt>
                          <dd className="mt-1 font-mono text-[12px] tabular-nums text-white/85">
                            {(item.value * 1000).toFixed(1)}
                            <span className="ml-1 text-[10px] text-white/30">
                              mm
                            </span>
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid gap-2 sm:grid-cols-2">
                    {SCIENCE_STEPS.map((step, index) => (
                      <article
                        key={step.title}
                        className="rounded-[16px] bg-white/[0.03] p-4"
                      >
                        <div className="flex items-baseline gap-2">
                          <span
                            className={cn(
                              'font-mono text-[10px] tabular-nums',
                              index === 0 ? 'text-[#6FB7FF]' : 'text-white/30'
                            )}
                          >
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <h3 className="text-[13px] font-semibold text-white/90">
                            {step.title}
                          </h3>
                        </div>
                        <p className="mt-1.5 text-[12px] leading-relaxed text-white/45">
                          {step.body}
                        </p>
                      </article>
                    ))}
                  </div>

                  <div className="rounded-[16px] bg-[#0A84FF]/[0.07] p-4 ring-1 ring-inset ring-[#0A84FF]/15">
                    <p className="text-[12px] leading-relaxed text-white/60">
                      <span className="font-medium text-white/90">
                        Try it yourself.
                      </span>{' '}
                      Drag the virtual pad to steer the arm and tap Open, Fist
                      or Pinch — no camera needed. If you choose to enable
                      camera tracking (optional, on-device), hold an open palm
                      to take control. Press{' '}
                      <kbd className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10px] text-white/80">
                        P
                      </kbd>{' '}
                      for precision and{' '}
                      <kbd className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10px] text-white/80">
                        R
                      </kbd>{' '}
                      to return home.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
