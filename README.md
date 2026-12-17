# RoboVerse

[![CI](https://github.com/12errh/Robo-Arm-/actions/workflows/ci.yml/badge.svg)](https://github.com/12errh/Robo-Arm-/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Next.js 15](https://img.shields.io/badge/Next.js-15-black?logo=nextdotjs)](https://nextjs.org)
[![React 19](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)](https://react.dev)
[![Three.js](https://img.shields.io/badge/Three.js-0.187-black?logo=three.js)](https://threejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)

A browser-based six-axis robot arm studio for the classroom. Students move a
simulated industrial arm, pick and place payloads, steer it with a virtual or
camera-tracked hand, and finish by running an automated sequence — all in one
guided five-mission lesson.

- **Live demo:** <https://robo-armh.vercel.app>
- **Self-hosting guide:** [docs/SELF_HOSTING.md](docs/SELF_HOSTING.md)

No account, server database, API key, or installation is needed to run a
class. The simulation, robotics math, classroom logic, and all 3D/vision assets
run entirely in the browser.

## Screenshots

[![RoboVerse studio showing the six-axis robot arm, workbench, payloads, and control drawer](docs/screenshots/studio.png)](docs/screenshots/studio.png)

| Pick & place | Hand control |
| --- | --- |
| [![Pick tab with payload list, gripper control, and auto pick-and-place sequence](docs/screenshots/pick-and-place.png)](docs/screenshots/pick-and-place.png) | [![Hand tab with virtual hand pad and gesture buttons](docs/screenshots/hand-control.png)](docs/screenshots/hand-control.png) |

[![Classroom missions board listing all five guided missions](docs/screenshots/missions.png)](docs/screenshots/missions.png)

<p align="center">
  <a href="docs/screenshots/mobile.png">
    <img src="docs/screenshots/mobile.png" width="300" alt="RoboVerse on a phone with the mission bar and Move controls">
  </a>
</p>

## What students do

Five short missions build from manual control to automation:

| # | Mission | Skill | How it is completed |
|---|---------|-------|---------------------|
| 1 | Wake the robot | Joints and degrees of freedom | Move any joint at least 10° from the Home pose |
| 2 | Reach for a payload | Cartesian control and gripper state | Close the gripper around a payload |
| 3 | Deliver it to a station | Pick-and-place sequencing | Carry the payload to its matching station and release it |
| 4 | Control it with your hand | Human–robot interfaces | Close a fist on the virtual pad, or opt in to webcam hand tracking |
| 5 | Automate the job | Automation and repeatability | Run the auto pick-and-place demo and place a payload |

Missions can be replayed from the mission board, and progress can be reset for
the next class.

## Features

- **Real kinematics** — model-derived link geometry, forward kinematics, and
  analytical inverse kinematics with reachability checks and damped motion.
- **Pick-and-place simulation** — four payloads, three docking stations, grasp
  tolerances, settling, and placement error reported in millimetres.
- **Guided classroom layer** — five missions with live objective tracking,
  mission coach dock, celebration prompts, and a printable teacher guide.
- **Two gesture paths, one classifier** — a no-camera virtual hand pad and
  optional on-device MediaPipe webcam tracking feed the same 21-landmark
  classifier.
- **3D studio rendering** — Three.js WebGL scene with a glTF robot arm model,
  CC0 studio HDRI lighting, procedural fallback arm, camera presets, and
  software-WebGL quality fallback.
- **Private and self-hostable** — no analytics, no accounts, no backend data
  store; mission progress stays in `localStorage` and camera frames stay on
  the device.

## Classroom tools

- **Welcome screen** — start the lesson or open the teacher guide before
  beginning.
- **Mission coach** — a compact card shows the active mission, progress dots,
  and one-tap access to the full mission board.
- **Teacher guide** — lesson plan, learning goals, quick facts, classroom
  flow, troubleshooting, and a print stylesheet for a clean paper handout
  (use **Print guide** in the guide).
- **Mission board** — see completion history, replay a mission, or reset
  progress with confirmation.
- **Camera consent** — the webcam never starts on page load. Enabling it opens
  an explicit consent dialog; declining leaves the virtual hand pad available
  and keeps the camera off.

Progress is stored only in the browser's `localStorage`
(`roboverse:classroom:v1`). Camera consent is session-only.

## Controls

- **Move** — jog X/Y/Z, nudge individual joints, return Home, or drag the
  on-screen target sliders. Joint angles, tool position, and reachability update
  live.
- **Pick** — open or close the gripper, use guided assists (**Move above a
  payload**, **Fly to matching station**), run the auto pick-and-place demo, or
  reset payloads and placement.
- **View** — switch between Overview, Bench, Side, and Wrist camera presets.
- **Hand** — use the virtual hand pad (open palm, fist, pinch) out of the box,
  or opt in to on-device webcam tracking with MediaPipe. The arm only follows
  hand input while the Hand tab is active.
- **Learn** — kinematics and robot-arm reference notes.

Keyboard shortcuts: arrow keys orbit the camera, **Q/E** lower and raise the
arm, **R** resets Home, **P** toggles precision mode, and **Esc** closes the
active panel.

## Tech stack

| Layer | Technology |
|---|---|
| Framework | Next.js 15 (App Router, standalone output), React 19 |
| Language | TypeScript 5.9 (strict) |
| Styling | Tailwind CSS v4 + custom CSS |
| 3D rendering | Three.js (WebGL, GLB loading, HDRI/PMREM lighting) |
| Motion & icons | Motion (Framer Motion), lucide-react |
| Hand tracking | MediaPipe Tasks Vision (on-device WASM) |
| Tests & tooling | Bun test runner, ESLint 9, GitHub Actions CI |

## Run locally

**Requirements:** Node.js 20+ and [Bun](https://bun.sh) 1.4+ (Bun runs the
tests and scripts; npm also works for install, dev, and build).

```bash
bun install
bun run dev
```

Open `http://localhost:3000`.

Production build:

```bash
bun run build
bun run start
```

### Scripts

| Command | Purpose |
|---|---|
| `bun run dev` | Start the Next.js development server |
| `bun run build` | Create the production build (incl. standalone server) |
| `bun run start` | Serve the production build |
| `bun run lint` | Run ESLint |
| `bun run typecheck` | Run strict TypeScript checks (`tsc --noEmit`) |
| `bun test` | Run kinematics, gesture, and classroom logic tests |
| `bun run check` | Typecheck, lint, and tests in one command |
| `bun run clean` | Remove `.next`, `out`, and TypeScript build info |

## Self-hosting

RoboVerse is stateless and needs no database or secrets. The quickest way to
host it is Docker Compose:

```bash
docker compose up -d --build
# → http://localhost:3000
```

For standalone Node deployment, systemd, and HTTPS reverse-proxy examples
(Caddy/Nginx — needed for optional webcam access on non-localhost origins),
see **[docs/SELF_HOSTING.md](docs/SELF_HOSTING.md)**.

Environment variables are optional and only control the standalone server's
listen address (`PORT`, `HOSTNAME`); see [.env.example](.env.example).

## Privacy and safety

- The 3D simulation and all classroom logic run entirely in the browser.
- Optional webcam frames are processed on-device with MediaPipe hand
  landmarks. Video is never uploaded, recorded, or sent to a server, and the
  camera stops when you leave the Hand tab, disable it, or close the page.
- No student names, accounts, or analytics are collected. Mission progress
  stays on the device.
- RoboVerse is an educational visualization, not a robot controller. Rules in
  the simulator (reachability, grasp tolerance, collision-free placement) are
  simplified for learning and must not be used to program physical equipment.

## Accessibility and print

- Native buttons, tabs, and range inputs with visible focus rings and explicit
  labels.
- Keyboard-operable controls and a virtual hand pad as a non-camera input path.
- Reduced-motion preferences are respected by scene and interface motion.
- The teacher guide prints on a white background with navigation, headers, and
  action buttons hidden; print preview is available from the guide itself.

## Project structure

```
app/
  layout.tsx, page.tsx, globals.css, icon.svg
components/
  RoboVerseSimulator.tsx      simulation shell and state orchestration
  ControlDrawer.tsx           Move / Pick / View / Hand / Learn drawer
  HandTrackerPanel.tsx        virtual pad and optional webcam tracking
  ScienceLabModal.tsx         kinematics and robot reference modal
  ui/Slider.tsx               shared range input
  classroom/                  welcome, coach, mission board, teacher guide, consent
lib/
  robotics/
    kinematics.ts             forward/inverse kinematics
    physics.ts                grasp, release, and placement stepping
    robotScene.ts             Three.js scene, arm model, and pick-and-place demo
    gestures.ts               hand landmark gesture recognition
    *.test.ts                 unit tests
  classroom/
    lessons.ts                missions, completion rules, persisted progress
    lessons.test.ts           mission rule tests
hooks/use-mobile.ts           responsive breakpoint hook
public/
  models/, env/, mediapipe/, basis/   local 3D, vision, and transcoder assets
docs/
  SELF_HOSTING.md             deployment, Docker, systemd, HTTPS proxy guide
  screenshots/                app screenshots used in this README
Dockerfile, docker-compose.yml, .dockerignore
.github/workflows/ci.yml      CI: tests, typecheck, lint, build
```

The viewport uses a GLB arm model when available and falls back to a
procedurally built arm if the model cannot load. Robot motion is driven by a
forward/inverse kinematics model and a lightweight grasp and placement physics
stepper.

## Checks

Local quality gates (also run in GitHub Actions on every push/PR):

```bash
bun run check     # bun run typecheck && bun run lint && bun test
bun run build     # production build
```

Unit tests cover kinematics, physics, gesture recognition, and classroom
mission rules.

## License

Code is released under the [MIT License](LICENSE).

Third-party assets and licenses:

- `public/models/robot-arm.glb` — CC0 1.0, tevy.dev.
- `public/env/photo_studio_01_1k.hdr` — Poly Haven (CC0).
- MediaPipe Hand Landmarker model and WASM runtime — Apache License 2.0.
- Basis Universal transcoder — Apache License 2.0.
- Three.js — MIT License.
- Next.js, React, and other dependencies — see their package metadata.
