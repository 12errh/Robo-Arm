'use client';

import React from 'react';
import { Camera, ShieldCheck, VideoOff } from 'lucide-react';
import ClassroomDialog from './ClassroomDialog';

interface CameraConsentModalProps {
  open: boolean;
  onAllow: () => void;
  onDecline: () => void;
  onClose: () => void;
}

export default function CameraConsentModal({
  open,
  onAllow,
  onDecline,
  onClose,
}: CameraConsentModalProps) {
  return (
    <ClassroomDialog
      open={open}
      onClose={onClose}
      eyebrow="Camera permission"
      title="Use your camera for hand tracking?"
      size="md"
      testId="camera-consent"
    >
      <div className="flex items-start gap-3 rounded-[18px] border border-white/[0.07] bg-white/[0.035] p-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#30D158]/15 text-[#6BE58B]">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-[14px] font-semibold text-white/90">
            Video stays on this device
          </p>
          <p className="mt-1 text-[13.5px] leading-relaxed text-white/55">
            When enabled, the live camera preview appears only in the Hand tab.
            Your hand is tracked by MediaPipe in this browser tab; no frames are
            recorded, uploaded, or sent to any server.
          </p>
        </div>
      </div>

      <ul className="mt-4 space-y-2 text-[13.5px] leading-relaxed text-white/65">
        <li className="flex gap-2.5">
          <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#7CC0FF]" aria-hidden="true" />
          The camera stays off until you choose to enable it.
        </li>
        <li className="flex gap-2.5">
          <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#7CC0FF]" aria-hidden="true" />
          You can turn it off at any time; RoboVerse stops the camera and clears
          the preview.
        </li>
        <li className="flex gap-2.5">
          <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#7CC0FF]" aria-hidden="true" />
          Mission progress is saved only in this browser. No account is needed.
        </li>
      </ul>

      <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
        <button
          type="button"
          onClick={onAllow}
          data-testid="camera-consent-allow"
          className="press inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-white px-5 text-[14px] font-semibold text-[#08090c] transition-colors hover:bg-white/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
        >
          <Camera className="h-4 w-4" aria-hidden="true" />
          Allow camera
        </button>
        <button
          type="button"
          onClick={onDecline}
          data-testid="camera-consent-decline"
          className="press inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full border border-white/[0.12] px-5 text-[14px] font-medium text-white/80 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
        >
          <VideoOff className="h-4 w-4" aria-hidden="true" />
          Use the virtual pad
        </button>
      </div>

      <p className="mt-3 text-center text-[12px] leading-relaxed text-white/35">
        The virtual pad in the Hand tab gives you the same Open, Fist and Pinch
        controls without a camera.
      </p>
    </ClassroomDialog>
  );
}
