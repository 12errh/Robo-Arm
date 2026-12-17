'use client';

import React from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  GraduationCap,
  Printer,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { MISSIONS } from '@/lib/classroom/lessons';
import ClassroomDialog from './ClassroomDialog';

interface TeacherGuideModalProps {
  open: boolean;
  onClose: () => void;
}

const QUICK_FACTS = [
  { icon: Clock, label: 'Time', value: '15–20 min (45-min plan below)' },
  { icon: Users, label: 'Grouping', value: 'Individual, pairs or whole class' },
  { icon: GraduationCap, label: 'Level', value: 'Grades 6–12 · no coding needed' },
  { icon: Camera, label: 'Camera', value: 'Optional, off by default' },
  { icon: ShieldCheck, label: 'Privacy', value: 'Local processing, no account' },
] as const;

const LESSON_FLOW = [
  {
    time: '0–3 min',
    step: 'Hook & Mission 1',
    detail:
      'Ask: “How many ways can this arm move?” Students complete Wake the robot by moving one joint 10° from Home.',
  },
  {
    time: '3–10 min',
    step: 'Missions 2–3',
    detail:
      'Students reach for a payload, carry it to its matching station and release it. Check the placement error in millimetres.',
  },
  {
    time: '10–15 min',
    step: 'Mission 4 + privacy',
    detail:
      'Students try the virtual hand pad (no camera). Enable camera tracking only with consent; compare gesture and button control.',
  },
  {
    time: '15–20 min',
    step: 'Mission 5 + exit ticket',
    detail:
      'Run the automatic pick-and-place sequence, identify its four phases and complete the exit ticket below.',
  },
] as const;

const EXIT_TICKET = [
  'Name the motions used to pick up and deliver one payload.',
  'Which station does each payload belong to, and why is placement accuracy reported in millimetres?',
  'Give one advantage and one limitation of a hand-gesture interface compared with buttons or sliders.',
  'Why is an automatic sequence useful for repeating a job?',
] as const;

const OBSERVATION = [
  'Identifies the six joints and describes how one joint changes tool position.',
  'Sequences approach, grasp, carry and release without dropping a payload.',
  'Compares manual, gesture and automatic control using evidence from the task.',
  'Explains that the camera is optional and processed on this device only.',
] as const;

const DIFFERENTIATION = [
  'Extra support: use the Pick tab’s “Move above a payload” and “Fly to matching station” assists, then let the student close and open the gripper.',
  'Keyboard path: arrows move the camera, Q/E lower and raise the arm, R resets Home, P toggles precision, and Esc closes panels.',
  'No-camera option: the Hand tab’s virtual pad produces Open, Fist and Pinch gestures without any camera permission.',
  'Challenge: compare placement error across payloads, then predict how changing several joints moves the tool centre point.',
  'Accessibility: controls support touch, mouse and keyboard; reduced-motion and high-contrast system settings are respected.',
] as const;

export default function TeacherGuideModal({
  open,
  onClose,
}: TeacherGuideModalProps) {
  return (
    <ClassroomDialog
      open={open}
      onClose={onClose}
      eyebrow="RoboVerse Classroom"
      title="Teacher guide"
      size="xl"
      testId="teacher-guide"
    >
      <div className="teacher-print space-y-6">
        <section aria-labelledby="teacher-overview">
          <p className="text-[14px] leading-relaxed text-white/65">
            RoboVerse is a browser-based six-axis robot arm simulator for
            introducing engineering design, sequencing and human–robot
            interfaces. Students work through five short missions — alone, in
            pairs or as a class — and finish by running an automated
            pick-and-place sequence.
          </p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {QUICK_FACTS.map(({ icon: Icon, label, value }) => (
              <div
                key={label}
                className="rounded-[14px] border border-white/[0.07] bg-white/[0.03] px-3.5 py-3"
              >
                <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.08em] text-white/40">
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {label}
                </div>
                <p className="mt-1.5 text-[13.5px] font-medium leading-snug text-white/85">
                  {value}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="teacher-goals">
          <h3
            id="teacher-goals"
            className="text-[15px] font-semibold tracking-[-0.01em] text-white/90"
          >
            Learning goals
          </h3>
          <ul className="mt-2.5 grid gap-2 sm:grid-cols-2">
            {[
              'Identify the six joints of an industrial arm and explain degrees of freedom.',
              'Use Cartesian position (X, Y, Z) and gripper state to complete a pick-and-place task.',
              'Compare manual controls, gesture tracking and an automatic sequence as interfaces.',
              'Describe how on-device processing keeps camera data private.',
            ].map((goal) => (
              <li
                key={goal}
                className="flex gap-2.5 rounded-[14px] border border-white/[0.06] bg-white/[0.025] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-white/70"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#6BE58B]" aria-hidden="true" />
                {goal}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="teacher-flow">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3
              id="teacher-flow"
              className="text-[15px] font-semibold tracking-[-0.01em] text-white/90"
            >
              15–20 minute lesson flow
            </h3>
            <span className="text-[12px] text-white/40">
              45-minute option: pairs swap driver/observer role after each mission and compare placement accuracy.
            </span>
          </div>
          <ol className="mt-3 space-y-2">
            {LESSON_FLOW.map((item) => (
              <li
                key={item.time}
                className="grid gap-1 rounded-[16px] border border-white/[0.06] bg-white/[0.025] p-3.5 sm:grid-cols-[92px_150px_1fr] sm:gap-4"
              >
                <span className="font-mono text-[12px] tabular-nums text-[#8FC4FF]">
                  {item.time}
                </span>
                <span className="text-[13.5px] font-semibold text-white/85">
                  {item.step}
                </span>
                <span className="text-[13.5px] leading-relaxed text-white/60">
                  {item.detail}
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="teacher-missions">
          <h3
            id="teacher-missions"
            className="text-[15px] font-semibold tracking-[-0.01em] text-white/90"
          >
            Missions at a glance
          </h3>
          <div className="mt-3 overflow-x-auto rounded-[16px] border border-white/[0.07]">
            <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-white/[0.07] bg-white/[0.035] text-[11px] uppercase tracking-[0.08em] text-white/45">
                  <th scope="col" className="px-3.5 py-2.5 font-medium">#</th>
                  <th scope="col" className="px-3.5 py-2.5 font-medium">Mission</th>
                  <th scope="col" className="px-3.5 py-2.5 font-medium">Student goal</th>
                  <th scope="col" className="px-3.5 py-2.5 font-medium">Concept</th>
                  <th scope="col" className="px-3.5 py-2.5 font-medium">Discussion question</th>
                </tr>
              </thead>
              <tbody>
                {MISSIONS.map((mission) => (
                  <tr
                    key={mission.id}
                    className="border-b border-white/[0.05] align-top last:border-b-0"
                  >
                    <td className="px-3.5 py-3 font-mono tabular-nums text-white/45">
                      {mission.order}
                    </td>
                    <td className="px-3.5 py-3">
                      <span className="block font-semibold text-white/85">
                        {mission.title}
                      </span>
                      <span className="text-[12px] text-white/40">
                        {mission.duration}
                      </span>
                    </td>
                    <td className="px-3.5 py-3 leading-relaxed text-white/65">
                      {mission.goal}
                    </td>
                    <td className="px-3.5 py-3 leading-relaxed text-white/60">
                      {mission.concept}
                    </td>
                    <td className="px-3.5 py-3 leading-relaxed text-white/60">
                      {mission.discussionQuestion}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="teacher-assessment" className="grid gap-4 lg:grid-cols-2">
          <div>
            <h3
              id="teacher-assessment"
              className="text-[15px] font-semibold tracking-[-0.01em] text-white/90"
            >
              Exit ticket
            </h3>
            <ol className="mt-2.5 space-y-2">
              {EXIT_TICKET.map((question, index) => (
                <li
                  key={question}
                  className="flex gap-2.5 rounded-[14px] border border-white/[0.06] bg-white/[0.025] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-white/70"
                >
                  <span className="font-mono text-[12px] text-[#8FC4FF]">
                    {index + 1}.
                  </span>
                  {question}
                </li>
              ))}
            </ol>
          </div>
          <div>
            <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-white/90">
              Observation checklist
            </h3>
            <ul className="mt-2.5 space-y-2">
              {OBSERVATION.map((item) => (
                <li
                  key={item}
                  className="flex gap-2.5 rounded-[14px] border border-white/[0.06] bg-white/[0.025] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-white/70"
                >
                  <span
                    className="mt-1 h-3.5 w-3.5 shrink-0 rounded-[4px] border border-white/25"
                    aria-hidden="true"
                  />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="teacher-privacy">
          <h3
            id="teacher-privacy"
            className="text-[15px] font-semibold tracking-[-0.01em] text-white/90"
          >
            Privacy and safeguarding
          </h3>
          <div className="mt-2.5 rounded-[16px] border border-[#30D158]/20 bg-[#30D158]/[0.06] p-4 text-[13.5px] leading-relaxed text-white/70">
            <ul className="space-y-1.5">
              <li>• The camera is off by default and only starts after a consent dialog is accepted.</li>
              <li>• If enabled, video is processed on-device in the browser by MediaPipe; RoboVerse does not record, upload, or transmit camera frames.</li>
              <li>• A virtual hand pad provides the same gestures with no camera permission at all.</li>
              <li>• No student accounts or personal data are collected. Mission progress is stored only in this browser’s local storage and can be cleared with “Reset progress” in Classroom missions.</li>
            </ul>
          </div>
        </section>

        <section aria-labelledby="teacher-diff">
          <h3
            id="teacher-diff"
            className="text-[15px] font-semibold tracking-[-0.01em] text-white/90"
          >
            Differentiation, accessibility and troubleshooting
          </h3>
          <ul className="mt-2.5 space-y-2">
            {DIFFERENTIATION.map((item) => (
              <li
                key={item}
                className="rounded-[14px] border border-white/[0.06] bg-white/[0.025] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-white/70"
              >
                {item}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[13px] leading-relaxed text-white/45">
            Troubleshooting: if the camera is blocked or unavailable, the Hand
            tab automatically remains usable through the virtual pad. If the
            arm is out of reach, choose “Reset home” or “Reset objects” in the
            Pick tab. On smaller screens, collapse the control drawer to see the
            full workbench.
          </p>
        </section>

        <div className="teacher-guide-actions print:hidden flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
          <button
            type="button"
            onClick={() => window.print()}
            data-testid="teacher-print"
            className="press inline-flex h-11 items-center gap-2 rounded-full border border-white/[0.12] px-5 text-[13.5px] font-medium text-white/85 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print guide
          </button>
          <button
            type="button"
            onClick={onClose}
            data-testid="teacher-done"
            className="press inline-flex h-11 items-center justify-center rounded-full bg-white px-6 text-[13.5px] font-semibold text-[#08090c] transition-colors hover:bg-white/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
          >
            Done
          </button>
        </div>
      </div>
    </ClassroomDialog>
  );
}
