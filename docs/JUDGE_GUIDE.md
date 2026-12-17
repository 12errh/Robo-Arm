# RoboVerse — Judge Presentation & Technical Guide

A complete presenter's handbook: the story, the live demo script, how the project is built, how every subsystem works, and ready answers to technical judge questions.

> **Golden rule for the pitch:** describe what the code actually does. RoboVerse is a browser-based educational robot-arm simulator with real forward/inverse kinematics, a geometric grasp simulator, on-device hand-landmark classification, and a five-mission classroom layer. It is **not** an industrial robot controller and it does **not** call a generative-AI service.

---

## 1. The 30-second pitch

> RoboVerse is a browser-based six-axis robot arm studio for classrooms. A student can jog a realistic 3D industrial arm, pick and place four payloads onto docking stations, control the arm with hand gestures, and then watch an automated pick-and-place sequence — all inside one guided five-mission lesson. The arm uses real forward and inverse kinematics calibrated to the 3D model's own joint geometry, the hand tracking runs on-device with MediaPipe, and there is no account, no server database, and no camera required because a virtual hand pad drives the same classifier. It runs entirely in the browser with Next.js, React, Three.js, and TypeScript.

### One-sentence version

> A zero-install, privacy-first robotics classroom where students learn six-axis kinematics, pick-and-place sequencing, gesture-based human–robot interaction, and automation in a guided browser simulation.

### Problem → Solution → Proof

| | |
|---|---|
| **Problem** | Real six-axis robot arms are expensive, scarce, and unsafe for a full class. Students memorize joint names instead of experiencing joint space vs. Cartesian space, gripper sequencing, and human–robot interfaces. |
| **Solution** | A single guided web studio that walks a learner from moving one joint to controlling the arm with a hand and finally automating a full pick-and-place job. |
| **What makes it credible** | Model-derived kinematics (link offsets read from the GLB hierarchy), analytical inverse kinematics with reachability checks, unit-tested mission rules, on-device computer vision, and a responsive classroom UX with privacy controls and a printable teacher guide. |
| **What makes it classroom-ready** | No account, no install for students, optional camera with explicit consent, virtual hand pad fallback, localStorage progress, keyboard controls, reduced-motion support, teacher lesson plan, print stylesheet, and a mobile layout. |

### Target user and scenario

- **Learners:** grades 6–12, 15–20 minutes, no coding required.
- **Teacher:** opens the app on a projector or shares the link; uses the built-in Teacher Guide, mission flow, and exit ticket.
- **Setting:** classroom, science fair, hackathon demo, STEM outreach, or self-directed exploration.

---

## 2. What to show the judges (demo script)

### 2.1 Two-minute live demo (safe path)

| Time | Do this | Say this |
|---|---|---|
| 0:00–0:10 | Open the app. The Welcome screen appears. | "RoboVerse is a five-mission robotics lab that runs entirely in the browser." |
| 0:10–0:20 | Click **Start Mission 1**. | "It starts with a warm welcome and a single clear objective, not a blank 3D sandbox." |
| 0:20–0:45 | In the **Move** tab, drag a joint slider (or press Q/E or use the jog pad) until Mission 1 celebrates. Click **Next mission**. | "Mission 1 teaches joints and degrees of freedom. The sliders are actual joint angles; the arm is posed by forward kinematics." |
| 0:45–1:10 | Mission 2 **Pick**: click **Move above a payload**, then click **Close** on the gripper (or drag the gripper slider closed). | "Mission 2 switches to Cartesian control. The target is an X/Y/Z point; an analytical inverse-kinematics solver computes the six joint angles." |
| 1:10–1:35 | Mission 3 **Place**: click **Fly to Station A/B/C** (whichever is enabled/nearest target) and click **Open** to release. | "Mission 3 is pick-and-place sequencing: close on the payload, carry it above the matching station, open, and the simulator settles it and measures placement error in millimetres." |
| 1:35–1:55 | Mission 4 **Hand**: on the **Hand** tab, click the **Fist** gesture on the virtual pad. | "Mission 4 teaches human–robot interfaces. The virtual pad generates synthetic 21-point hand landmarks and sends them through the exact same classifier as the optional webcam." |
| 1:55–2:10 | Mission 5 **Automate**: click **Run auto demo** and let the sequence finish; the **5/5 Class complete** celebration appears. Click **All missions** → show the board and optionally **Teacher guide** → **Print guide**. | "Mission 5 contrasts manual control with automation. Every mission is stored locally, and the teacher guide prints as a clean handout." |

**If time is shorter:** run Missions 1–3, then jump to **Hand** and **Automate** via the mission board. If a judge asks about accuracy, open **Learn → Kinematics** to show the live joint vector, TCP in millimetres, transform chain, and measured link geometry.

### 2.2 60-second backup demo (no waiting for missions)

1. Open **Explore freely**.
2. Drag the blue target in the scene or use the Move tab sliders — mention IK/FK running live.
3. Pick tab → **Run auto demo** — show the arm pick a payload, carry it to a station, release, and settle ~3.7 simulated seconds later.
4. Hand tab → drag virtual pad and press **Fist**; mention camera is optional and off by default.
5. Learn → **Teacher guide** → show print layout.

### 2.3 Demo safety rules

- **Camera is off by default.** Do not enable webcam unless a judge asks; the virtual pad proves the gesture pipeline without relying on room lighting or browser permissions.
- **A hardware GPU is strongly preferred.** On a pure software WebGL renderer (SwiftShader/VM), rendering can be very slow; the app automatically lowers quality but expect low FPS. Use the 60-second path or a machine with a real GPU for the live demo.
- **No network dependency for the lesson itself** after the page and assets are loaded. GLB, HDRIs, MediaPipe model, and WASM are served from the app's own `public/` folder. The app does not contact Gemini or any AI API.
- **Do not claim "real industrial control" or "full physics engine".** The correct framing is "kinematic simulation with a lightweight geometric grasp/placement model."

---

## 3. How the project is built

### 3.1 Tech stack

| Layer | Technology | Installed / configured version | Why it is used |
|---|---|---|---|
| App framework | Next.js App Router + React | Next 15.5.31, React 19.2.1 | Single-page client experience with fast build, metadata, and production serving |
| Language | TypeScript | 5.9.3, strict | Typed robotics math, state, and mission contracts |
| Styling | Tailwind CSS v4 + custom CSS | Tailwind 4.1.11 | Utility layout plus custom dark glass theme, slider styling, print and accessibility media queries |
| 3D rendering | Three.js | 0.187.0 | WebGL scene, PBR materials, GLB loading, HDRI/PMREM lighting, raycasting, animation |
| Motion UI | Motion (Framer Motion successor) | 12.x (manifest `^12.23.24`) | Dialog transitions with reduced-motion support |
| Icons | lucide-react | 0.553.x | Interface icons |
| Hand tracking | MediaPipe Tasks Vision (`@mediapipe/tasks-vision`) | 1.4.0 | 21-point hand landmark inference in the browser |
| Testing | Bun test runner + TypeScript compiler + ESLint | Bun, tsc, ESLint 9 | Unit tests for math/rules, static checking, lint |
| Package manager | Bun (lockfile `bun.lock`) | Bun 1.4.x | Fast install/scripts and built-in test runner |

**Important honesty note:** No application source calls Gemini or any cloud AI service, and the AI Studio template leftovers (unused `@google/genai` dependency, `GEMINI_API_KEY` example, and `metadata.json`) were removed during repository cleanup. If asked "where is the AI?", the accurate answer is: the only model is the on-device MediaPipe hand-landmark model; there is no generative-AI feature and no student data leaves the browser.

### 3.2 Local setup and commands

Requirements: Node.js 20+ and Bun (npm/pnpm also work for install/build/dev; the unit test script uses Bun's test runner) for **development**. Students only need a browser to use a deployed build. Self-hosting instructions (Docker, standalone Node, HTTPS reverse proxy) are in `docs/SELF_HOSTING.md`.

```bash
bun install            # install dependencies from bun.lock
bun run dev            # development server → http://localhost:3000
```

Production build and serve:

```bash
bun run build          # next build; emits .next/ and standalone output
bun run start          # serves the production build → http://localhost:3000
# optional: bun run start -- -p 3100
```

Quality gates (use these in a judge Q&A "how do you know it works?"):

```bash
bun run check          # typecheck + lint + unit tests in one command
bun test               # unit tests: kinematics, gestures, classroom rules
bun run typecheck      # strict TypeScript check (tsc --noEmit)
bun run lint           # ESLint
bun run build          # production build (type errors fail the build)
```

**What `next build` does here**

1. Compiles the Next.js App Router entry (`app/page.tsx` → `<RoboVerseSimulator />`) and TypeScript.
2. Bundles client components, Three.js, Motion, Tailwind CSS, and the robotics/classroom modules.
3. Emits optimized assets under `.next/` and a standalone server under `.next/standalone/` because `next.config.ts` sets `output: 'standalone'`.
4. Copies/serves static files from `public/` at the site root (`/models/...`, `/env/...`, `/mediapipe/...`, `/basis/...`).
5. `next start` serves the built app; there is no API route or database to start.

**Environment variables:** none are required for the app. `.env.example` only documents the optional `PORT` and `HOSTNAME` settings for the standalone server.

### 3.3 Build-time vs. run-time flow

```mermaid
flowchart LR
  A[Source code<br/>TS/TSX/CSS] --> B[next build]
  B --> C[.next optimized bundles]
  B --> D[.next/standalone server]
  P[public assets<br/>GLB · HDR · MediaPipe · Basis] --> E[Static serving]
  C --> F[Browser]
  D --> F
  E --> F
  F --> G[React UI shell]
  G --> H[Three.js scene in canvas]
  G --> I[Robotics libs in main thread]
  G --> J[localStorage progress<br/>session-only camera consent]
```

At runtime the browser loads one Next.js page. React owns the UI and lifecycle; an imperative `RoboVerseScene` class owns the WebGL canvas and animation loop; pure TypeScript modules own kinematics, physics, gesture classification, and classroom rules.

### 3.4 Repository map

```
app/
  layout.tsx                  metadata, viewport, dark theme, fonts
  page.tsx                    mounts <RoboVerseSimulator />
  globals.css                 Tailwind v4 theme, glass styles, slider, print/reduced-motion/a11y rules
components/
  RoboVerseSimulator.tsx      app state, mission orchestration, jog loop, consent, modal/drawer wiring
  ControlDrawer.tsx           Move / Pick / View / Hand / Learn controls and guided assists
  HandTrackerPanel.tsx        virtual hand pad + optional MediaPipe webcam loop
  ScienceLabModal.tsx         live Kinematics modal + "How the studio works"
  classroom/                  WelcomeModal, CameraConsentModal, ClassroomDialog frame,
                              ClassroomDock, MissionBoardModal, TeacherGuideModal
  ui/Slider.tsx               shared native range wrapper
lib/robotics/
  kinematics.ts               joint limits, GLB-derived geometry, FK, analytical IK, damping
  physics.ts                  payloads, stations, grasp/release/settle/placement-error step
  gestures.ts                 21-landmark gesture classifier + synthetic hand generator
  robotScene.ts               Three.js scene, arm rig, GLB loader, pointer controls, auto demo, render loop
  kinematics.test.ts          FK/IK/physics unit tests
  gestures.test.ts            classifier unit tests
lib/classroom/
  lessons.ts                  mission definitions, completion predicates, progress reducer/parser
  lessons.test.ts             mission rule and persistence tests
hooks/use-mobile.ts           matchMedia <768px hook
public/
  models/robot-arm.glb        six-axis arm model (CC0, tevy.dev)
  env/photo_studio_01_1k.hdr  studio HDRI (Poly Haven CC0)
  mediapipe/hand_landmarker.task + wasm/   on-device hand model & runtime (Apache 2.0)
  basis/                      Basis Universal transcoder (Apache 2.0)
docs/
  SELF_HOSTING.md             Docker, standalone Node, systemd and HTTPS proxy guide
  JUDGE_GUIDE.md              this presenter & technical guide
Dockerfile, docker-compose.yml  production self-hosting setup
.github/workflows/ci.yml      test, typecheck, lint and build CI
```

### 3.5 Data flow at a glance

```mermaid
flowchart TD
  subgraph Inputs
    UI[Drawer sliders / buttons]
    POINTER[Pointer drag on target or worktop]
    KEYBOARD[Keyboard / jog pad]
    VIRTUAL[Virtual hand pad]
    CAMERA[Optional webcam]
  end

  UI --> SIM[RoboVerseSimulator state]
  KEYBOARD --> SIM
  POINTER --> SCENE[RoboVerseScene target]
  VIRTUAL --> GEST[classifyHandLandmarks]
  CAMERA --> MP[MediaPipe 21 landmarks] --> GEST
  GEST --> SIM
  SIM --> SCENE

  SCENE --> IK[inverseKinematics]
  IK --> DAMP[dampJoints toward target]
  DAMP --> FK[forwardKinematics]
  FK --> STEP[stepPickAndPlace]
  STEP --> MESH[sync object meshes + telemetry]
  MESH --> SIM
  SIM --> RULES[isMissionObjectiveMet]
  RULES --> STORE[localStorage progress]
  RULES --> UI
```

---

## 4. Robotics core: how the arm actually moves

### 4.1 Coordinate convention and robot model

- Units are **metres** in simulation; angles are **degrees** at the API boundary and radians inside the math.
- The arm sits on a height-adjustable pedestal beside a workbench whose top is at `y = 0.64 m`.
- The GEOMETRY constants are not arbitrary guesses: `ROBOT_GEOMETRY` in `lib/robotics/kinematics.ts` was derived from the node hierarchy of `public/models/robot-arm.glb`. That keeps the visual rig and the kinematics model aligned.
- Workspace bounds: `x ∈ [0.50, 1.20] m`, `y ∈ [0.64, 1.62] m`, `z ∈ [0.25, 1.12] m`. Targets are always clamped into these bounds.
- The arm has **six revolute joints**, one per axis:

| Joint | Motion | Rotation axis | Limits | Role |
|---|---|---|---|---|
| J1 | Base yaw | Y | −170° to +170° | Swing the arm left/right around the pedestal |
| J2 | Shoulder pitch | X | −95° to +95° | Lift/lower the upper arm |
| J3 | Elbow pitch | X | −110° to +85° | Bend the forearm |
| J4 | Forearm roll | Z | −180° to +180° | Rotate forearm around its own axis |
| J5 | Wrist pitch | X | −120° to +120° | Pitch the tool flange |
| J6 | Flange roll | Y | −180° to +180° | Roll the tool flange |

**Home pose:** `J1 = 38°`, `J2 = 6°`, `J3 = 18°`, `J4 = 0°`, `J5 = −24°`, `J6 = 0°`. At Home, FK places the tool centre point at approximately **X 1017.2 mm, Y 1148.4 mm, Z 752.0 mm**, with the tool pointing straight down `(0, −1, 0)`.

**Degrees of freedom:** six independent joints = six DOF (position X/Y/Z plus orientation roll/pitch/yaw in general). The arm is mechanically six-axis; the IK controller intentionally solves a simpler constrained pose — see §4.3.

### 4.2 Link geometry (from the GLB hierarchy)

`ROBOT_GEOMETRY` stores exact offsets between successive joint frames (metres):

| Constant | Value | Meaning |
|---|---|---|
| `basePos` | `(0, 0.55, −0.55)` | Pedestal/base frame position |
| `shoulderOffsetInAxis1` | `(0, 0.5200, 0.2000)` | Offset from J1 axis to J2 shoulder |
| `elbowOffsetInAxis2` | `(0, 1.0188, 0.2540)` | Upper-arm vector from shoulder to elbow |
| `axis4OffsetInAxis3` | `(0, 0.1877, 0.0297)` | Small elbow/forearm offset |
| `axis5OffsetInAxis4` | `(0, −0.1846, 1.1655)` | Forearm offset from J4 to J5 |
| `axis6OffsetInAxis5` | `(0, −0.1700, 0)` | Wrist offset from J5 to J6 |
| `tcpOffsetInAxis6` | `(0, −0.2550, 0)` | Tool centre point below flange |

Derived `LINK_LENGTHS` values used by the solver:

| Quantity | Value |
|---|---|
| `a1` (shoulder offset along the planar reach axis) | 0.2000 m |
| `L2` (effective upper arm) | 1.0500 m |
| `alpha2` (upper-arm angle offset) | 0.2443 rad ≈ 14.0° |
| `L3` (effective forearm) | 1.1952 m |
| `alpha3` (forearm angle offset) | 1.5682 rad ≈ 89.85° |
| `L_tool` (wrist-to-TCP distance) | 0.4250 m |

The small angular offsets exist because the joints are not ideal textbook planar links; the solver folds them into `alpha2`/`alpha3` so the IK matches the rendered model.

### 4.3 Forward kinematics (FK): joints → tool position

`forwardKinematics(rawJoints)` in `lib/robotics/kinematics.ts`:

1. Clamp every joint to `JOINT_LIMITS`.
2. Start at `basePos` and compose the six rotations in order: **J1 rotate Y → J2 rotate X → J3 rotate X → J4 rotate Z → J5 rotate X → J6 rotate Y**.
3. Apply each frame's measured offset, recording the world positions of base, shoulder, elbow, wrist, flange, and TCP.
4. Compute **tool direction** as the local −Y axis of axis 6 (so Home gives straight down) and **reach from shoulder** as `|TCP − shoulder|`.

Mathematically this is the homogeneous transform chain shown in the UI:

```text
T = T₁ · T₂ · T₃ · T₄ · T₅ · T₆
TCP = T · [0, 0, 0, 1]ᵀ
```

The code composes rotations directly with `rotateX/Y/Z` helpers for speed and clarity; it is equivalent to the transform product.

**Used for:** driving the rendered model (`applyJointsToRig` / `syncObjectMeshes`), live telemetry (TCP, tool direction, joint positions), the kinematic skeleton overlay, reachability verification after IK, and the `Kinematics` Learn modal.

### 4.4 Inverse kinematics (IK): target → joint angles

`inverseKinematics(target, toolPitchDeg = 0, toolRollDeg = 0)` is an **analytical, elbow-up, sagittal-plane solver**. Given a Cartesian target and a desired tool pitch/roll:

1. **Clamp pitch** `φ` to ±45° (tool stays within a stable downward-ish cone).
2. **Base yaw:** `J1 = atan2(dx, dz)` for the target relative to the base, clamped to ±170°.
3. **Wrist centre:** pull back from the desired TCP by `L_tool` along the tool direction:
   - `rWrist = rTarget + L_tool · sin(φ)`
   - `yWrist = target.y + L_tool · cos(φ)`
4. **Planar 2-link solve** in the `(r, y)` plane from the shoulder:
   - `dr = rWrist − a1`, `dy = yWrist − shoulderY`
   - `dist = hypot(dr, dy)`, clamped between `minReach = |L2 − L3| + 0.08` and `maxReach = L2 + L3 − 0.03`.
   - `γ = atan2(dr, dy)`
   - Law of cosines for the elbow:
     - `β = acos((L2² + dist² − L3²) / (2·L2·dist))`
     - `κ = acos((L2² + L3² − dist²) / (2·L2·L3))`
   - `J2 = γ − β − alpha2`
   - `J3 = alpha2 − alpha3 + π − κ`
   - `J5 = φ − J2 − J3` so the tool pitch is maintained
   - `J6 = toolRollDeg`
   - `J4 = 0` (held fixed)
5. Clamp all joints to limits, run FK on the result, and compare the achieved TCP with the requested target.
6. Return `reachable = (target was inside reach) && (FK error < 0.03 m)` (3 cm), along with `clampedTarget` and `errorMeters`.

**Why analytical instead of iterative (CCD/FABRIK/Jacobian)?** Deterministic, extremely fast (no iteration loop per frame), no convergence failures, and easy to verify with unit tests. **Tradeoff:** it solves a constrained elbow-up pose with J4 locked at 0 and explicit pitch/roll instead of an arbitrary full 6-DOF orientation. That is a deliberate simplification for a teaching tool; the UI copy calls it a spherical-wrist-style analytical solver, but the implementation is the planar analytic solver above. Judges value that honesty.

**Reachability UX:** If a target is out of reach or the FK residual exceeds 3 cm, the reticle turns red and the drawer shows "out of reach"; the solver still returns the closest clamped target, and IK error is reported from FK.

### 4.5 Smoothing and motion

The scene does not snap the arm from pose to pose:

- `dampJoints(current, target, lambda, dt)` uses exponential smoothing:
  `next = current + (target − current) · (1 − e^(−λ·dt))`.
- Normal motion uses `λ = 13.0`; precision mode uses `λ = 7.5` (slower, finer).
- Gripper openness damps at `λ = 14` toward the target openness.
- `dampValue` is the same first-order filter for scalars; the timestamp clamp prevents huge jumps after tab switches or stalls.
- Precision mode (`P` key or Hand-tab pinch) attenuates target deltas in the gesture mapper and slows the arm for accurate placement.

### 4.6 Pick-and-place physics: `lib/robotics/physics.ts`

This is a **lightweight geometric simulator**, not a rigid-body dynamics engine.

**Scene contents**

- 4 payloads: Alloy Calibration Cube (cube), Brass Rotor Core (cylinder), Titanium Hex Coupling (hex), Optical Sensor Sphere (sphere), each with a `halfHeight`, `radius`, `homePosition`, and assigned `targetZoneId`.
- 3 target zones on the workbench: Station A (cyan, radius 0.112 m at x 1.04, z 0.84), Station B (amber at x 1.04, z 0.58), Station C (green at x 0.94, z 0.34); all station centres sit on the workbench top `y = 0.64 m`.

**Each simulation step** (`stepPickAndPlace`):

1. **Gripper binary thresholds:** considered closed when `gripperOpenAmount < 0.38`; open when `> 0.52`; between is transitional.
2. **Grasp test:** when nothing is held and the gripper is closed, the arm grasps the nearest ungrasped payload if the TCP is within a horizontal radius of **0.125 m** (`hypot(dx, dz)`) and vertical tolerance **0.14 m** (`|dy|`). On grasp, the payload's `grasped` flag and `graspedObjectId` are set.
3. **Carrying:** the held payload follows the TCP (x/z clamped slightly around workspace, y follows TCP − 0.01 with a floor clamp); any previous `placedZoneId` is cleared.
4. **Gravity/rest settle:** an unheld payload moves down toward its resting height (`workbenchY + halfHeight`) with a simplified gravity-like step; once within 0.015 m of the floor it is considered resting.
5. **Placement:** a resting unheld payload checks the nearest target zone. If its horizontal distance is within the zone radius (`0.112 m`), it records `placedZoneId` and `placementErrorMm = round(distance × 1000)`.
6. Returns the updated objects, `graspedObjectId`, nearest-object/distance hints, and `placedCount`.

**What this means for judges:** grasp and placement are tolerance-based geometric checks designed to be understandable, responsive, and testable. There is **no collision detection between links and objects, no friction/contact solver, and no torque/force model**. Those are listed explicitly as limitations/future work.

### 4.7 Guided assists and the auto demo

To keep Mission 2 and 3 possible for beginners despite simplified grasp geometry:

- `guideOverObject()` cancels any demo, sets IK mode, opens the gripper, and moves the TCP to `(payload.x, payload.y + 0.01, payload.z)` — the same pick height used by the auto demo, which satisfies the vertical grasp tolerance. A click on "Close" then reliably grasps the payload.
- `guideOverStation()` requires a held payload; it flies to the matching zone at `zone.x, zone.z` with height `workbenchY + halfHeight + 0.04`, so releasing settles inside the zone.
- The **Pick** tab also exposes target XYZ sliders, gripper slider/toggle, payload status list with placed/error labels, and "Reset objects".

**Auto pick-and-place state machine** (`stepAutoDemo(dt)`), total ≈ **3.7 simulated seconds**:

| Stage | Action | Target | Duration |
|---|---|---|---|
| 0 | Approach | hover above payload at `workbenchY + 0.30` | 0.65 s |
| 1 | Lower | `payload.y + 0.01` (pick height) | 0.55 s |
| 2 | Close gripper | gripper target 0.08 | 0.35 s |
| 3 | Carry | hover above matching station at `workbenchY + 0.30` | 0.75 s |
| 4 | Place | `workbenchY + halfHeight + 0.03` | 0.55 s |
| 5 | Release | gripper target 1.0 | 0.35 s |
| 6 | Return | hover above station, then resume IK mode | 0.50 s |

If all payloads are already placed, `startAutoPickAndPlace()` resets the objects first. The demo marks `autoDemoStep` in telemetry, which Mission 5 uses as proof that automation actually ran.

### 4.8 Rendering pipeline: Three.js scene

`lib/robotics/robotScene.ts` (~3,400 lines) is the imperative rendering engine. It is isolated from React so the render loop never causes React re-renders.

**Renderer and lighting**

- `WebGLRenderer` with `powerPreference: "high-performance"`, sRGB output, ACES Filmic tone mapping, exposure 1.0, PCF soft shadows on hardware GPUs.
- Pixel ratio capped at `min(devicePixelRatio, 2)`; shadow map 2048 on GPU.
- Environment: starts with Three's `RoomEnvironment` via PMREM as an instant fallback, then loads the equirectangular HDRI `/env/photo_studio_01_1k.hdr`, converts it through `PMREMGenerator`, and uses it as image-based lighting.
- Lights: hemisphere + key directional (cast shadow) + fill + rim directional, plus optional RectAreaLights on hardware GL.
- Fog and dark studio backdrop give depth; camera uses `OrbitControls` (damping, no pan, distance 0.9–6.8 m, polar limit 0.492π) with four presets:

| Preset | Camera position | Look target |
|---|---|---|
| Overview | `(0.55, 1.98, 3.62)` | `(0.52, 0.98, 0.22)` |
| Bench | `(1.04, 1.80, 2.55)` | `(0.86, 0.78, 0.62)` |
| Side | `(3.80, 1.90, 1.35)` | `(0.50, 1.05, 0.28)` |
| Wrist | `(1.12, 1.68, 2.35)` | `(0.88, 0.90, 0.64)` |

**Arm model loading**

1. On startup a **procedural robot arm** is built immediately so the scene renders even while/if the GLB loads slowly or fails.
2. `loadTevyRobotArm()` asynchronously loads `/models/robot-arm.glb` with `GLTFLoader`, `KTX2Loader` pointed at `/basis/`, and `MeshoptDecoder` (supporting compressed texture/geometry assets).
3. Template cell nodes (`body`, `cell_gate`, `fittings`) are removed; materials are upgraded: satin paint, clearcoat, metallic chrome, screen material, environment map intensity, anisotropy.
4. It locates axis nodes `axis_1` … `axis_6` and gripper fingers `gripper_finger_L/R`. If every required node exists, the GLB replaces the procedural arm (`modelSource = 'glb'`) and the pedestal is attached. If load or node validation fails, the procedural arm stays and an error status is reported (`modelSource = 'procedural'`). This fallback path is a robustness feature worth mentioning.
5. Joint mapping: axis1 rotation.y = J1, axis2 rotation.x = J2, axis3 rotation.x = J3, axis4 rotation.z = J4, axis5 rotation.x = J5, axis6 rotation.y = J6. Gripper fingers slide ±X proportional to openness.

**Per-frame tick** (`requestAnimationFrame`):

1. Compute `dt` from `THREE.Clock`, capped to avoid large teleport steps.
2. Ease drawer lens-shift and step the auto demo with `dt`.
3. Exponential-damp joints and gripper toward targets; apply to rig.
4. Run FK → `stepPickAndPlace` → sync payload mesh transforms, target zone highlight, reticle color/availability, optional kinematic skeleton lines.
5. Update attract-mode orbit/camera transitions/OrbitControls; render.
6. Push telemetry to React at **≤10 Hz** (React state updates are throttled; the render loop stays imperative).
7. Reuse scratch `Vector3` objects and prebuilt geometry/materials to minimize per-frame allocations.

**Interactive targets and pointer handling**

- The blue target reticle is a draggable 3D orb: pointer hit-test uses 30 px mouse / 46 px touch radius. Dragging raycasts onto a horizontal plane at the target's Y height; tap (movement under 7 px) raycasts the workbench plane and moves the target in X/Z if inside the worktop.
- Manual pointer drag/tap disables auto demo, switches to IK mode, and notifies the simulator that input is manual.
- Keyboard and jog pad compute **camera-relative** movement: camera forward projected to horizontal, right = cross(forward, up); diagonals normalized by √½; W/S-like arrows move forward/back, A/D left/right, Q/E down/up.
- Desktop lens shift shifts the projection right when the drawer covers part of the screen; mobile lifts the render upward so the workbench stays visible above the bottom sheet.
- Software WebGL fallback: detects SwiftShader/llvmpipe/software renderers, disables MSAA and shadows, lowers pixel ratio/shadow resolution, skips heavy lights, and uses a GPU-fence/setTimeout step workaround so frames still advance under software rendering (slow, but functional for CI/QA).

**Disposal:** cancel animation frames/timeouts, remove listeners and OrbitControls, dispose geometries/materials/textures/renderer, close KTX2 loader. This prevents WebGL context and memory leaks on unmount.

## 5. Hand tracking and human–robot interface

### 5.1 Two input paths, one classifier

RoboVerse never requires a camera. The Hand tab offers:

1. **Virtual hand pad (default, always available):** a drag canvas with Open, Fist, and Pinch controls. It calls `generateSyntheticHandLandmarks(...)` to synthesize a realistic 21-point hand skeleton for the selected position/openness/pinch state, then runs the **same** `classifyHandLandmarks()` used by webcam input. This is a great demo point: the virtual pad is not a separate shortcut path that fakes a command; it exercises the real gesture-classification pipeline deterministically.
2. **Optional webcam (explicit consent required):** MediaPipe Hand Landmarker returns 21 normalized 3D landmarks per frame on-device; those landmarks go through `classifyHandLandmarks()`.

The simulator only pushes hand commands to the scene while the Hand tab is active and the drawer/panel is mounted. Any manual jog, slider, pointer drag, or keyboard use calls `handleUserControl()`, sets input source to `manual`, and disables active webcam control so a student always knows who is driving.

### 5.2 Gesture classification algorithm: `lib/robotics/gestures.ts`

Input: 21 MediaPipe-format landmarks (normalized x/y, relative z), optional previous target and gripper value, optional config.

1. **Palm frame:** palm centre = average of wrist (0), index MCP (5), middle MCP (9), pinky MCP (17). Palm scale = `max(0.05, distance2D(wrist, middleMCP))`, used to make thresholds invariant to how close the hand is to the camera.
2. **Finger extension:** for each finger, compare tip distance/extent to PIP joint ratio; threshold `> 1.12` for index/middle/ring/pinky, `> 1.08` for thumb relative to the pinky MCP. Count extended fingers and track per-finger booleans.
3. **Openness:** normalized average finger-tip distance from the wrist, scaled: `openness = clamp((avgTipNorm − 0.95) / 0.95, 0, 1)`.
4. **Pinch ratio:** 3D distance between thumb tip and index tip divided by palm scale.
5. **Gesture priority (first match wins):**
   - **PINCH_PRECISION:** pinch ratio `< 0.36` and (middle or ring extended or openness > 0.32) → precision mode; deltas toward target are scaled by `precisionScale = 0.35`.
   - **OPEN_PALM:** at least 3 fingers extended or openness `> 0.65` → gripper open target 1.
   - **CLOSED_FIST:** zero extended fingers and openness `< 0.35` → gripper target 0 (grasp).
   - **POINT_TRACK:** fallback tracking pose if a hand is detected; otherwise **NONE** when no valid landmarks.
6. **Workspace mapping:** normalized hand position is mirrored in X (selfie-camera convention; configurable), inverted in Y, and mapped from a central 0.15–0.85 input window into the arm workspace x/z ranges. Palm size (depth estimate `clamp((palmScale − 0.12) / 0.18, 0, 1)`) adds a depth component to z, scaled to 65% of z-range plus offset. The resulting `workspaceTarget` feeds `scene.applyHandControl()` → IK.
7. **Returned result:** detected flag, gesture type, human label, palm centre, openness, pinch ratio, precision mode, gripper target, workspace target, finger-extension flags.

**Unit tests** cover an open palm mapping into the workspace, a closed fist producing grip, and pinch attenuating movement below half of normal delta.

### 5.3 MediaPipe webcam pipeline: `components/HandTrackerPanel.tsx`

- **Permission and consent:** clicking the camera toggle does **not** call `getUserMedia` directly. If consent is not already granted in this session, the app opens `CameraConsentModal`. Only **Allow camera** sets consent `granted` and enables the camera; **Use the virtual pad** sets consent `declined` and leaves the camera off. Consent is intentionally not stored (session-only) so shared classroom devices ask each learner.
- **Preflight checks:** secure context (`window.isSecureContext`), MediaPipe support, and `navigator.mediaDevices?.getUserMedia` must exist; otherwise a clear error is shown.
- **Stream request:** `getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" }, audio: false })` with a fallback to `{ video: true, audio: false }` if the ideal constraints are over-constrained/not found. The stream is attached to a hidden/overlay `<video>` element and played.
- **Model loading (lazy):** only when webcam control is enabled, the component dynamically imports `@mediapipe/tasks-vision`, creates `FilesetResolver.forVisionTasks('/mediapipe/wasm')`, then `HandLandmarker.createFromOptions({ baseOptions: { modelAssetPath: '/mediapipe/hand_landmarker.task', delegate: 'GPU' | 'CPU' }, runningMode: 'VIDEO', numHands: 1 })`. GPU delegate is used when available; software renderers (SwiftShader/llvmpipe) are detected and CPU is chosen up front, plus a CPU retry if GPU creation fails.
- **Inference loop:** on each animation frame it only calls `detectForVideo(video, performance.now())` when `video.readyState >= 2` and `video.currentTime` has advanced (no duplicate inference on the same frame). The first detected hand's 21 landmarks go through `classifyHandLandmarks(..., { mirrorX: true })`, updating previous target/gripper refs and drawing the skeleton overlay. Commands are forwarded with source `'webcam'`; the classifier refuses to steer while there is no detected hand.
- **Lifecycle cleanup:** the effect cleanup sets `cancelled`, cancels the RAF, closes the landmarker, clears `video.srcObject`, and stops every media track. Switching away from the Hand tab/panel, turning the camera off, or unmounting closes the stream — the browser camera indicator turns off.
- **Errors:** maps `NotAllowedError`/`SecurityError` (permission/security), `NotFoundError` (no camera), `NotReadableError` (camera busy), `OverconstrainedError`, and insecure context to specific user messages; any camera failure disables webcam mode and returns control safely.

**Privacy wording that is true:** video frames are processed locally in the browser using the MediaPipe WASM runtime and model files served from the app's own `public/` directory. No video frames, landmarks, or student data are uploaded, recorded, or sent to a server. The app has no server endpoint to receive them.

**Verification caveat:** automated end-to-end QA verified the consent guard (declining causes 0 `getUserMedia` calls, 0 video elements, no stored consent). Live webcam inference was not exercised with a physical camera in headless CI; that is an honest residual test gap.

### 5.4 How this connects to Mission 4

Mission 4 ("Control it with your hand") completes when:

- input source is not `manual` (`virtual` or `webcam`), **and**
- a hand is detected, **and**
- either the gesture is `CLOSED_FIST` or `handGripperTarget < 0.35`.

On the virtual pad the Fist control creates synthetic landmarks classified as a fist, satisfying the mission without a camera. The real classifier is still involved, so the lesson concept is genuinely exercised.

---

## 6. Classroom layer, UI architecture, and accessibility

### 6.1 The five missions and their completion rules

Definitions and rules live in `lib/classroom/lessons.ts`; the UI renders them; unit tests test the pure predicates.

| # | Mission | Concept | Rule (`isMissionObjectiveMet`) | Typical demo action |
|---|---|---|---|---|
| 1 | Wake the robot | Joints and degrees of freedom | Max absolute joint difference from `HOME_JOINTS` ≥ 10° | Drag a joint slider, or move/jog one joint |
| 2 | Reach for a payload | Cartesian control and gripper | `graspedObjectId !== null` | Guide over a payload, then close gripper |
| 3 | Deliver it to a station | Pick-and-place sequencing | `placedCount ≥ 1` | Guide/fly to matching station, then open gripper |
| 4 | Control it with your hand | Human–robot interfaces | Non-manual input, hand detected, fist or gripper target < 0.35 | Click Fist on the virtual pad (or fist on webcam) |
| 5 | Automate the job | Automation and repeatability | `autoStarted`, start snapshot captured, demo running, and `placedCount` increased after auto start | Click Run auto demo and let it place one payload |

**Anti-false-positive design for Mission 5:** permission to complete isn't "auto demo started". The simulator records `placedAtAutoStart` when the demo begins and requires `placedCount > placedAtAutoStart` while the demo step is active. Pre-existing placements cannot satisfy it.

**Mission lifecycle:** `ClassroomSnapshot` is rebuilt from scene telemetry: joints, grasped ID, placed count, auto demo step, input source, hand detected, gesture, gripper target. `EvaluationContext` tracks auto start state and the placed count at that moment. When the active mission predicate turns true, the simulator calls `completeMission()`, shows an aria-live celebration toast for ~8 s, and the dock button changes to Next mission (or "Class complete" at 5/5).

### 6.2 Progress persistence and sanitization

- Storage key: `roboverse:classroom:v1` in `localStorage`; shape `{ onboarded, completed: MissionId[], activeMissionId, updatedAt }`.
- `parseProgress(raw)` validates unknown/JSON data: rejects non-objects, filters unknown mission IDs, deduplicates and sorts completed IDs into canonical mission order, sanitizes `activeMissionId`, and falls back to empty progress. Corrupt or hand-edited storage cannot crash the app.
- Reducers: `markOnboarded`, `setActiveMission`, `completeMission` (idempotent, sorted, marks onboarded), `nextMissionId` (first uncompleted mission in order), `resetProgress` (clears completions; keeps `onboarded` by default; clears active mission).
- **Mission board:** shows progress bar and cards per mission with Current/Done badges; Start/Replay any mission (even completed ones), teacher guide access, and Reset progress with an inline "Reset all progress?" confirmation (`cancel` / `yes, reset`).
- **Reset scope:** resetting progress resets classroom progress and `activeMissionId`; payloads/arm remain unless the user explicitly uses Pick → Reset objects. This is expected behavior, not a bug.
- **Privacy:** only anonymous progress state is stored locally. No names, accounts, IDs, analytics, or history leave the device; camera consent is not persisted.

### 6.3 Component and state architecture

- `RoboVerseSimulator.tsx` is the single client orchestrator. It owns scene lifecycle (construct once, dispose on unmount), telemetry state, active tab/drawer/modal state, classroom progress state, hand/webcam state, camera preset, attract mode, fullscreen, jog holds, and refs used by the imperative animation/event listeners.
- **Why refs + throttled telemetry:** the Three.js scene updates at animation-frame rate; pushing telemetry to React at ≤10 Hz avoids setState storms and keeps the main thread free for rendering. Input handlers read latest values through refs, so they do not need to be recreated on every state change.
- **No global state library:** the state graph is small enough for React state/reducers in one shell; pure logic lives in typed modules (`kinematics`, `physics`, `gestures`, `lessons`) so it is easy to test.
- **Accessible dialogs:** shared `ClassroomDialog` stores previously focused element, locks page scroll, closes on Escape during capture phase so only the top dialog closes, focuses a control, traps Tab/Shift+Tab inside the dialog, restores focus on close, and uses `role="dialog"`, `aria-modal="true"`, `aria-labelledby`. Motion respects reduced-motion preference.
- **Keyboard controls:** arrows move camera-relative X/Z, Q/E lower/raise, R returns Home, P toggles precision, Esc closes the top overlay/drawer. Inputs/typing targets/overlays/attract mode are excluded from global shortcuts. Window blur stops held jogs.
- **Attract/kiosk mode:** after 45 s of inactivity (`ATTRACT_IDLE_MS = 45_000`) with no overlays, drawer, webcam, or demo, the scene enters a gentle attract orbit; any pointer activity or touch resets the timer; the takeover overlay returns the arm safely to overview. Respects reduced motion.
- **Responsive layout:** `useIsMobile()` uses `matchMedia('(max-width: 767px)')` via `useSyncExternalStore`; below 768 px the drawer becomes a bottom sheet, the classroom dock moves to the bottom, and the 3D camera lens-shifts upward so the workbench is not hidden.
- **Testing hooks:** root data attributes (`data-placed-count`, `data-model-source`, `data-attract`, `data-drawer-open`, `data-active-tab`, `data-active-mission`, `data-completed-missions`) support deterministic E2E assertions without changing user behavior.

### 6.4 Classroom tools bundled in the product

- **Welcome modal:** Start Mission 1, Explore freely, Teacher guide; explains 6-axis arm, 4 payloads, 3 stations, 5 missions (~3 min each), ~15–20 min total, no camera required, private by design.
- **Classroom dock / mission coach:** idle pill shows Guided missions N/5 + board access; active card shows Mission N of 5, progress dots, goal, collapsible steps/tip, and one primary action (Next / All missions). The drawer also shows a compact mission coach strip.
- **Celebration toast:** polite status announcement, includes Next mission or Class complete.
- **Teacher Guide modal:** quick facts (15–20 min, 45-minute plan adaptation, pairs/groups, grades 6–12, no coding, camera optional, privacy local), learning goals, minute-by-minute lesson flow, missions summary table, exit ticket questions, observation checklist, privacy note, differentiation/accessibility/troubleshooting, and Print guide button.
- **Print stylesheet (`app/globals.css`):** white page, hides everything outside `.teacher-print` using visibility rules, hides dialog header/actions, removes overlay positioning so only the guide content prints; verified in browser QA as visible print content with zero visible buttons.
- **Reduced motion / contrast:** CSS `prefers-reduced-motion` reduces animation durations to near-zero; scene motion respects reduced motion (instant camera/lens shift, slower attract orbit, no breathing pulse); `prefers-contrast: more` and `prefers-reduced-transparency` make glass surfaces solid; dialog animations use 0.01 s durations.
- **Rollback safety:** `handleResize`, pointer listeners, and `dispose()` clean up; scene can be unmounted/remounted by React Strict Mode without duplicate loops or leaked contexts.

### 6.5 Performance characteristics

- Render loop is imperative and decoupled from React; telemetry is throttled to 10 Hz.
- Reused scratch vectors and cached maps reduce garbage collection; geometry/materials are disposed on unmount.
- Hardware-GPU defaults: MSAA, pixel ratio capped at 2, 2048 shadow maps, HDR environment + optional RectArea lights. The first GLB load is ~1.45 MB; HDRI ~1.6 MB; MediaPipe model 7.8 MB plus WASM only loaded if camera is enabled.
- Software renderer detection degrades gracefully (no MSAA/shadows, pixel ratio 1, simpler lights, fence-based frame pacing). In automated headless Chromium using SwiftShader, rendering ran at only ~1.4 fps at 1440×900 (simulation physics dt capped at 50 ms in the jog loop), so QA was done at reduced viewport/DPR while visual screenshots used full resolution. **Do not claim a measured 60 fps benchmark** — no formal multi-device GPU benchmark was run.
- The classroom UI and pure logic are fast; the dominant cost is 3D rendering and MediaPipe inference only when webcam is on.

---

## 7. Verification, testing, and evidence

### 7.1 Automated checks and last observed results

| Check | Command | Result |
|---|---|---|
| Unit tests | `bun test` | **14 passed, 0 failed** |
| TypeScript | `bunx tsc --noEmit` | **clean** |
| Lint | `bun run lint` | **clean** |
| Production build | `bun run build` | **succeeded** |
| End-to-end classroom flow (headless Chromium/Playwright) | custom QA script | **11/11 steps passed**, no console/page errors |

**Unit test coverage (14):**

- Kinematics/physics (5): FK at zero angles yields TCP around y 1.5–1.8 m, z 1.0–1.2 m with tool down; IK round-trips six workbench targets under 2 mm error with tool near vertical; joint limits/clamping works; HOME TCP is above bench; pick cube → carry → settle in Station A increments placed count and reports error under 10 mm.
- Gestures (3): open palm maps into workspace; closed fist selects grip; pinch precision attenuates delta (<0.5× normal).
- Classroom (6): mission predicates for all five missions, including auto-demo context; progress parse/sanitization/order; reducer transitions/reset.

**E2E flow (11 checks):** teacher guide opens/prints state; back to welcome; Missions 1–5 each complete via real UI interaction; teacher print CSS state (print wrapper visible, header/actions hidden, 0 visible buttons, white background); reset progress works; camera consent guard (decline leaves 0 getUserMedia calls/videos, no stored consent); mobile dock/drawer visible at 390×844. The earlier guided-pick bug was found and fixed by this flow: `guideOverObject()` originally hovered 0.22 m above the payload while grasp requires vertical distance <0.14 m; now it targets `payload.y + 0.01`, matching the auto-demo pick height.

**Reproducibility note:** the 14 unit tests are committed in the repo and run with `bun test`. The 11-step browser E2E flow was run with an external headless-Chromium Playwright QA script against the local production server; that QA harness is not part of the app's package dependencies, so judges can reproduce the committed suite directly and the E2E results are reported as last observed QA evidence.

### 7.2 What was NOT tested / claims to avoid

- No physical webcam/microphone/LED test in CI; only consent guard and synthetic/unit path verified. (No microphone is ever requested.)
- No formal FPS benchmark across devices; no Safari/Firefox cross-browser test matrix was run (Chromium headless QA).
- No load/soak test over hours; no multi-user concurrency (not applicable, client-only).
- No automated visual regression snapshots.
- No physical robot hardware integration; no real collision detection, dynamics, force/torque, or safety certification.
- `bun run check` runs typecheck, lint and unit tests together. Run `bun run lint` and `bun run typecheck` separately when claiming lint/type quality. `next.config.ts` keeps strict TypeScript, so type errors fail the build.

## 8. Judge Q&A bank

Answer in the first sentence, then add detail only if asked. The "depth" line is your backup.

### 8.1 Product, problem, and differentiation

**Q1. What problem does RoboVerse solve?**
Robots are expensive and scarce, so robotics classes often stay theoretical. RoboVerse gives every student a browser-based six-axis arm where they can feel joint space vs. Cartesian space, practice pick-and-place sequencing, try gesture control, and run automation in a single 15–20 minute lesson.
*Depth:* no install/account, teacher guide and printable handout included, works without a camera.

**Q2. Who is it for?**
Grades 6–12 STEM classrooms, outreach events, and self-guided learners. It requires no coding.

**Q3. What is genuinely new or impressive here compared with a Unity demo or a Scratch simulation?**
Four things together: kinematics derived from the actual rendered model's geometry; analytical IK with live reachability checks; one gesture-classification pipeline used by both the virtual pad and optional on-device webcam; and a complete classroom layer (five validated missions, teacher guide, consent flow, accessibility, print).
*Depth:* most student demos stop at moving a 3D model; this closes the loop from input → math → simulation → assessment → classroom operations.

**Q4. Is this an AI project?**
The only AI/ML component is the optional on-device MediaPipe hand-landmark perception model. The gesture classifier, kinematics, physics, mission rules, and automation are deterministic code. There is no LLM, no generative AI feature, and no cloud AI API call.

**Q5. Why "RoboVerse"?**
It's a self-contained robotics universe/studio for the browser where a student progresses from moving one joint to orchestrating a complete automated job.

### 8.2 Robotics, math, and simulation

**Q6. What are the six degrees of freedom?**
Base yaw (J1, Y), shoulder pitch (J2, X), elbow pitch (J3, X), forearm roll (J4, Z), wrist pitch (J5, X), and flange roll (J6, Y). Six independent rotations give full 6-DOF motion capability; our controller deliberately uses a constrained analytic solution.

**Q7. Explain forward vs. inverse kinematics.**
FK starts with six joint angles and composes six transforms to compute the tool centre point (TCP) in Cartesian space. IK starts with a desired Cartesian target and solves for joint angles. FK is used to draw the arm and verify pose; IK drives target/pointer/hand/auto control.
*Depth:* FK composes J1 Y → J2 X → J3 X → J4 Z → J5 X → J6 Y with model-measured offsets; IK is planar elbow-up analytic using law of cosines, then verified with FK.

**Q8. How accurate is your IK?**
Unit tests round-trip six workbench targets with FK residual under 2 mm; the app marks a target reachable only if FK residual is under 30 mm (3 cm) and pitch is within limits.
*Depth:* residual is computed after clamping joints by rerunning FK; reachability flag uses both raw reach envelope and FK error.

**Q9. Where did your link lengths come from?**
From the GLB model's node hierarchy (`ROBOT_GEOMETRY` in `kinematics.ts`), then reduced to effective planar lengths: upper arm 1.050 m, forearm 1.195 m, tool length 0.425 m, shoulder offset 0.200 m. Angular offsets alpha2/alpha3 fold non-textbook joint offsets into the solve, so visual and mathematical models agree.

**Q10. Why is J4 fixed at zero in IK? Is that a bug?**
It's a deliberate simplification. The arm is mechanically six-axis and J4 works in manual joint mode, but the analytic IK solves a constrained elbow-up pose in the sagittal plane with J4 = 0 and explicit tool pitch (J5) and roll (J6). This makes motion deterministic, fast, and easy to test. A general 6-DOF numerical IK for arbitrary orientation is future work.
*Depth:* grasp/place tasks don't need arbitrary wrist roll of the forearm; the UI's "spherical-wrist" wording is conceptual; actual code is the planar analytic solver.

**Q11. What happens when a target is unreachable?**
The target is clamped into workspace bounds and the IK input is clamped to the reachable annulus (between `|L2−L3|+0.08` and `L2+L3−0.03`). The solver returns the closest pose, recomputes FK, marks `reachable = false` if error ≥ 3 cm, and the reticle turns red with an "out of reach" status.

**Q12. Why analytic IK rather than iterative CCD/FABRIK/Jacobian?**
No iteration, guaranteed deterministic result, minimal per-frame cost, and simple unit testing. Tradeoff: less general orientation handling. For a teaching demo that needs crisp, repeatable response under pointer/hand input, analytic is the right boring choice.

**Q13. How does pick-and-place work? Does it use a physics engine?**
No full physics engine; it's a lightweight geometric stepper. Gripper closed below 0.38, open above 0.52; grasp requires TCP within 12.5 cm horizontally and 14 cm vertically of the payload; held payload follows TCP; released payload settles to bench height; if within a station radius of 11.2 cm, it records placement and computes error in millimetres.
*Depth:* simplified gravity settle, no contact/friction constraints, no collision detection between all links and objects.

**Q14. How is placement error calculated?**
When an unheld payload comes to rest, the stepper finds the nearest station; if it is within the station radius, it records `round(horizontal_distance_in_metres × 1000)` as `placementErrorMm`. Station center at bench top; it's a simulation metric for repeatability feedback, not a sensor-calibrated measurement.

**Q15. What does the auto demo actually do?**
A seven-stage timed state machine: approach hover (0.65 s), lower (0.55 s), close gripper (0.35 s), carry to station hover (0.75 s), place (0.55 s), release (0.35 s), return hover (0.50 s) — about 3.7 simulated seconds. Each stage sets an IK target; damping drives the arm smoothly; after release the payload settles and Mission 5 checks that placed count increased after auto start.

**Q16. What is the difference between auto demo and "automation" in industry?**
This is a scripted pick-and-place sequence — the lesson-level concept of automation and repeatability. It is not motion planning, PLC ladder logic, ROS, or learned control. It gives students a concrete contrast between manual control and a repeatable programmed job.

**Q17. Why does the Home pose point straight down?**
It's a natural ready pose over the bench; FK computes TCP ≈ (1017, 1148, 752) mm with tool direction (0, −1, 0). The IK solver assumes a downward-ish tool pitch cone of ±45° for stable top-down pick/place.

### 8.3 3D graphics and performance

**Q18. Why Three.js and WebGL?**
Zero-install browser 3D, mature GLB/HDRI/PBR support, and full control over the render loop without shipping a large game engine. Students can run it on a Chromebook or classroom laptop with WebGL.
*Depth:* Next.js bundles the UI; Three.js owns the canvas; custom code handles kinematics, scene assembly, pointer picking, and demo automation.

**Q19. What does your rendering pipeline do?**
WebGLRenderer with sRGB output, ACES Filmic tone mapping, PMREM-converted studio HDRI for image-based lighting, directional key/fill/rim lights with soft shadows, PBR materials with clearcoat/metalness, OrbitControls, and a runtime-loaded GLB arm with a procedural fallback.
*Depth:* shadow map 2048, DPR capped 2, fog and studio pedestal/benches built procedurally.

**Q20. Why is there a procedural fallback arm?**
Robustness: the page can show an articulated arm immediately before the 1.45 MB GLB finishes loading, and if the GLB fails or lacks required joint nodes it falls back instead of leaving a blank scene. Telemetry reports `modelSource = 'glb' | 'procedural'`.

**Q21. How do you keep the UI from lagging behind 3D?**
The scene runs imperatively on requestAnimationFrame and pushes telemetry to React at 10 Hz max. Input handlers use refs, scratch vectors are reused, textures/materials are cached, and React never re-renders per frame.
*Depth:* cleanup disposes listeners, controls, geometries, materials, renderer on unmount to prevent leaks.

**Q22. How do you support low-end devices?**
Detect software WebGL (SwiftShader/llvmpipe), disable antialiasing and shadows, set DPR to 1, lower shadow resolution, skip heavy rect lights, and use a fence-based paced loop. On hardware GPUs quality scales with DPR capped at 2. Mobile uses bottom sheet + camera lens shift so the bench stays visible.
*Depth:* don't claim 60 fps benchmark; headless SwiftShader is very slow (~1.4 fps at 1440×900) and only used for functional QA.

**Q23. How does camera control work?**
Four presets (Overview, Bench, Side, Wrist) smoothly interpolate position/target while OrbitControls handles orbit/zoom (no pan). Keyboard/jog movement is camera-relative: forward is camera forward projected onto the horizontal plane, right is cross(forward, up), diagonal movement normalized.

**Q24. How does pointer dragging work on the 3D target?**
A screen-space proximity test against the orb (30 px mouse / 46 px touch) decides drag vs orbit/tap. Drag raycasts the pointer onto a horizontal plane at the target's current Y and moves the IK target; a tap on the workbench raycasts the bench plane and moves only X/Z. Movement is clamped to workspace bounds.

**Q25. How is the model licensed?**
`robot-arm.glb` is CC0 1.0 from tevy.dev; HDRI studio environments are Poly Haven CC0; MediaPipe model/WASM and Basis transcoder are Apache 2.0; Three.js and framework dependencies are MIT/their package licenses. Attribution is listed in README and About exhibit.

### 8.4 Hand tracking, vision, and privacy

**Q26. How does hand tracking work end to end?**
Optional user consent → getUserMedia 640×480 camera stream → MediaPipe Hand Landmarker returns 21 normalized 3D landmarks per video frame ({x,y,z}) → custom `classifyHandLandmarks` computes palm scale, finger extension ratios, openness, pinch ratio → maps hand position into arm workspace + grip/precision commands → IK → damped arm motion. The skeleton overlay is drawn from the same landmarks.
*Depth:* runs in browser via WASM; model `hand_landmarker.task` (7.8 MB) and WASM served locally.

**Q27. Why not call hand tracking "AI"?**
It is ML-based perception (MediaPipe model), but the control logic on top is deterministic geometric classification. Be precise: "on-device computer vision for landmark detection, deterministic heuristic classification for gestures." Do not oversell it as a trained AI feature you built.

**Q28. How do you classify open palm, fist, and pinch?**
Using ratios normalized by palm size: fingers extended when tip-to-PIP extension ratio exceeds ~1.12 (thumb 1.08); open if ≥3 extended or openness >0.65; fist if zero extended and openness <0.35; pinch if thumb-tip→index-tip 3D distance / palm scale <0.36 with openness signal. Priority: pinch → open palm → closed fist. Pinch scales target deltas by 0.35 for fine control.
*Depth:* openness is derived from average fingertip distance from wrist; all thresholds are explicit constants, not hidden magic.

**Q29. How do you make sure the hand tracking isn't flaky in a demo?**
Two ways: first, the virtual hand pad synthesizes a 21-point hand and sends it through the exact same classifier, so the demo works without camera/lighting/network; second, webcam path only processes new video frames, requires detected landmarks before steering, tunes GPU vs CPU delegate, handles permission/device errors, and stops tracks on tab leave.

**Q30. Is video sent anywhere? Can you prove privacy?**
No network upload code exists in the webcam pipeline. `getUserMedia` attaches only to a local `<video>` element; MediaPipe runs via local WASM/model files; no fetch/XHR/WebSocket to an AI service is invoked; video frames are never recorded or stored. localStorage only stores mission progress.
*Depth:* camera consent is session-only and not saved; declining never calls getUserMedia; cleanup stops all media tracks; no analytics or accounts.

**Q31. What if the user denies camera or the device has no camera?**
Consent decline leaves camera off and the Hand tab stays on the virtual pad. Missing camera/denied/busy/insecure-context errors show specific messages, disable webcam mode, and preserve virtual control. Mission 4 is completable via virtual pad.

**Q32. Why virtual pad + synthetic landmarks instead of a simple button?**
To exercise the real pipeline deterministically: testable gesture classification, same mapping code, and a valid classroom path when cameras are unavailable or privacy is a concern. It also guarantees accessibility.

**Q33. Does the app use the cloud or Gemini?**
No. There are no API routes and no calls to Gemini or any cloud service. No AI-service dependency is installed; all required assets are local under `public/`.

**Q34. How do you stop the camera when not in use?**
The webcam `useEffect` cleanup cancels animation frames, closes the MediaPipe landmarker, clears `video.srcObject`, and stops every track. The Hand panel only runs when the Hand tab is active; disabling camera or leaving the panel triggers cleanup. Consent itself is reset on reload.

### 8.5 Software engineering, testing, and operations

**Q35. Why Next.js/React/TypeScript for this?**
Next provides a polished app shell, metadata, fast production build with standalone output, and React state/component structure for the classroom UI. TypeScript strict catches contract errors across robotics, UI, and lesson logic. Three.js is isolated in an imperative scene class rather than forced through React rendering.

**Q36. How is state managed?**
Local React state + refs in `RoboVerseSimulator`; pure typed domain modules for kinematics, physics, gestures, and missions; no Redux/Zustand because there is a single page and small state graph. The 3D engine is imperative and sends throttled telemetry; React handles UI/interaction state.

**Q37. How is progress stored?**
`localStorage` under `roboverse:classroom:v1`: onboarded flag, completed mission IDs, active mission ID, timestamp. Parsing sanitizes unknown/corrupt values, filters/dedupes/sorts IDs; reset can clear completions; no PII.

**Q38. How do you test a 3D interactive app?**
Three layers: (1) pure unit tests in Bun for FK/IK/physics/gesture/mission rules; (2) strict TypeScript + ESLint + production build; (3) headless Chromium Playwright flow that starts the app and clicks through teacher guide, all five missions, print stylesheet, reset, camera-consent guard, and mobile layout. The E2E test found a real bug: guided pick hovered 22 cm above the payload while grasp allowed 14 cm; fixed to 1 cm above payload center, matching auto demo.

**Q39. What was the hardest bug you hit?**
The mismatch between the visual hover height for guided pick and the physics grasp tolerance (22 cm vs. 14 cm vertical tolerance), which made Mission 2 impossible through the guided button. Found via end-to-end QA, fixed in `guideOverObject()` and covered by the full mission flow. Also handled headless software WebGL performance by adding software-renderer degradation.

**Q40. How would you deploy this to a school?**
`bun run build` produces Next standalone output and static assets; host on any Node server, Docker host, or Vercel; no database or env secrets are required. `docs/SELF_HOSTING.md` includes a Dockerfile, Compose file, systemd unit, and Caddy/Nginx HTTPS examples. For a school-owned deployment, put it behind HTTPS (camera requires secure context), configure a custom domain, and optionally add a privacy policy; no student accounts needed.

**Q41. What are the biggest limitations?**
(a) IK is constrained analytic (J4 fixed, not arbitrary orientation); (b) physics has no collision/contact/force simulation; (c) no physical-robot interface; (d) automated tests don't exercise real webcam hardware or every browser; (e) no formal GPU performance benchmark. These are documented rather than hidden.

**Q42. What would you build next with more time?**
Full numerical 6-DOF IK / collision-aware motion planning, richer repeatability analytics, multi-language classroom support, teacher session codes/optional local-only class exports, broader browser/device testing, and optional export/import of student progress. A hardware bridge (WebSerial/ROS) only with strict safety simulation-first guardrails — not direct actuation.

### 8.6 Tough or skeptical questions

**Q43. "Isn't the physics fake?"**
It's simplified, and that's intentional for teaching. Grasp and placement use explicit geometric tolerances with settling and error measurement; there is no rigid-body dynamics or collision solver. We describe it as a kinematic simulator with a lightweight geometric pick-and-place model, not an engineering-grade physics engine.

**Q44. "Is the hand tracking just a gimmick since there's a virtual pad?"**
No. Both paths enter the same landmark classifier, and the webcam path uses real 21-point MediaPipe detection with consent, error handling, GPU/CPU fallback, and cleanup. The virtual pad exists for privacy, accessibility, and demo reliability; it does not bypass classification.

**Q45. "Can I use this to control a real robot?"**
It is explicitly an educational visualization, not a robot controller. Grasp/reachability rules are simplified and must not be used to program physical equipment. The architecture cleanly separates control targets from rendering, so a future hardware bridge could reuse commands only behind additional safety layers.

**Q46. "Did you really build the 3D arm yourself?"**
The visual GLB model is a licensed CC0 asset (tevy.dev), and the environment HDRIs are Poly Haven. We built the scene assembly, calibrated the kinematic geometry to the GLB's joint hierarchy, implemented FK/IK, procedural fallback arm, materials/pedestal/stations/payload visuals, pointer interaction, auto-demo, physics, gestures, missions, and the full UI/classroom layer. Be transparent about assets used.

**Q47. "Why does the app include Gemini if you say there's no AI call?"**
The repo began from an AI Studio template, and those leftovers were removed during repository cleanup: the unused `@google/genai` dependency, the Gemini-key `.env.example`, and the AI Studio `metadata.json` are gone. No source imports or calls any cloud AI service; the only model in the project is the local MediaPipe hand-landmark model.

**Q48. "What happens on a slow school laptop?"**
Software WebGL detection lowers quality automatically, and the scene remains functional, though a hardware GPU is recommended for smooth 3D. Classroom UI, missions, virtual pad, and pure logic are lightweight. We did not run a formal FPS benchmark; we measured ~1.4 fps in pure software SwiftShader headless Chrome, which is expected for CPU-rendered WebGL.

**Q49. "Why localStorage instead of a database or login?"**
For a 15-minute classroom lesson, accounts add friction and privacy risk. Progress is anonymous and device-local; parse sanitization prevents corrupt storage crashes; reset clears state. A teacher may reset for the next class. No student PII exists to leak.

**Q50. "What if two students share a device?"**
Progress and camera consent are handled with classroom realities in mind: mission board has Reset progress for the next class; camera consent is session-only so the next learner is asked again; no accounts or personal data persist.

---

## 9. Numbers and facts to remember

| Fact | Value |
|---|---|
| Six joints / limits | J1 ±170° Y; J2 ±95° X; J3 −110°/+85° X; J4 ±180° Z; J5 ±120° X; J6 ±180° Y |
| Home pose | J1 38°, J2 6°, J3 18°, J4 0°, J5 −24°, J6 0° |
| Home TCP | ≈ (1017, 1148, 752) mm, pointing straight down |
| Effective link lengths | shoulder offset 0.200 m; upper arm 1.050 m; forearm 1.195 m; tool 0.425 m |
| Workspace bounds | X 0.50–1.20 m, Y 0.64–1.62 m, Z 0.25–1.12 m |
| Workbench top | Y = 0.64 m |
| Reachability tolerance | FK residual < 3 cm (30 mm) |
| Grasp tolerances | horizontal 12.5 cm; vertical 14 cm; gripper closed <0.38, open >0.52 |
| Placement | station radius 11.2 cm; error = horizontal distance × 1000 rounded to mm |
| Auto demo | 7 stages, ≈3.7 simulated seconds; 4 payloads, 3 stations |
| Missions | 5 missions; welcome estimate 15–20 min, ~3 min each |
| Hand landmarks | 21; pinch ratio threshold 0.36; precision scale 0.35 |
| Storage key | `roboverse:classroom:v1` (local; no camera consent stored) |
| Assets | GLB 1.45 MB; HDRI ~1.6 MB; MediaPipe task 7.8 MB (only if camera enabled) |
| Unit tests / E2E | 14 unit tests passed; 11/11 classroom E2E checks passed |
| Core versions | Next 15.5.31, React 19.2.1, Three 0.187.0, MediaPipe Tasks Vision 1.4.0, TS 5.9.3, Bun 1.4.x |

---

## 10. Glossary for quick answers

- **TCP (Tool Centre Point):** the point at the tool tip/flange used as the arm's controlled position; `tcpOffsetInAxis6` gives 0.255 m below axis 6.
- **DOF:** independent ways a robot can move; six revolute joints → six DOF.
- **FK (forward kinematics):** joint angles → Cartesian pose. **IK (inverse kinematics):** Cartesian target → joint angles.
- **Pitch/roll/yaw:** orientation around X/Z/Y (tool pitch here is the tool's tilt in the vertical plane; tool roll spins around its axis).
- **Elbow-up:** branch of two-link IK where the elbow stays above the line between shoulder and wrist; chosen for stable top-down picking.
- **PBR:** physically based rendering — metalness/roughness materials that respond believably to image-based lighting.
- **HDRI / PMREM:** high-dynamic-range environment image preprocessed for real-time reflections/ambient lighting.
- **GLB:** binary glTF 3D model containing meshes/materials/hierarchy.
- **MediaPipe Hand Landmarker:** on-device vision model producing 21 3D hand landmarks per frame.
- **Landmark ratios:** scale-invariant comparisons (palm-size normalization) that make gesture thresholds work at different distances.
- **localStorage:** browser key-value storage scoped to the site, used here only for mission progress.

---

## 11. Presenter cheat sheet

### 11.1 The narrative arc (repeat this if judges look lost)

1. **Hook:** "A real six-axis arm costs more than a school's science budget; RoboVerse gives every student one in a browser tab."
2. **Interaction:** "In 15 minutes they move from moving a single joint, to Cartesian pick-and-place, to hand control, to automation."
3. **Credibility:** "It's not a canned animation: forward and inverse kinematics are solved from the model's measured geometry, the grasp simulator measures placement error in millimetres, and the gesture classifier is the same one used by the optional webcam."
4. **Classroom readiness:** "No accounts, no camera required, progress stays on-device, and teachers get a guided lesson flow plus a printable guide."
5. **Honesty:** "It's a teaching simulator, not industrial control; physics is simplified and IK is a constrained analytic solver."

### 11.2 Claim discipline: say this / not that

| Say | Not |
|---|---|
| "Browser-based educational robot-arm simulator" | "Real industrial robot control" |
| "Model-derived forward and analytical constrained inverse kinematics" | "Full general 6-DOF arbitrary-pose IK" |
| "Lightweight geometric grasp/placement model" | "Full rigid-body physics / collision simulation" |
| "On-device MediaPipe hand landmark detection with deterministic gesture classification" | "A custom trained AI model / cloud AI" |
| "Works without a camera via virtual pad using the same classifier" | "Requires webcam" |
| "Tested with 14 unit tests and an 11-step headless E2E flow" | "Battle-tested across all devices" |
| "No server API or student data upload" | "No server at all" (the static app is served by a web server) |

### 11.3 If the demo fails

- **Page won't load / white screen:** verify `bun run build && bun run start -- -p 3100`; check WebGL is available in browser. Use Chrome/Edge with hardware acceleration.
- **3D is very slow:** machine is on software WebGL. Switch to 60-second path or move to a GPU laptop; don't wait through long auto animations at 1 fps — explain the rendering fallback and show Kinematics modal/teacher guide.
- **GLB fails to load:** procedural arm should appear (`modelSource = 'procedural'`); continue demo, mention fallback as robustness.
- **Mission completion not firing:** ensure you are on the active mission shown in the mission board/coach; for Pick, use **Move above a payload** then close gripper; for Place, ensure payload is grasped then **Fly to station** and open; for Hand, click Fist while Hand tab active; for Automate, click Run auto demo and wait for placement.
- **Camera permission blocked:** click **Use the virtual pad** or just use the virtual pad — the lesson and Mission 4 still work.
- **Poster/Q&A backup:** this guide + README; source files `lib/robotics/kinematics.ts`, `physics.ts`, `gestures.ts`, `robotScene.ts`, `lib/classroom/lessons.ts`.

### 11.4 Pre-demo checklist

- [ ] Run `bun test`, `bunx tsc --noEmit`, `bun run lint`, `bun run build` on the demo machine.
- [ ] Serve with `bun run start` (or deploy) and open in a browser with hardware acceleration.
- [ ] Test mouse drag on the blue target and one full auto demo.
- [ ] Confirm Hand tab virtual pad Fist completes Mission 4 without camera.
- [ ] Reset progress (if a previous run left 5/5 completed) using Mission board → Reset progress → confirm; or open in a fresh browser profile.
- [ ] Know where the Teacher guide print preview is.
- [ ] Keep this guide open in a second tab for quick Q&A retrieval.

### 11.5 Closing line

> "RoboVerse takes a six-axis industrial robot arm and turns it into a complete, private, zero-install classroom experience: real kinematics and model-calibrated motion, both virtual and camera hand control, a measurable pick-and-place simulation, and a teacher-ready lesson — all running locally in the browser."
