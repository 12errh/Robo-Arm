'use client';

import React, { useEffect, useId, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ClassroomDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  size?: 'md' | 'lg' | 'xl';
  testId?: string;
  children: React.ReactNode;
}

const SIZES: Record<NonNullable<ClassroomDialogProps['size']>, string> = {
  md: 'sm:max-w-[520px]',
  lg: 'sm:max-w-[680px]',
  xl: 'sm:max-w-[800px]',
};

/**
 * Shared modal shell for classroom flows. Matches the studio's glass surface
 * with larger type, a 44px close target, focus trap and Escape handling.
 */
export default function ClassroomDialog({
  open,
  onClose,
  title,
  eyebrow,
  size = 'md',
  testId,
  children,
}: ClassroomDialogProps) {
  const reduceMotion = useReducedMotion();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => closeRef.current?.focus(), 40);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      onClose();
    };
    // Capture phase wins over the simulator's global Escape shortcut, so only
    // the topmost dialog closes.
    window.addEventListener('keydown', onKeyDown, true);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown, true);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [open, onClose]);

  const trapFocus = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab' || !panelRef.current) return;
    const focusable = panelRef.current.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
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

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key={`classroom-dialog-${testId ?? title}`}
          className="classroom-dialog-overlay fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0.01 : 0.2 }}
        >
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-md"
            onClick={onClose}
            aria-hidden="true"
          />

          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            data-testid={testId}
            onKeyDown={trapFocus}
            initial={{ opacity: 0, y: reduceMotion ? 0 : 18, scale: reduceMotion ? 1 : 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: reduceMotion ? 0 : 12, scale: reduceMotion ? 1 : 0.99 }}
            transition={{ duration: reduceMotion ? 0.01 : 0.26, ease: [0.22, 0.8, 0.22, 1] }}
            className={cn(
              'classroom-dialog-panel relative z-10 flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] border border-white/[0.09] bg-[#101216] text-white shadow-[0_30px_90px_rgba(0,0,0,0.65)] sm:rounded-[28px]',
              SIZES[size]
            )}
          >
            <div className="classroom-dialog-header relative shrink-0 border-b border-white/[0.06] px-5 pb-4 pt-6 sm:px-7 sm:pt-7">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-[radial-gradient(120%_100%_at_20%_0%,rgba(10,132,255,0.16),transparent_65%)]" />
              <div className="relative flex items-start justify-between gap-4">
                <div className="min-w-0">
                  {eyebrow && (
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#7CC0FF]">
                      {eyebrow}
                    </p>
                  )}
                  <h2
                    id={titleId}
                    className="mt-1 text-[21px] font-semibold leading-tight tracking-[-0.02em] text-white sm:text-[24px]"
                  >
                    {title}
                  </h2>
                </div>
                <button
                  ref={closeRef}
                  type="button"
                  onClick={onClose}
                  data-testid="dialog-close"
                  aria-label="Close dialog"
                  className="press -mr-1 -mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-white/60 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="classroom-dialog-body scrollbar-thin min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-5 sm:px-7 sm:pb-7">
              {children}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
