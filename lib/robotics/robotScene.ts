import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import {
  clampJoints,
  clampWorkspaceTarget,
  dampJoints,
  dampValue,
  forwardKinematics,
  HOME_JOINTS,
  inverseKinematics,
  ROBOT_GEOMETRY,
  WORKSPACE_BOUNDS,
  type JointAnglesDeg,
  type Vec3,
} from './kinematics';
import {
  createInitialObjects,
  stepPickAndPlace,
  TARGET_ZONES,
  type LabObject,
} from './physics';

export type ControlMode = 'hand' | 'fk' | 'ik' | 'auto';
export type CameraPreset = 'overview' | 'workbench' | 'side' | 'wrist';

export interface SceneTelemetry {
  joints: JointAnglesDeg;
  tcp: Vec3;
  target: Vec3;
  gripperOpen: number;
  reachable: boolean;
  graspedObjectId: string | null;
  nearestObjectId: string | null;
  placedCount: number;
  objects: LabObject[];
  modelLoaded: boolean;
  modelSource: 'glb' | 'procedural';
  autoDemoStep: string | null;
}

export interface RoboVerseSceneCallbacks {
  onTelemetry: (telemetry: SceneTelemetry) => void;
  onModelStatus?: (status: { loaded: boolean; source: 'glb' | 'procedural'; error?: string }) => void;
  /** Fired whenever the visitor moves the arm directly (jog, drag puck, tap worktop). */
  onUserControl?: () => void;
}

// Pre-allocated scratch math helpers (zero GC in the render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _camPosTarget = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _yAxis = new THREE.Vector3(0, 1, 0);

const DEG2RAD = Math.PI / 180;

// Workbench footprint used for placement and tap/drag hit bounds.
const WORKTOP = {
  centerX: 0.87,
  centerZ: 0.66,
  width: 0.86,
  depth: 1.08,
  topY: WORKSPACE_BOUNDS.workbenchY,
  thickness: 0.042,
} as const;

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: { pos: [0.55, 1.98, 3.62], target: [0.52, 0.98, 0.22] },
  workbench: { pos: [1.04, 1.8, 2.55], target: [0.86, 0.78, 0.62] },
  side: { pos: [3.8, 1.9, 1.35], target: [0.5, 1.05, 0.28] },
  wrist: { pos: [1.12, 1.68, 2.35], target: [0.88, 0.9, 0.64] },
};

// Palette shared between the 3D studio and the floating glass UI.
const STUDIO = {
  background: 0x07080b,
  horizon: 0x12161d,
  accent: 0x4da3ff,
  accentAmber: 0xffb340,
  accentRed: 0xff5a4f,
} as const;

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function seededRandom(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createWorktopTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 1024;
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = size;
  mapCanvas.height = size;
  const ctx = mapCanvas.getContext('2d')!;
  const rand = seededRandom(1337);

  // Satin anodised aluminium base with a soft directional sheen.
  const base = ctx.createLinearGradient(0, 0, 0, size);
  base.addColorStop(0, '#3d4654');
  base.addColorStop(0.48, '#303845');
  base.addColorStop(1, '#242a34');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // Fine horizontal brushing streaks.
  for (let i = 0; i < 5200; i++) {
    const y = rand() * size;
    const x = rand() * size - 260;
    const len = 110 + rand() * 520;
    const light = rand() > 0.44;
    ctx.strokeStyle = light
      ? `rgba(235,244,255,${0.018 + rand() * 0.07})`
      : `rgba(0,0,0,${0.02 + rand() * 0.075})`;
    ctx.lineWidth = 0.6 + rand() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y);
    ctx.stroke();
  }

  // Broad surface variation.
  for (let i = 0; i < 14; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 150 + rand() * 280;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const alpha = 0.025 + rand() * 0.035;
    g.addColorStop(
      0,
      rand() > 0.5 ? `rgba(170,195,230,${alpha})` : `rgba(0,0,0,${alpha})`
    );
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  // Metrology grid: 16-division mesh, 4-division major lines.
  ctx.strokeStyle = 'rgba(214, 228, 248, 0.075)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= size; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i + 0.5, 0);
    ctx.lineTo(i + 0.5, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i + 0.5);
    ctx.lineTo(size, i + 0.5);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(224, 236, 252, 0.15)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= size; i += 256) {
    ctx.beginPath();
    ctx.moveTo(i + 0.5, 0);
    ctx.lineTo(i + 0.5, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i + 0.5);
    ctx.lineTo(size, i + 0.5);
    ctx.stroke();
  }
  // Registration crosses.
  ctx.strokeStyle = 'rgba(238, 244, 255, 0.4)';
  ctx.lineWidth = 1.6;
  for (let x = 128; x < size; x += 256) {
    for (let y = 128; y < size; y += 256) {
      ctx.beginPath();
      ctx.moveTo(x - 6, y);
      ctx.lineTo(x + 6, y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y - 6);
      ctx.lineTo(x, y + 6);
      ctx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;

  // Roughness map: brushed micro-variation.
  const rSize = 512;
  const rCanvas = document.createElement('canvas');
  rCanvas.width = rSize;
  rCanvas.height = rSize;
  const rctx = rCanvas.getContext('2d')!;
  rctx.fillStyle = '#9a9a9a';
  rctx.fillRect(0, 0, rSize, rSize);
  const rrand = seededRandom(4242);
  for (let i = 0; i < 2600; i++) {
    const y = rrand() * rSize;
    const x = rrand() * rSize - 100;
    const len = 60 + rrand() * 240;
    const v = rrand() > 0.5 ? 255 : 0;
    rctx.strokeStyle = `rgba(${v},${v},${v},${0.025 + rrand() * 0.06})`;
    rctx.lineWidth = 0.6 + rrand() * 0.9;
    rctx.beginPath();
    rctx.moveTo(x, y);
    rctx.lineTo(x + len, y);
    rctx.stroke();
  }
  for (let i = 0; i < 10; i++) {
    const x = rrand() * rSize;
    const y = rrand() * rSize;
    const r = 80 + rrand() * 180;
    const g = rctx.createRadialGradient(x, y, 0, x, y, r);
    const alpha = 0.04 + rrand() * 0.06;
    g.addColorStop(
      0,
      rrand() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`
    );
    g.addColorStop(1, 'rgba(0,0,0,0)');
    rctx.fillStyle = g;
    rctx.fillRect(0, 0, rSize, rSize);
  }
  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.anisotropy = anisotropy;

  return { map, roughnessMap };
}

function createBackdropTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  // Equirectangular studio cyclorama: deep ink overhead, a soft cool band of
  // light at the horizon that matches the fog, then a dark floor bounce.
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#04060a');
  g.addColorStop(0.3, '#080c13');
  g.addColorStop(0.42, '#0f1622');
  g.addColorStop(0.475, '#172233');
  g.addColorStop(0.5, '#1a2739');
  g.addColorStop(0.53, '#162133');
  g.addColorStop(0.6, '#0e1622');
  g.addColorStop(1, '#06080d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // Two broad cyclorama sweeps that read as bounce boards in the distance.
  for (const [cx, cy, r] of [
    [126, 236, 150],
    [382, 232, 170],
    [256, 160, 220],
  ] as const) {
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    glow.addColorStop(0, 'rgba(104, 134, 178, 0.13)');
    glow.addColorStop(0.55, 'rgba(74, 100, 140, 0.05)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFloorTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 1024;
  const cx = size / 2;
  const cy = size / 2;
  const rand = seededRandom(9001);

  // One radial texture over the whole studio floor disc (radius 34m):
  // a broad cool sheen under the installation falling off into charcoal.
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = size;
  mapCanvas.height = size;
  const ctx = mapCanvas.getContext('2d')!;
  const base = ctx.createRadialGradient(cx, cy, size * 0.004, cx, cy, size * 0.5);
  base.addColorStop(0, '#404753');
  base.addColorStop(0.05, '#313744');
  base.addColorStop(0.11, '#222834');
  base.addColorStop(0.24, '#151a23');
  base.addColorStop(0.5, '#0d1016');
  base.addColorStop(1, '#080a0e');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  const pool = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.17);
  pool.addColorStop(0, 'rgba(176, 196, 232, 0.16)');
  pool.addColorStop(0.4, 'rgba(132, 152, 188, 0.07)');
  pool.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = pool;
  ctx.fillRect(0, 0, size, size);

  // Soft cloud variation so the concrete never looks like a flat gradient.
  for (let i = 0; i < 46; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 40 + rand() * 150;
    const light = rand() > 0.5;
    const cloud = ctx.createRadialGradient(x, y, 0, x, y, r);
    cloud.addColorStop(
      0,
      light ? 'rgba(200, 214, 236, 0.022)' : 'rgba(0, 0, 0, 0.05)'
    );
    cloud.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = cloud;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Fine concrete grain.
  for (let i = 0; i < 14000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = rand() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${v}, ${v}, ${v}, ${0.008 + rand() * 0.018})`;
    ctx.fillRect(x, y, 0.5 + rand() * 1.2, 0.5 + rand() * 1.2);
  }

  const mapTex = new THREE.CanvasTexture(mapCanvas);
  mapTex.colorSpace = THREE.SRGBColorSpace;
  mapTex.anisotropy = anisotropy;

  const rSize = 512;
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = rSize;
  roughCanvas.height = rSize;
  const rctx = roughCanvas.getContext('2d')!;
  const rcx = rSize / 2;
  const rbase = rctx.createRadialGradient(rcx, rcx, 0, rcx, rcx, rSize / 2);
  rbase.addColorStop(0, '#4c4c4c');
  rbase.addColorStop(0.1, '#767676');
  rbase.addColorStop(0.3, '#989898');
  rbase.addColorStop(1, '#b6b6b6');
  rctx.fillStyle = rbase;
  rctx.fillRect(0, 0, rSize, rSize);
  for (let i = 0; i < 1200; i++) {
    const x = rand() * rSize;
    const y = rand() * rSize;
    const v = 110 + Math.floor(rand() * 90);
    rctx.fillStyle = `rgba(${v}, ${v}, ${v}, 0.14)`;
    rctx.fillRect(x, y, 2 + rand() * 12, 1 + rand() * 3);
  }
  const roughTex = new THREE.CanvasTexture(roughCanvas);
  roughTex.anisotropy = anisotropy;

  return { map: mapTex, roughnessMap: roughTex };
}

function createStageTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 1024;
  const c = size / 2;
  const rand = seededRandom(4217);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const base = ctx.createRadialGradient(c, c, size * 0.02, c, c, size * 0.5);
  base.addColorStop(0, '#333b4a');
  base.addColorStop(0.45, '#272e3b');
  base.addColorStop(0.78, '#1c222d');
  base.addColorStop(1, '#131821');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // Turned / machined concentric brushing.
  for (let r = 26; r < size * 0.5; r += 4 + rand() * 5) {
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.strokeStyle =
      rand() > 0.5
        ? `rgba(255, 255, 255, ${0.012 + rand() * 0.02})`
        : `rgba(0, 0, 0, ${0.03 + rand() * 0.035})`;
    ctx.lineWidth = 0.7 + rand() * 1.4;
    ctx.stroke();
  }
  for (let i = 0; i < 260; i++) {
    const r = 30 + rand() * (size * 0.48);
    const start = rand() * Math.PI * 2;
    const span = 0.08 + rand() * 0.75;
    ctx.beginPath();
    ctx.arc(c, c, r, start, start + span);
    ctx.strokeStyle =
      rand() > 0.5
        ? 'rgba(255, 255, 255, 0.055)'
        : 'rgba(0, 0, 0, 0.075)';
    ctx.lineWidth = 0.8 + rand() * 2;
    ctx.stroke();
  }
  // Fine speckle.
  for (let i = 0; i < 9000; i++) {
    const a = rand() * Math.PI * 2;
    const rr = Math.sqrt(rand()) * size * 0.5;
    ctx.fillStyle = `rgba(255, 255, 255, ${0.006 + rand() * 0.016})`;
    ctx.fillRect(c + Math.cos(a) * rr, c + Math.sin(a) * rr, 1.1, 1.1);
  }
  // Engraved outer index ring and ticks.
  ctx.strokeStyle = 'rgba(200, 218, 244, 0.16)';
  ctx.lineWidth = 1.5;
  for (const rr of [size * 0.435, size * 0.468]) {
    ctx.beginPath();
    ctx.arc(c, c, rr, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    const major = i % 8 === 0;
    const r0 = size * (major ? 0.435 : 0.452);
    const r1 = size * 0.468;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
    ctx.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1);
    ctx.strokeStyle = major
      ? 'rgba(200, 218, 244, 0.2)'
      : 'rgba(200, 218, 244, 0.1)';
    ctx.lineWidth = major ? 2 : 1;
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;

  const rSize = 512;
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = rSize;
  roughCanvas.height = rSize;
  const rctx = roughCanvas.getContext('2d')!;
  const rc = rSize / 2;
  const rbase = rctx.createRadialGradient(rc, rc, 0, rc, rc, rSize / 2);
  rbase.addColorStop(0, '#626262');
  rbase.addColorStop(0.5, '#828282');
  rbase.addColorStop(1, '#a2a2a2');
  rctx.fillStyle = rbase;
  rctx.fillRect(0, 0, rSize, rSize);
  for (let r = 8; r < rSize * 0.5; r += 3 + rand() * 3) {
    rctx.beginPath();
    rctx.arc(rc, rc, r, 0, Math.PI * 2);
    rctx.strokeStyle = `rgba(${rand() > 0.5 ? 255 : 0}, ${
      rand() > 0.5 ? 255 : 0
    }, 255, 0.04)`;
    rctx.lineWidth = 1;
    rctx.stroke();
  }
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = anisotropy;
  return { map, roughnessMap };
}

function createStationPadTexture(
  letter: string,
  color: string,
  anisotropy: number
): THREE.CanvasTexture {
  const size = 512;
  const c = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const tint = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.28);
  const hex = `#${tint.getHexString()}`;

  ctx.strokeStyle = hex;
  ctx.fillStyle = hex;
  ctx.lineCap = 'round';

  // Outer metrology ring.
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(c, c, 224, 0, Math.PI * 2);
  ctx.stroke();

  // Tick ring.
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const major = i % 6 === 0;
    const r0 = major ? 198 : 210;
    const r1 = 224;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
    ctx.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1);
    ctx.globalAlpha = major ? 0.62 : 0.34;
    ctx.lineWidth = major ? 2.6 : 1.4;
    ctx.stroke();
  }

  // Faint crosshair.
  ctx.globalAlpha = 0.32;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(c - 36, c);
  ctx.lineTo(c - 14, c);
  ctx.moveTo(c + 14, c);
  ctx.lineTo(c + 36, c);
  ctx.moveTo(c, c - 36);
  ctx.lineTo(c, c - 14);
  ctx.moveTo(c, c + 14);
  ctx.lineTo(c, c + 36);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c, c, 4, 0, Math.PI * 2);
  ctx.stroke();

  // Station badge toward the front (+z maps to canvas bottom).
  ctx.globalAlpha = 0.88;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(c, 356, 43, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = '700 56px ui-sans-serif, system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, c, 358);

  ctx.globalAlpha = 0.55;
  ctx.font = '600 15px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('D O C K', c, 152);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function createNameplateTexture(anisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#12161d');
  bg.addColorStop(0.5, '#0c0f14');
  bg.addColorStop(1, '#12161d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Brushed grain.
  const rand = seededRandom(77);
  for (let i = 0; i < 260; i++) {
    const y = rand() * h;
    ctx.strokeStyle = `rgba(255,255,255,${0.015 + rand() * 0.035})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, w - 2, h - 2);

  // Accent bar
  ctx.fillStyle = '#4da3ff';
  ctx.fillRect(28, 40, 4, 48);

  ctx.fillStyle = 'rgba(232, 238, 248, 0.94)';
  ctx.font = '600 30px ui-sans-serif, system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('ROBOVERSE', 46, 53);

  ctx.fillStyle = 'rgba(170, 182, 200, 0.72)';
  ctx.font = '500 13px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('SIX-AXIS ROBOT ARM STUDIO', 47, 81);

  ctx.fillStyle = 'rgba(120, 133, 152, 0.65)';
  ctx.font = '500 12px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'right';
  ctx.fillText('CELL 01', w - 26, 108);
  ctx.textAlign = 'left';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function createCalibrationMarkTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(214, 236, 255, 0.9)';
  ctx.fillStyle = 'rgba(214, 236, 255, 0.9)';

  // Outer compass ring
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(128, 128, 86, 0, Math.PI * 2);
  ctx.stroke();

  // Crosshair
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(128, 20);
  ctx.lineTo(128, 236);
  ctx.moveTo(20, 128);
  ctx.lineTo(236, 128);
  ctx.stroke();

  // Tick marks
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r0 = i % 3 === 0 ? 96 : 112;
    const r1 = 138;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0);
    ctx.lineTo(128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1);
    ctx.stroke();
  }

  ctx.font = '600 24px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CAL-04', 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSerialTexture(text: string): THREE.CanvasTexture {
  const w = 256;
  const h = 96;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(10, 16, 22, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, w - 8, h - 8);
  ctx.fillStyle = 'rgba(10, 16, 22, 0.72)';
  ctx.font = '600 40px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.22, 'rgba(255,255,255,0.7)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.18)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

/**
 * Remaps the teal painted shell of the source arm to a satin ceramic finish,
 * keeping the original normal/roughness maps and painted details intact.
 */
function applySatinPaint(material: THREE.MeshStandardMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float roboPaintLuma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        float roboPaintMask = smoothstep(0.16, 0.36, roboPaintLuma);
        vec3 roboSatin = vec3(0.38, 0.39, 0.38) * mix(0.6, 1.05, smoothstep(0.22, 0.9, roboPaintLuma));
        diffuseColor.rgb = mix(diffuseColor.rgb, roboSatin, roboPaintMask);
        float roboDarkMask = (1.0 - smoothstep(0.025, 0.085, roboPaintLuma)) * (1.0 - roboPaintMask);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.052, 0.056, 0.065), roboDarkMask);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.4, roboPaintMask);
        roughnessFactor = mix(roughnessFactor, 0.3, roboDarkMask);`
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, 0.12, roboPaintMask);
        metalnessFactor = mix(metalnessFactor, 0.62, roboDarkMask);`
      );
  };
  material.customProgramCacheKey = () => 'roboverse-satin-paint-v8';
}

interface JointNodeRefs {
  axis1: THREE.Object3D;
  axis2: THREE.Object3D;
  axis3: THREE.Object3D;
  axis4: THREE.Object3D;
  axis5: THREE.Object3D;
  axis6: THREE.Object3D;
  fingerL: THREE.Object3D;
  fingerR: THREE.Object3D;
  fingerLRestX: number;
  fingerRRestX: number;
}

export class RoboVerseScene {
  private container: HTMLElement;
  private callbacks: RoboVerseSceneCallbacks;
  private isSoftwareGl: boolean;
  private prefersReducedMotion = false;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private clock = new THREE.Clock();

  private frameId = 0;
  private disposed = false;
  private lastTelemetryTime = 0;

  // Robot state
  private mode: ControlMode = 'hand';
  private precisionMode = false;
  private showKinematicsOverlay = false;

  private currentJoints: JointAnglesDeg = { ...HOME_JOINTS };
  private targetJoints: JointAnglesDeg = { ...HOME_JOINTS };
  private targetPosition: Vec3 = forwardKinematics(HOME_JOINTS).tcp;
  private toolPitchDeg = 0;
  private toolRollDeg = 0;
  private currentGripperOpen = 1;
  private targetGripperOpen = 1;
  private lastIkReachable = true;

  // Model refs
  private glbJoints: JointNodeRefs | null = null;
  private glbPedestal: THREE.Group | null = null;
  private proceduralRoot: THREE.Group;
  private proceduralJoints: JointNodeRefs;
  private modelLoaded = false;
  private modelSource: 'glb' | 'procedural' = 'procedural';

  // Scene objects
  private objects: LabObject[] = createInitialObjects();
  private objectMeshes = new Map<string, THREE.Group>();
  private objectShadows = new Map<string, THREE.Mesh>();
  private reticleGroup: THREE.Group;
  private reticleTableGroup: THREE.Group;
  private reticleLine: THREE.Line;
  private reticleCore: THREE.Mesh;
  private reticleHalo: THREE.Sprite;
  private reticleRingMat: THREE.MeshBasicMaterial;
  private reticleOuterRingMat: THREE.MeshBasicMaterial;
  private reticleLineMat: THREE.LineBasicMaterial;
  private skeletonGroup: THREE.Group;
  private skeletonLine: THREE.Line;
  private skeletonJointDots: THREE.Mesh[] = [];
  private zoneRingMats = new Map<string, THREE.MeshBasicMaterial>();

  // Camera transition + attract orbit
  private cameraTransitioning = false;
  private attractMode = false;
  private controlsReenableTimer = 0;

  // Lens shift (px) that moves rendered content away from the open drawer
  private viewLiftCurrent = 0;
  private viewLiftTarget = 0;
  private viewRightCurrent = 0;
  private viewRightTarget = 0;
  private viewportWidth = 0;
  private viewportHeight = 0;

  // Pointer interaction (drag the target orb / tap the worktop)
  private activePointerId: number | null = null;
  private pointerMode: 'none' | 'puck' | 'tap' = 'none';
  private pointerStartX = 0;
  private pointerStartY = 0;
  private pointerMoved = false;
  private dragOffset = new THREE.Vector3();

  // Automated demo sequence
  private autoDemoActive = false;
  private autoDemoStage = 0;
  private autoDemoTimer = 0;
  private autoDemoObjIndex = 0;
  private autoDemoStepLabel: string | null = null;

  // Cleanup resources
  private disposables: Array<{ dispose: () => void }> = [];
  private ktx2Loader: KTX2Loader | null = null;

  constructor(container: HTMLElement, callbacks: RoboVerseSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();
    this.prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.setAttribute('data-testid', 'roboverse-canvas');

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    container.appendChild(this.renderer.domElement);

    // Scene & Studio Environment
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(STUDIO.background);
    this.scene.fog = new THREE.FogExp2(0x1a273a, 0.05);

    this.loadStudioEnvironment();

    // Camera
    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.08, 80);
    this.updateCameraProjection(width, height);
    this.camera.position.set(...CAMERA_PRESETS.overview.pos);

    // Register target manipulation before OrbitControls so a grab on the orb
    // can disable orbiting before OrbitControls sees the same pointerdown.
    this.setupPointerInteraction();

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...CAMERA_PRESETS.overview.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.minDistance = 0.9;
    this.controls.maxDistance = 6.8;
    this.controls.maxPolarAngle = Math.PI * 0.492;
    this.controls.addEventListener('start', () => {
      this.cameraTransitioning = false;
    });
    this.controls.update();

    this.setupLighting();
    this.buildStudioEnvironment();

    const { root, joints } = this.buildProceduralRobotArm();
    this.proceduralRoot = root;
    this.proceduralJoints = joints;
    this.scene.add(this.proceduralRoot);

    this.buildTargetZones();
    this.buildLabObjects();

    const reticle = this.buildTargetReticle();
    this.reticleGroup = reticle.group;
    this.reticleTableGroup = reticle.tableGroup;
    this.reticleCore = reticle.core;
    this.reticleHalo = reticle.halo;
    this.reticleLine = reticle.line;
    this.reticleRingMat = reticle.ringMat;
    this.reticleOuterRingMat = reticle.outerRingMat;
    this.reticleLineMat = reticle.lineMat;
    this.scene.add(this.reticleGroup);

    const skel = this.buildKinematicSkeleton();
    this.skeletonGroup = skel.group;
    this.skeletonLine = skel.line;
    this.skeletonJointDots = skel.dots;
    this.skeletonGroup.visible = false;
    this.scene.add(this.skeletonGroup);

    this.applyJointsToRig(this.currentJoints, this.currentGripperOpen);
    this.syncObjectMeshes();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.loadTevyRobotArm();

    window.addEventListener('resize', this.handleResize);
    this.clock.start();
    this.tick();
  }

  private loadStudioEnvironment() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    // Instant neutral fallback before the studio HDRI finishes loading.
    const fallback = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = fallback;
    this.scene.environmentIntensity = 0.4;
    this.disposables.push(fallback);

    const envUrl = '/env/photo_studio_01_1k.hdr';
    new RGBELoader().load(
      envUrl,
      (hdr) => {
        if (this.disposed) {
          hdr.dispose();
          pmrem.dispose();
          return;
        }
        hdr.mapping = THREE.EquirectangularReflectionMapping;
        const envTex = pmrem.fromEquirectangular(hdr).texture;
        this.scene.environment = envTex;
        this.scene.environmentIntensity = 0.92;
        this.scene.environmentRotation.set(0, Math.PI * 0.12, 0);
        this.disposables.push(envTex);
        hdr.dispose();
        pmrem.dispose();
      },
      undefined,
      () => {
        pmrem.dispose();
      }
    );
  }

  private setupLighting() {
    const hemi = new THREE.HemisphereLight(0x9fb0c8, 0x06070a, 0.14);
    this.scene.add(hemi);

    // Shadow-casting key from the front-right softbox position.
    const keyLight = new THREE.DirectionalLight(0xfff2e2, 1.5);
    keyLight.position.set(3.1, 5.4, 3.4);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.width = this.isSoftwareGl ? 1024 : 2048;
    keyLight.shadow.mapSize.height = this.isSoftwareGl ? 1024 : 2048;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 15;
    const d = 2.9;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0003;
    keyLight.shadow.normalBias = 0.018;
    this.scene.add(keyLight);

    // Cool front-left fill lifts the shadow side without flattening the form.
    const frontFill = new THREE.DirectionalLight(0xb7cbe6, 0.42);
    frontFill.position.set(-3.4, 2.3, 2.5);
    this.scene.add(frontFill);

    // Cool rim from behind outlines the arm and chrome against the backdrop.
    const rimLight = new THREE.DirectionalLight(0xa3c0ee, 1.35);
    rimLight.position.set(-2.5, 4.0, -3.4);
    this.scene.add(rimLight);

    // Large softboxes give the metal and satin paint their product-shot
    // specular streaks. Skipped on software GL where LTC shading is costly.
    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();

      const keySoftbox = new THREE.RectAreaLight(0xfff5ea, 3.6, 3.4, 2.2);
      keySoftbox.position.set(2.3, 3.9, 2.7);
      keySoftbox.lookAt(0.7, 1.1, 0.4);
      this.scene.add(keySoftbox);

      const rimStrip = new THREE.RectAreaLight(0xbdd3ff, 5.5, 0.75, 3.2);
      rimStrip.position.set(-2.9, 2.7, -1.7);
      rimStrip.lookAt(0.5, 1.2, 0.3);
      this.scene.add(rimStrip);

      const overheadSoftbox = new THREE.RectAreaLight(0xf2f6ff, 1.8, 3.2, 3.2);
      overheadSoftbox.position.set(0.7, 4.9, 0.4);
      overheadSoftbox.lookAt(0.7, 0.8, 0.4);
      this.scene.add(overheadSoftbox);
    }
  }

  private buildStudioEnvironment() {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const track = <T extends { dispose: () => void }>(item: T): T => {
      this.disposables.push(item);
      return item;
    };
    const stageX = 0.42;
    const stageZ = 0.12;

    // Cyclorama gradient dome with a soft cool band at the horizon.
    const backdropGeo = track(new THREE.SphereGeometry(70, 48, 32));
    const backdropTex = track(createBackdropTexture());
    const backdropMat = track(
      new THREE.MeshBasicMaterial({
        map: backdropTex,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      })
    );
    const backdrop = new THREE.Mesh(backdropGeo, backdropMat);
    backdrop.frustumCulled = false;
    this.scene.add(backdrop);

    // Sealed concrete studio floor with one soft cool sheen under the stage.
    const floorTex = createFloorTextures(maxAniso);
    const floorGeo = track(new THREE.CircleGeometry(34, 128));
    const floorMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: floorTex.map,
        roughnessMap: floorTex.roughnessMap,
        roughness: 0.72,
        metalness: 0.2,
        envMapIntensity: 0.66,
      })
    );
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(stageX, -0.047, stageZ);
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Wide soft shadow pool anchoring the stage to the floor.
    const floorShadowTex = track(createContactShadowTexture());
    const floorShadowGeo = track(new THREE.PlaneGeometry(4.3, 4.3));
    const floorShadowMat = track(
      new THREE.MeshBasicMaterial({
        map: floorShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.62,
      })
    );
    const floorShadow = new THREE.Mesh(floorShadowGeo, floorShadowMat);
    floorShadow.rotation.x = -Math.PI / 2;
    floorShadow.position.set(stageX, -0.044, stageZ);
    this.scene.add(floorShadow);

    // Raised circular exhibition platform with a machined top surface.
    const stageRadius = 1.44;
    const stageTex = createStageTextures(maxAniso);
    const stageSideMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x343b47,
        roughness: 0.34,
        metalness: 0.92,
        envMapIntensity: 1.05,
      })
    );
    const stageTopMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: stageTex.map,
        roughnessMap: stageTex.roughnessMap,
        roughness: 0.52,
        metalness: 0.62,
        envMapIntensity: 0.95,
      })
    );
    const stageGeo = track(
      new THREE.CylinderGeometry(
        stageRadius,
        stageRadius + 0.02,
        0.045,
        128,
        1,
        false
      )
    );
    const stage = new THREE.Mesh(stageGeo, [
      stageSideMat,
      stageTopMat,
      stageSideMat,
    ]);
    stage.position.set(stageX, -0.0225, stageZ);
    stage.receiveShadow = true;
    this.scene.add(stage);

    // Inlaid light lines around the platform lip.
    const lipMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x8fb8ff,
        transparent: true,
        opacity: 0.38,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    const lipGeo = track(new THREE.TorusGeometry(stageRadius - 0.014, 0.0032, 8, 200));
    const lip = new THREE.Mesh(lipGeo, lipMat);
    lip.rotation.x = Math.PI / 2;
    lip.position.set(stageX, 0.001, stageZ);
    this.scene.add(lip);

    const lipOuterMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x8fb8ff,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    const lipOuterGeo = track(new THREE.TorusGeometry(stageRadius - 0.04, 0.0012, 6, 200));
    const lipOuter = new THREE.Mesh(lipOuterGeo, lipOuterMat);
    lipOuter.rotation.x = Math.PI / 2;
    lipOuter.position.set(stageX, 0.001, stageZ);
    this.scene.add(lipOuter);

    // ── Open-frame industrial workbench ──────────────────────────────────
    const cx = WORKTOP.centerX;
    const cz = WORKTOP.centerZ;
    const topY = WORKTOP.topY;

    const worktopTex = createWorktopTextures(maxAniso);
    const worktopMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: worktopTex.map,
        roughnessMap: worktopTex.roughnessMap,
        roughness: 0.52,
        metalness: 0.62,
        clearcoat: 0.42,
        clearcoatRoughness: 0.24,
        envMapIntensity: 1.12,
      })
    );
    const topGeo = track(
      new RoundedBoxGeometry(WORKTOP.width, WORKTOP.thickness, WORKTOP.depth, 5, 0.011)
    );
    const topMesh = new THREE.Mesh(topGeo, worktopMat);
    topMesh.position.set(cx, topY - WORKTOP.thickness / 2, cz);
    topMesh.castShadow = true;
    topMesh.receiveShadow = true;
    this.scene.add(topMesh);

    const steel = track(
      new THREE.MeshStandardMaterial({
        color: 0x8b95a4,
        roughness: 0.24,
        metalness: 0.96,
        envMapIntensity: 1.3,
      })
    );
    const frameMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x242a35,
        roughness: 0.42,
        metalness: 0.72,
        envMapIntensity: 0.95,
      })
    );
    const rubberMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x0a0c10,
        roughness: 0.85,
        metalness: 0.06,
        envMapIntensity: 0.4,
      })
    );
    const darkInk = track(
      new THREE.MeshStandardMaterial({
        color: 0x12161d,
        roughness: 0.5,
        metalness: 0.45,
        envMapIntensity: 0.7,
      })
    );

    // Brushed steel reveal strip tucked under the top slab.
    const revealGeo = track(
      new RoundedBoxGeometry(WORKTOP.width + 0.006, 0.01, WORKTOP.depth + 0.006, 3, 0.004)
    );
    const reveal = new THREE.Mesh(revealGeo, steel);
    reveal.position.set(cx, topY - WORKTOP.thickness - 0.004, cz);
    reveal.castShadow = true;
    this.scene.add(reveal);

    const legX = 0.39;
    const legZ = 0.49;
    const legTop = topY - WORKTOP.thickness - 0.014;
    const legSize = 0.048;
    const legH = legTop - 0.024;
    const legGeo = track(new RoundedBoxGeometry(legSize, legH, legSize, 3, 0.006));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(legGeo, frameMat);
        leg.position.set(cx + sx * legX, 0.024 + legH / 2, cz + sz * legZ);
        leg.castShadow = true;
        leg.receiveShadow = true;
        this.scene.add(leg);

        const footGeo = track(new THREE.CylinderGeometry(0.03, 0.036, 0.024, 28));
        const foot = new THREE.Mesh(footGeo, rubberMat);
        foot.position.set(cx + sx * legX, 0.012, cz + sz * legZ);
        foot.castShadow = true;
        this.scene.add(foot);
      }
    }

    const railY = legTop - 0.026;
    const railT = 0.028;
    const railH = 0.044;
    const railLongGeo = track(new RoundedBoxGeometry(legX * 2, railH, railT, 3, 0.005));
    for (const sz of [-1, 1]) {
      const rail = new THREE.Mesh(railLongGeo, frameMat);
      rail.position.set(cx, railY, cz + sz * legZ);
      rail.castShadow = true;
      rail.receiveShadow = true;
      this.scene.add(rail);
    }
    const railShortGeo = track(new RoundedBoxGeometry(railT, railH, legZ * 2, 3, 0.005));
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(railShortGeo, frameMat);
      rail.position.set(cx + sx * legX, railY, cz);
      rail.castShadow = true;
      rail.receiveShadow = true;
      this.scene.add(rail);
    }

    // Lower storage shelf with a rubber-lined tray.
    const shelfGeo = track(new RoundedBoxGeometry(0.7, 0.018, 0.88, 3, 0.006));
    const shelf = new THREE.Mesh(shelfGeo, frameMat);
    shelf.position.set(cx, 0.214, cz);
    shelf.castShadow = true;
    shelf.receiveShadow = true;
    this.scene.add(shelf);
    const matGeo = track(new RoundedBoxGeometry(0.62, 0.006, 0.8, 3, 0.002));
    const mat = new THREE.Mesh(matGeo, rubberMat);
    mat.position.set(cx, 0.226, cz);
    mat.receiveShadow = true;
    this.scene.add(mat);

    // Flush socket-head bolts on the worktop corners.
    const cornerBoltGeo = track(new THREE.CylinderGeometry(0.0078, 0.0078, 0.003, 6));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const bolt = new THREE.Mesh(cornerBoltGeo, steel);
        bolt.position.set(cx + sx * 0.385, topY + 0.0012, cz + sz * 0.49);
        this.scene.add(bolt);
      }
    }

    // Front control pod with emergency stop and status LEDs.
    const podGeo = track(new RoundedBoxGeometry(0.165, 0.058, 0.034, 3, 0.008));
    const podMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x1d222c,
        roughness: 0.36,
        metalness: 0.78,
        envMapIntensity: 1.0,
      })
    );
    const pod = new THREE.Mesh(podGeo, podMat);
    pod.position.set(1.085, railY, cz + legZ + 0.031);
    pod.castShadow = true;
    this.scene.add(pod);

    const podFaceZ = cz + legZ + 0.0485;
    const bezelMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xe7b23c,
        roughness: 0.42,
        metalness: 0.35,
        envMapIntensity: 0.8,
      })
    );
    const bezelGeo = track(new THREE.CylinderGeometry(0.0175, 0.0175, 0.006, 28));
    const bezel = new THREE.Mesh(bezelGeo, bezelMat);
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(1.135, railY, podFaceZ + 0.002);
    this.scene.add(bezel);
    const buttonMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xd63c32,
        roughness: 0.3,
        metalness: 0.2,
        emissive: 0x3a0906,
        emissiveIntensity: 0.4,
        envMapIntensity: 0.9,
      })
    );
    const buttonGeo = track(new THREE.CylinderGeometry(0.0105, 0.012, 0.011, 24));
    const stopButton = new THREE.Mesh(buttonGeo, buttonMat);
    stopButton.rotation.x = Math.PI / 2;
    stopButton.position.set(1.135, railY, podFaceZ + 0.008);
    this.scene.add(stopButton);

    const ledGeo = track(new THREE.SphereGeometry(0.0038, 12, 12));
    const ledGreenMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x0b2a1c,
        emissive: 0x34d399,
        emissiveIntensity: 2.6,
        roughness: 0.3,
      })
    );
    const ledBlueMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x0a1a2c,
        emissive: 0x64a8ff,
        emissiveIntensity: 1.8,
        roughness: 0.3,
      })
    );
    const ledGreen = new THREE.Mesh(ledGeo, ledGreenMat);
    ledGreen.position.set(1.03, railY + 0.012, podFaceZ + 0.001);
    this.scene.add(ledGreen);
    const ledBlue = new THREE.Mesh(ledGeo, ledBlueMat);
    ledBlue.position.set(1.03, railY - 0.012, podFaceZ + 0.001);
    this.scene.add(ledBlue);

    // Compact machined nameplate on the front rail.
    const nameplateTex = createNameplateTexture(maxAniso);
    const nameplateGeo = track(new THREE.PlaneGeometry(0.175, 0.0438));
    const nameplateMat = track(
      new THREE.MeshStandardMaterial({
        map: nameplateTex,
        roughness: 0.34,
        metalness: 0.6,
        envMapIntensity: 0.95,
      })
    );
    const nameplate = new THREE.Mesh(nameplateGeo, nameplateMat);
    nameplate.position.set(cx - 0.19, railY, cz + legZ + 0.0146);
    this.scene.add(nameplate);

    // Power cable snaking from the pedestal base to the bench shelf.
    const cableMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x0b0d11,
        roughness: 0.72,
        metalness: 0.15,
        envMapIntensity: 0.5,
      })
    );
    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.31, 0.018, -0.8),
      new THREE.Vector3(0.4, 0.011, -0.46),
      new THREE.Vector3(0.45, 0.011, -0.12),
      new THREE.Vector3(0.48, 0.012, 0.14),
      new THREE.Vector3(0.52, 0.09, 0.2),
    ]);
    const cableGeo = track(new THREE.TubeGeometry(cableCurve, 64, 0.012, 8, false));
    const cable = new THREE.Mesh(cableGeo, cableMat);
    cable.castShadow = true;
    this.scene.add(cable);

    // Soft grounding pool beneath the open frame.
    const poolTex = track(createContactShadowTexture());
    const poolGeo = track(new THREE.PlaneGeometry(1.5, 1.72));
    const poolMat = track(
      new THREE.MeshBasicMaterial({
        map: poolTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.5,
      })
    );
    const pool = new THREE.Mesh(poolGeo, poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(cx, 0.0012, cz);
    this.scene.add(pool);

    // Floor-level accents tucked onto the shelf.
    const crateGeo = track(new RoundedBoxGeometry(0.2, 0.09, 0.14, 3, 0.01));
    const crateMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x2b3340,
        roughness: 0.58,
        metalness: 0.35,
        envMapIntensity: 0.7,
      })
    );
    const crate = new THREE.Mesh(crateGeo, crateMat);
    crate.position.set(cx - 0.16, 0.229 + 0.045, cz - 0.2);
    crate.rotation.y = 0.12;
    crate.castShadow = true;
    crate.receiveShadow = true;
    this.scene.add(crate);
    const crateStripeGeo = track(new THREE.BoxGeometry(0.202, 0.014, 0.142));
    const crateStripe = new THREE.Mesh(crateStripeGeo, darkInk);
    crateStripe.position.copy(crate.position);
    crateStripe.rotation.y = crate.rotation.y;
    this.scene.add(crateStripe);

    this.disposables.push(
      floorTex.map,
      floorTex.roughnessMap,
      stageTex.map,
      stageTex.roughnessMap,
      worktopTex.map,
      worktopTex.roughnessMap,
      nameplateTex
    );
  }

  private buildRobotPedestal(): THREE.Group {
    const group = new THREE.Group();
    group.position.set(0, 0, -0.55);
    const track = <T extends { dispose: () => void }>(item: T): T => {
      this.disposables.push(item);
      return item;
    };

    const graphite = track(
      new THREE.MeshStandardMaterial({
        color: 0x1c212b,
        roughness: 0.36,
        metalness: 0.72,
        envMapIntensity: 1.05,
      })
    );
    const columnMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x353d4b,
        roughness: 0.3,
        metalness: 0.82,
        envMapIntensity: 1.12,
      })
    );
    const graphiteDark = track(
      new THREE.MeshStandardMaterial({
        color: 0x090b10,
        roughness: 0.5,
        metalness: 0.42,
        envMapIntensity: 0.7,
      })
    );
    const satin = track(
      new THREE.MeshStandardMaterial({
        color: 0xaeb8c6,
        roughness: 0.23,
        metalness: 0.96,
        envMapIntensity: 1.4,
      })
    );
    const boltMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xd9e0ec,
        roughness: 0.18,
        metalness: 1,
        envMapIntensity: 1.55,
      })
    );
    const ringMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x86b6ff,
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );

    const footGeo = track(new THREE.CylinderGeometry(0.405, 0.435, 0.03, 96));
    const foot = new THREE.Mesh(footGeo, graphite);
    foot.position.y = 0.015;
    foot.castShadow = true;
    foot.receiveShadow = true;
    group.add(foot);

    // Machined aluminium foot cap.
    const footCapGeo = track(new THREE.CylinderGeometry(0.335, 0.365, 0.014, 96));
    const footCap = new THREE.Mesh(footCapGeo, satin);
    footCap.position.y = 0.037;
    footCap.castShadow = true;
    group.add(footCap);

    const columnBottomY = 0.044;
    const columnTopY = 0.685;
    const columnH = columnTopY - columnBottomY;
    const columnGeo = track(new THREE.CylinderGeometry(0.235, 0.3, columnH, 96));
    const column = new THREE.Mesh(columnGeo, columnMat);
    column.position.y = columnBottomY + columnH / 2;
    column.castShadow = true;
    column.receiveShadow = true;
    group.add(column);

    // Two recessed machined grooves catch the key light on the column.
    for (const y of [0.26, 0.52]) {
      const r = 0.3 - ((y - columnBottomY) / columnH) * (0.3 - 0.235) + 0.0014;
      const grooveGeo = track(new THREE.CylinderGeometry(r, r, 0.007, 96, 1, true));
      const groove = new THREE.Mesh(grooveGeo, graphiteDark);
      groove.position.y = y;
      group.add(groove);
    }

    // Brushed mounting collar wrapping the arm housing flange.
    const collarGeo = track(new THREE.CylinderGeometry(0.315, 0.3, 0.085, 96));
    const collar = new THREE.Mesh(collarGeo, satin);
    collar.position.y = 0.705;
    collar.castShadow = true;
    collar.receiveShadow = true;
    group.add(collar);

    const flangeGeo = track(new THREE.CylinderGeometry(0.36, 0.335, 0.022, 96));
    const flange = new THREE.Mesh(flangeGeo, satin);
    flange.position.y = 0.67;
    flange.castShadow = true;
    flange.receiveShadow = true;
    group.add(flange);

    const gasketGeo = track(new THREE.CylinderGeometry(0.325, 0.325, 0.01, 96));
    const gasket = new THREE.Mesh(gasketGeo, graphiteDark);
    gasket.position.y = 0.75;
    group.add(gasket);

    const boltGeo = track(new THREE.CylinderGeometry(0.0105, 0.0105, 0.009, 12));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const bolt = new THREE.Mesh(boltGeo, boltMat);
      bolt.position.set(Math.cos(a) * 0.338, 0.685, Math.sin(a) * 0.338);
      bolt.castShadow = true;
      group.add(bolt);
    }

    const ringGeo = track(new THREE.TorusGeometry(0.397, 0.0032, 10, 160));
    const lightRing = new THREE.Mesh(ringGeo, ringMat);
    lightRing.rotation.x = Math.PI / 2;
    lightRing.position.y = 0.032;
    group.add(lightRing);

    const ringOuterGeo = track(new THREE.TorusGeometry(0.408, 0.0014, 8, 160));
    const ringOuter = new THREE.Mesh(ringOuterGeo, ringMat);
    ringOuter.rotation.x = Math.PI / 2;
    ringOuter.position.y = 0.031;
    group.add(ringOuter);

    // Soft grounding shadow on the stage deck.
    const shadowTex = track(createContactShadowTexture());
    const shadowGeo = track(new THREE.PlaneGeometry(1.24, 1.24));
    const shadowMat = track(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.68,
      })
    );
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.0016;
    group.add(shadow);

    return group;
  }

  private buildProceduralRobotArm(): {
    root: THREE.Group;
    joints: JointNodeRefs;
  } {
    const root = new THREE.Group();

    const bodyPaint = new THREE.MeshStandardMaterial({
      color: 0xd4d1c9,
      roughness: 0.5,
      metalness: 0.06,
      envMapIntensity: 0.8,
    });
    const darkAlloy = new THREE.MeshStandardMaterial({
      color: 0x1a1e26,
      roughness: 0.44,
      metalness: 0.65,
      envMapIntensity: 0.9,
    });
    const brushedSteel = new THREE.MeshStandardMaterial({
      color: 0xaeb6c4,
      roughness: 0.26,
      metalness: 0.9,
    });
    this.disposables.push(bodyPaint, darkAlloy, brushedSteel);

    // Pedestal base sitting at (0, 0..0.55, -0.55)
    const pedestalGeo = new THREE.CylinderGeometry(0.24, 0.3, 0.55, 28);
    const pedestal = new THREE.Mesh(pedestalGeo, darkAlloy);
    pedestal.position.set(0, 0.275, -0.55);
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    root.add(pedestal);

    const axis1 = new THREE.Group();
    axis1.position.set(
      ROBOT_GEOMETRY.basePos.x,
      ROBOT_GEOMETRY.basePos.y,
      ROBOT_GEOMETRY.basePos.z
    );
    root.add(axis1);

    const turretGeo = new THREE.CylinderGeometry(0.2, 0.22, 0.38, 24);
    const turret = new THREE.Mesh(turretGeo, bodyPaint);
    turret.position.set(0, 0.19, 0);
    turret.castShadow = true;
    axis1.add(turret);

    const axis2 = new THREE.Group();
    axis2.position.set(
      ROBOT_GEOMETRY.shoulderOffsetInAxis1.x,
      ROBOT_GEOMETRY.shoulderOffsetInAxis1.y,
      ROBOT_GEOMETRY.shoulderOffsetInAxis1.z
    );
    axis1.add(axis2);

    const shoulderHubGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.32, 24);
    const shoulderHub = new THREE.Mesh(shoulderHubGeo, darkAlloy);
    shoulderHub.rotation.z = Math.PI / 2;
    shoulderHub.castShadow = true;
    axis2.add(shoulderHub);

    const upperLen = Math.hypot(
      ROBOT_GEOMETRY.elbowOffsetInAxis2.y,
      ROBOT_GEOMETRY.elbowOffsetInAxis2.z
    );
    const upperGeo = new THREE.BoxGeometry(0.16, upperLen, 0.18);
    const upperArm = new THREE.Mesh(upperGeo, bodyPaint);
    upperArm.position.set(
      0,
      ROBOT_GEOMETRY.elbowOffsetInAxis2.y / 2,
      ROBOT_GEOMETRY.elbowOffsetInAxis2.z / 2
    );
    upperArm.rotation.x = Math.atan2(
      ROBOT_GEOMETRY.elbowOffsetInAxis2.z,
      ROBOT_GEOMETRY.elbowOffsetInAxis2.y
    );
    upperArm.castShadow = true;
    axis2.add(upperArm);

    const axis3 = new THREE.Group();
    axis3.position.set(
      ROBOT_GEOMETRY.elbowOffsetInAxis2.x,
      ROBOT_GEOMETRY.elbowOffsetInAxis2.y,
      ROBOT_GEOMETRY.elbowOffsetInAxis2.z
    );
    axis2.add(axis3);

    const elbowHubGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.28, 24);
    const elbowHub = new THREE.Mesh(elbowHubGeo, darkAlloy);
    elbowHub.rotation.z = Math.PI / 2;
    elbowHub.castShadow = true;
    axis3.add(elbowHub);

    const axis4 = new THREE.Group();
    axis4.position.set(
      ROBOT_GEOMETRY.axis4OffsetInAxis3.x,
      ROBOT_GEOMETRY.axis4OffsetInAxis3.y,
      ROBOT_GEOMETRY.axis4OffsetInAxis3.z
    );
    axis3.add(axis4);

    const forearmLen = 1.15;
    const forearmGeo = new THREE.CylinderGeometry(0.08, 0.1, forearmLen, 20);
    const forearm = new THREE.Mesh(forearmGeo, bodyPaint);
    forearm.rotation.x = Math.PI / 2;
    forearm.position.set(0, -0.09, forearmLen / 2);
    forearm.castShadow = true;
    axis4.add(forearm);

    const axis5 = new THREE.Group();
    axis5.position.set(
      ROBOT_GEOMETRY.axis5OffsetInAxis4.x,
      ROBOT_GEOMETRY.axis5OffsetInAxis4.y,
      ROBOT_GEOMETRY.axis5OffsetInAxis4.z
    );
    axis4.add(axis5);

    const wristGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.18, 20);
    const wristMesh = new THREE.Mesh(wristGeo, darkAlloy);
    wristMesh.rotation.z = Math.PI / 2;
    wristMesh.castShadow = true;
    axis5.add(wristMesh);

    const axis6 = new THREE.Group();
    axis6.position.set(
      ROBOT_GEOMETRY.axis6OffsetInAxis5.x,
      ROBOT_GEOMETRY.axis6OffsetInAxis5.y,
      ROBOT_GEOMETRY.axis6OffsetInAxis5.z
    );
    axis5.add(axis6);

    const flangeGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.06, 20);
    const flange = new THREE.Mesh(flangeGeo, brushedSteel);
    flange.position.set(0, -0.04, 0);
    axis6.add(flange);

    const palmGeo = new THREE.BoxGeometry(0.16, 0.04, 0.07);
    const palm = new THREE.Mesh(palmGeo, darkAlloy);
    palm.position.set(0, -0.09, 0);
    axis6.add(palm);

    const fingerGeo = new THREE.BoxGeometry(0.022, 0.14, 0.045);
    const fingerL = new THREE.Group();
    fingerL.position.set(0.05, -0.145, 0);
    const fingerLMesh = new THREE.Mesh(fingerGeo, brushedSteel);
    fingerLMesh.position.set(0, -0.055, 0);
    fingerL.add(fingerLMesh);
    axis6.add(fingerL);

    const fingerR = new THREE.Group();
    fingerR.position.set(-0.05, -0.145, 0);
    const fingerRMesh = new THREE.Mesh(fingerGeo, brushedSteel);
    fingerRMesh.position.set(0, -0.055, 0);
    fingerR.add(fingerRMesh);
    axis6.add(fingerR);

    this.disposables.push(
      pedestalGeo,
      turretGeo,
      shoulderHubGeo,
      upperGeo,
      elbowHubGeo,
      forearmGeo,
      wristGeo,
      flangeGeo,
      palmGeo,
      fingerGeo
    );

    return {
      root,
      joints: {
        axis1,
        axis2,
        axis3,
        axis4,
        axis5,
        axis6,
        fingerL,
        fingerR,
        fingerLRestX: 0.05,
        fingerRRestX: -0.05,
      },
    };
  }

  private async loadTevyRobotArm() {
    try {
      const ktx2 = new KTX2Loader()
        .setTranscoderPath('/basis/')
        .detectSupport(this.renderer);
      this.ktx2Loader = ktx2;

      const loader = new GLTFLoader()
        .setKTX2Loader(ktx2)
        .setMeshoptDecoder(MeshoptDecoder);

      const gltf = await loader.loadAsync('/models/robot-arm.glb');
      if (this.disposed) return;

      const model = gltf.scene;
      const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

      // The source GLB is a full robot cell. Strip the cage, slotted table and
      // beacon fittings so only the six-axis arm remains on our studio stage.
      for (const name of ['body', 'cell_gate', 'fittings']) {
        const node = model.getObjectByName(name);
        if (!node) continue;
        node.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (mesh.isMesh) mesh.geometry?.dispose();
        });
        node.removeFromParent();
      }

      model.traverse((child) => {
        const m = child as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = !this.isSoftwareGl;
        m.receiveShadow = true;
        const materials = Array.isArray(m.material) ? m.material : [m.material];
        const upgraded = materials.map((material) => {
          const std = material as THREE.MeshStandardMaterial;
          let next: THREE.MeshStandardMaterial = std;
          if (std.name === 'robot-arm_body0') {
            // MeshPhysicalMaterial.copy() reads physical-only fields that a
            // MeshStandardMaterial does not own, so construct it explicitly.
            const phys = new THREE.MeshPhysicalMaterial({
              name: std.name,
              color: std.color.clone(),
              map: std.map,
              lightMap: std.lightMap,
              lightMapIntensity: std.lightMapIntensity,
              aoMap: std.aoMap,
              aoMapIntensity: std.aoMapIntensity,
              emissive: std.emissive.clone(),
              emissiveMap: std.emissiveMap,
              emissiveIntensity: std.emissiveIntensity,
              bumpMap: std.bumpMap,
              bumpScale: std.bumpScale,
              normalMap: std.normalMap,
              normalMapType: std.normalMapType,
              normalScale: std.normalScale.clone(),
              displacementMap: std.displacementMap,
              displacementScale: std.displacementScale,
              displacementBias: std.displacementBias,
              roughnessMap: std.roughnessMap,
              roughness: std.roughness,
              metalnessMap: std.metalnessMap,
              metalness: std.metalness,
              alphaMap: std.alphaMap,
              alphaTest: std.alphaTest,
              envMapIntensity: std.envMapIntensity,
              transparent: std.transparent,
              opacity: std.opacity,
              side: std.side,
              vertexColors: std.vertexColors,
              depthTest: std.depthTest,
              depthWrite: std.depthWrite,
              flatShading: std.flatShading,
              wireframe: std.wireframe,
            });
            applySatinPaint(phys);
            phys.metalness = 0.12;
            phys.roughness = 0.72;
            phys.clearcoat = 0.5;
            phys.clearcoatRoughness = 0.14;
            phys.envMapIntensity = 0.78;
            if (phys.map) {
              phys.map.anisotropy = maxAniso;
              phys.map.needsUpdate = true;
            }
            if (phys.normalMap) {
              phys.normalMap.anisotropy = maxAniso;
              phys.normalMap.needsUpdate = true;
            }
            if (phys.roughnessMap) {
              phys.roughnessMap.anisotropy = maxAniso;
              phys.roughnessMap.needsUpdate = true;
            }
            next = phys;
          } else if (std.name === 'chrome') {
            std.color.set(0xd6dce6);
            std.metalness = 1;
            std.roughness = 0.14;
            std.envMapIntensity = 1.7;
          } else if (std.name === 'screen.001') {
            std.roughness = 0.08;
            std.metalness = 0.4;
            std.envMapIntensity = 1.4;
          } else {
            std.envMapIntensity = 0.95;
          }
          next.needsUpdate = true;
          return next;
        });
        m.material = Array.isArray(m.material) ? upgraded : upgraded[0];
      });

      const axis1 = model.getObjectByName('axis_1');
      const axis2 = model.getObjectByName('axis_2');
      const axis3 = model.getObjectByName('axis_3');
      const axis4 = model.getObjectByName('axis_4');
      const axis5 = model.getObjectByName('axis_5');
      const axis6 = model.getObjectByName('axis_6');
      const fingerL = model.getObjectByName('gripper_finger_L');
      const fingerR = model.getObjectByName('gripper_finger_R');

      if (axis1 && axis2 && axis3 && axis4 && axis5 && axis6 && fingerL && fingerR) {
        this.glbJoints = {
          axis1,
          axis2,
          axis3,
          axis4,
          axis5,
          axis6,
          fingerL,
          fingerR,
          fingerLRestX: fingerL.position.x,
          fingerRRestX: fingerR.position.x,
        };
        this.glbPedestal = this.buildRobotPedestal();
        this.scene.add(this.glbPedestal);
        this.scene.add(model);
        this.proceduralRoot.visible = false;
        this.modelLoaded = true;
        this.modelSource = 'glb';
        this.applyJointsToRig(this.currentJoints, this.currentGripperOpen);
        this.callbacks.onModelStatus?.({ loaded: true, source: 'glb' });
      } else {
        this.modelLoaded = true;
        this.modelSource = 'procedural';
        this.callbacks.onModelStatus?.({
          loaded: true,
          source: 'procedural',
          error: 'GLB missing expected axis nodes; using procedural 6-axis arm.',
        });
      }
    } catch (err) {
      if (this.disposed) return;
      this.modelLoaded = true;
      this.modelSource = 'procedural';
      this.callbacks.onModelStatus?.({
        loaded: true,
        source: 'procedural',
        error: err instanceof Error ? err.message : 'Failed to load GLB model',
      });
    }
  }

  private buildTargetZones() {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const track = <T extends { dispose: () => void }>(item: T): T => {
      this.disposables.push(item);
      return item;
    };

    for (const zone of TARGET_ZONES) {
      const group = new THREE.Group();
      group.position.set(zone.position.x, zone.position.y, zone.position.z);
      const r = zone.radius;
      const zoneColor = new THREE.Color(zone.color);

      // Anodised docking disc seated into the worktop.
      const padGeo = track(new THREE.CylinderGeometry(r + 0.004, r + 0.008, 0.003, 64));
      const padMat = track(
        new THREE.MeshStandardMaterial({
          color: 0x1c222d,
          roughness: 0.36,
          metalness: 0.74,
          envMapIntensity: 1.0,
        })
      );
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.y = 0.0015;
      pad.receiveShadow = true;
      group.add(pad);

      // Darker inlaid face inside the machined rim.
      const inlayGeo = track(new THREE.CircleGeometry(r - 0.001, 64));
      const inlayMat = track(
        new THREE.MeshStandardMaterial({
          color: 0x11161e,
          roughness: 0.3,
          metalness: 0.56,
          envMapIntensity: 0.85,
        })
      );
      const inlay = new THREE.Mesh(inlayGeo, inlayMat);
      inlay.rotation.x = -Math.PI / 2;
      inlay.position.y = 0.0034;
      inlay.receiveShadow = true;
      group.add(inlay);

      // Brushed chamfer ring around the dock.
      const bevelGeo = track(new THREE.TorusGeometry(r + 0.003, 0.0017, 10, 96));
      const bevelMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xaeb8c8,
          roughness: 0.22,
          metalness: 0.98,
          envMapIntensity: 1.35,
        })
      );
      const bevel = new THREE.Mesh(bevelGeo, bevelMat);
      bevel.rotation.x = Math.PI / 2;
      bevel.position.y = 0.0034;
      group.add(bevel);

      // Soft coloured wash.
      const washGeo = track(new THREE.CircleGeometry(r - 0.014, 64));
      const washMat = track(
        new THREE.MeshBasicMaterial({
          color: zoneColor,
          transparent: true,
          opacity: 0.045,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
          toneMapped: false,
        })
      );
      const wash = new THREE.Mesh(washGeo, washMat);
      wash.rotation.x = -Math.PI / 2;
      wash.position.y = 0.0038;
      group.add(wash);

      // Inlaid LED ring.
      const ringGeo = track(new THREE.RingGeometry(r - 0.016, r - 0.009, 96));
      const ringColor = zoneColor.clone().lerp(new THREE.Color(0xffffff), 0.2);
      const ringMat = track(
        new THREE.MeshBasicMaterial({
          color: ringColor,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          depthWrite: false,
          toneMapped: false,
        })
      );
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.004;
      group.add(ring);

      // Printed station graphics: tick ring, crosshair and station letter.
      const letter = zone.label.trim().split(/\s+/).pop() ?? 'A';
      const graphicsTex = track(createStationPadTexture(letter, zone.color, maxAniso));
      const graphicsGeo = track(new THREE.CircleGeometry(r - 0.009, 64));
      const graphicsMat = track(
        new THREE.MeshBasicMaterial({
          map: graphicsTex,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
          toneMapped: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      );
      const graphics = new THREE.Mesh(graphicsGeo, graphicsMat);
      graphics.rotation.x = -Math.PI / 2;
      graphics.position.y = 0.0043;
      group.add(graphics);

      this.zoneRingMats.set(zone.id, ringMat);
      this.scene.add(group);
    }
  }

  private buildLabObjects() {
    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(0.17, 0.17);
    this.disposables.push(shadowTex, shadowGeo);

    const track = <T extends { dispose: () => void }>(item: T): T => {
      this.disposables.push(item);
      return item;
    };

    const darkSteel = track(
      new THREE.MeshStandardMaterial({
        color: 0x1b1f26,
        roughness: 0.36,
        metalness: 0.9,
        envMapIntensity: 1.1,
        side: THREE.DoubleSide,
      })
    );
    const rawAlu = track(
      new THREE.MeshStandardMaterial({
        color: 0xaeb6c1,
        roughness: 0.28,
        metalness: 1,
        envMapIntensity: 1.4,
      })
    );
    const chrome = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xd6dce5,
        roughness: 0.05,
        metalness: 1,
        envMapIntensity: 1.7,
      })
    );
    const blackGlass = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x040609,
        roughness: 0.04,
        metalness: 0.15,
        clearcoat: 1,
        clearcoatRoughness: 0.02,
        envMapIntensity: 1.5,
      })
    );
    const ledCyan = track(
      new THREE.MeshStandardMaterial({
        color: 0x081c24,
        emissive: 0x37d6ff,
        emissiveIntensity: 2.4,
        roughness: 0.3,
        metalness: 0.1,
      })
    );

    const markTex = track(createCalibrationMarkTexture());
    const markMat = track(
      new THREE.MeshBasicMaterial({
        map: markTex,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    const serialTex = track(createSerialTexture('AL-6061'));
    const serialMat = track(
      new THREE.MeshStandardMaterial({
        map: serialTex,
        transparent: true,
        roughness: 0.5,
        metalness: 0.2,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );

    for (const obj of this.objects) {
      const group = new THREE.Group();
      const cast = !this.isSoftwareGl;

      if (obj.shape === 'cube') {
        // Alloy calibration cube: cyan-anodised block with chamfered edges,
        // dark engraved top plate and serial marking.
        const bodyMat = track(
          new THREE.MeshPhysicalMaterial({
            color: 0x0a6185,
            metalness: 0.9,
            roughness: 0.28,
            clearcoat: 0.4,
            clearcoatRoughness: 0.25,
            envMapIntensity: 1.25,
          })
        );
        const bodyGeo = track(
          new RoundedBoxGeometry(0.086, 0.086, 0.086, 6, 0.005)
        );
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        body.castShadow = cast;
        body.receiveShadow = cast;
        group.add(body);

        const plateGeo = track(
          new RoundedBoxGeometry(0.071, 0.003, 0.071, 4, 0.0012)
        );
        const plate = new THREE.Mesh(plateGeo, darkSteel);
        plate.position.y = 0.0442;
        plate.castShadow = cast;
        group.add(plate);

        const markGeo = track(new THREE.PlaneGeometry(0.062, 0.062));
        const mark = new THREE.Mesh(markGeo, markMat);
        mark.rotation.x = -Math.PI / 2;
        mark.position.y = 0.0459;
        group.add(mark);

        const screwGeo = track(
          new THREE.CylinderGeometry(0.003, 0.003, 0.0018, 12)
        );
        for (const sx of [-0.0285, 0.0285]) {
          for (const sz of [-0.0285, 0.0285]) {
            const screw = new THREE.Mesh(screwGeo, rawAlu);
            screw.position.set(sx, 0.0462, sz);
            group.add(screw);
          }
        }

        const serialGeo = track(new THREE.PlaneGeometry(0.034, 0.012));
        const serial = new THREE.Mesh(serialGeo, serialMat);
        serial.position.set(0, 0.004, 0.0438);
        group.add(serial);

        const baseGeo = track(
          new RoundedBoxGeometry(0.076, 0.003, 0.076, 3, 0.001)
        );
        const base = new THREE.Mesh(baseGeo, darkSteel);
        base.position.y = -0.044;
        group.add(base);
      } else if (obj.shape === 'cylinder') {
        // Brass rotor core: lathed cooling flanges, bore, polished shaft and
        // lightening holes.
        const brassMat = track(
          new THREE.MeshPhysicalMaterial({
            color: 0xc28a3a,
            metalness: 1,
            roughness: 0.24,
            clearcoat: 0.15,
            clearcoatRoughness: 0.3,
            envMapIntensity: 1.45,
          })
        );
        const brassBright = track(
          new THREE.MeshPhysicalMaterial({
            color: 0xdca94f,
            metalness: 1,
            roughness: 0.16,
            envMapIntensity: 1.55,
          })
        );
        const profile: Array<[number, number]> = [
          [0.011, -0.051],
          [0.03, -0.051],
          [0.039, -0.051],
          [0.044, -0.046],
          [0.044, -0.038],
          [0.0385, -0.035],
          [0.0385, -0.029],
          [0.044, -0.026],
          [0.044, -0.017],
          [0.0385, -0.014],
          [0.0385, -0.008],
          [0.044, -0.005],
          [0.044, 0.005],
          [0.0385, 0.008],
          [0.0385, 0.014],
          [0.044, 0.017],
          [0.044, 0.026],
          [0.0385, 0.029],
          [0.0385, 0.035],
          [0.044, 0.038],
          [0.044, 0.046],
          [0.039, 0.05],
          [0.03, 0.051],
          [0.011, 0.051],
        ];
        const rotorGeo = track(
          new THREE.LatheGeometry(
            profile.map(([x, y]) => new THREE.Vector2(x, y)),
            72
          )
        );
        const rotor = new THREE.Mesh(rotorGeo, brassMat);
        rotor.castShadow = cast;
        rotor.receiveShadow = cast;
        group.add(rotor);

        const boreGeo = track(
          new THREE.CylinderGeometry(0.011, 0.011, 0.101, 32, 1, true)
        );
        const bore = new THREE.Mesh(boreGeo, darkSteel);
        group.add(bore);

        const innerDiscGeo = track(new THREE.CircleGeometry(0.011, 32));
        const innerDisc = new THREE.Mesh(innerDiscGeo, darkSteel);
        innerDisc.rotation.x = -Math.PI / 2;
        innerDisc.position.y = -0.0505;
        group.add(innerDisc);

        const shaftGeo = track(
          new THREE.CylinderGeometry(0.0062, 0.0062, 0.104, 24)
        );
        const shaft = new THREE.Mesh(shaftGeo, chrome);
        shaft.position.y = 0.002;
        shaft.castShadow = cast;
        group.add(shaft);

        const nutGeo = track(
          new THREE.CylinderGeometry(0.0095, 0.0095, 0.006, 6)
        );
        const nut = new THREE.Mesh(nutGeo, brassBright);
        nut.position.y = 0.055;
        group.add(nut);

        const holeGeo = track(
          new THREE.CylinderGeometry(0.0045, 0.0045, 0.002, 16)
        );
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const hole = new THREE.Mesh(holeGeo, darkSteel);
          hole.position.set(
            Math.cos(a) * 0.027,
            0.0506,
            Math.sin(a) * 0.027
          );
          group.add(hole);
        }
      } else if (obj.shape === 'hex') {
        // Titanium hex coupling: bevelled prism, emerald anodised belt, bore
        // ring and six socket bolts.
        const titanium = track(
          new THREE.MeshPhysicalMaterial({
            color: 0x8e96a1,
            metalness: 1,
            roughness: 0.3,
            clearcoat: 0.25,
            clearcoatRoughness: 0.2,
            envMapIntensity: 1.4,
          })
        );
        const emerald = track(
          new THREE.MeshPhysicalMaterial({
            color: 0x0f8f6c,
            metalness: 0.85,
            roughness: 0.28,
            clearcoat: 0.5,
            clearcoatRoughness: 0.22,
            envMapIntensity: 1.25,
            flatShading: true,
          })
        );
        const shape = new THREE.Shape();
        const hexR = 0.0435;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const px = Math.cos(a) * hexR;
          const py = Math.sin(a) * hexR;
          if (i === 0) shape.moveTo(px, py);
          else shape.lineTo(px, py);
        }
        shape.closePath();
        const hexGeo = track(
          new THREE.ExtrudeGeometry(shape, {
            depth: 0.077,
            bevelEnabled: true,
            bevelSegments: 2,
            steps: 1,
            bevelSize: 0.0024,
            bevelThickness: 0.0024,
            curveSegments: 1,
          })
        );
        hexGeo.translate(0, 0, -0.0385);
        hexGeo.rotateX(-Math.PI / 2);
        const hex = new THREE.Mesh(hexGeo, titanium);
        hex.castShadow = cast;
        hex.receiveShadow = cast;
        group.add(hex);

        const bandGeo = track(
          new THREE.CylinderGeometry(0.0461, 0.0461, 0.012, 6)
        );
        const band = new THREE.Mesh(bandGeo, emerald);
        band.rotation.y = Math.PI / 2;
        band.castShadow = cast;
        group.add(band);

        const boreGeo = track(
          new THREE.CylinderGeometry(0.0155, 0.0155, 0.09, 32, 1, true)
        );
        const bore = new THREE.Mesh(boreGeo, darkSteel);
        group.add(bore);

        const boreRingGeo = track(
          new THREE.RingGeometry(0.0155, 0.0185, 32)
        );
        const boreRing = new THREE.Mesh(boreRingGeo, rawAlu);
        boreRing.rotation.x = -Math.PI / 2;
        boreRing.position.y = 0.0409;
        group.add(boreRing);

        const boltGeo = track(
          new THREE.CylinderGeometry(0.0046, 0.0046, 0.0032, 6)
        );
        for (let i = 0; i < 6; i++) {
          const a = Math.PI / 6 + (i / 6) * Math.PI * 2;
          const bolt = new THREE.Mesh(boltGeo, darkSteel);
          bolt.position.set(
            Math.cos(a) * 0.029,
            0.0411,
            -Math.sin(a) * 0.029
          );
          bolt.rotation.y = a;
          group.add(bolt);
        }
      } else {
        // Optical sensor sphere: mirror-polished ball, equatorial band and a
        // coated glass lens with a live indicator ring.
        const chromeBall = track(
          new THREE.MeshPhysicalMaterial({
            color: 0xd3dae3,
            metalness: 1,
            roughness: 0.07,
            clearcoat: 0.3,
            clearcoatRoughness: 0.05,
            envMapIntensity: 1.75,
          })
        );
        const sphereGeo = track(new THREE.SphereGeometry(0.0415, 64, 48));
        const sphere = new THREE.Mesh(sphereGeo, chromeBall);
        sphere.castShadow = cast;
        sphere.receiveShadow = cast;
        group.add(sphere);

        const bandGeo = track(
          new THREE.TorusGeometry(0.0406, 0.0042, 20, 96)
        );
        const band = new THREE.Mesh(bandGeo, darkSteel);
        band.rotation.x = Math.PI / 2;
        band.castShadow = cast;
        group.add(band);

        const housingGeo = track(
          new THREE.CylinderGeometry(0.0145, 0.0168, 0.01, 32)
        );
        const housing = new THREE.Mesh(housingGeo, rawAlu);
        housing.rotation.x = Math.PI / 2;
        housing.position.set(0, 0.012, 0.037);
        group.add(housing);

        const lensGeo = track(new THREE.CircleGeometry(0.0115, 32));
        const lens = new THREE.Mesh(lensGeo, blackGlass);
        lens.position.set(0, 0.012, 0.0424);
        group.add(lens);

        const lensCoreGeo = track(new THREE.CircleGeometry(0.0058, 24));
        const lensCoreMat = track(
          new THREE.MeshStandardMaterial({
            color: 0x0a1822,
            roughness: 0.15,
            metalness: 0.5,
            emissive: 0x0d3d4f,
            emissiveIntensity: 0.4,
          })
        );
        const lensCore = new THREE.Mesh(lensCoreGeo, lensCoreMat);
        lensCore.position.set(0, 0.012, 0.0427);
        group.add(lensCore);

        const lensRingGeo = track(
          new THREE.TorusGeometry(0.0124, 0.0009, 8, 48)
        );
        const lensRing = new THREE.Mesh(lensRingGeo, ledCyan);
        lensRing.position.set(0, 0.012, 0.0425);
        group.add(lensRing);

        const ledGeo = track(new THREE.SphereGeometry(0.0021, 12, 12));
        const led = new THREE.Mesh(ledGeo, ledCyan);
        led.position.set(0, 0.024, 0.0338);
        group.add(led);
      }

      this.objectMeshes.set(obj.id, group);
      this.scene.add(group);

      // Soft contact shadow disc on workbench
      const shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.5,
      });
      const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
      shadowMesh.rotation.x = -Math.PI / 2;
      shadowMesh.position.set(
        obj.position.x,
        WORKSPACE_BOUNDS.workbenchY + 0.002,
        obj.position.z
      );
      this.objectShadows.set(obj.id, shadowMesh);
      this.scene.add(shadowMesh);
      this.disposables.push(shadowMat);
    }
  }

  private buildTargetReticle() {
    const group = new THREE.Group();
    const accent = new THREE.Color(STUDIO.accent);

    const coreGeo = new THREE.SphereGeometry(0.023, 24, 16);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xf2f7ff,
      toneMapped: false,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    group.add(core);

    const glowTex = createGlowTexture();
    const haloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: accent,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.scale.setScalar(0.24);
    group.add(halo);

    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.3, 0),
    ]);
    const lineMat = new THREE.LineBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    const line = new THREE.Line(lineGeo, lineMat);
    group.add(line);

    const tableGroup = new THREE.Group();
    const ringGeo = new THREE.RingGeometry(0.058, 0.069, 56);
    const ringMat = new THREE.MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    tableGroup.add(ring);

    const outerGeo = new THREE.RingGeometry(0.092, 0.095, 56);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.3,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const outerRing = new THREE.Mesh(outerGeo, outerRingMat);
    outerRing.rotation.x = -Math.PI / 2;
    tableGroup.add(outerRing);
    group.add(tableGroup);

    this.disposables.push(
      coreGeo,
      coreMat,
      glowTex,
      haloMat,
      lineGeo,
      lineMat,
      ringGeo,
      ringMat,
      outerGeo,
      outerRingMat
    );
    return {
      group,
      tableGroup,
      core,
      halo,
      line,
      ringMat,
      outerRingMat,
      lineMat,
    };
  }

  private buildKinematicSkeleton() {
    const group = new THREE.Group();
    const pts = [
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3(),
    ];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: 0x6fb7ff,
      depthTest: false,
      transparent: true,
      opacity: 0.9,
    });
    const line = new THREE.Line(geo, mat);
    line.renderOrder = 10;
    group.add(line);

    const dotGeo = new THREE.SphereGeometry(0.028, 14, 14);
    const dotMat = new THREE.MeshBasicMaterial({
      color: 0xffb340,
      depthTest: false,
      transparent: true,
      opacity: 0.95,
    });
    const dots: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const dot = new THREE.Mesh(dotGeo, dotMat);
      dot.renderOrder = 11;
      dots.push(dot);
      group.add(dot);
    }

    this.disposables.push(geo, mat, dotGeo, dotMat);
    return { group, line, dots };
  }

  private applyJointsToRig(joints: JointAnglesDeg, gripperOpen: number) {
    const applyTo = (rig: JointNodeRefs) => {
      rig.axis1.rotation.y = joints.j1 * DEG2RAD;
      rig.axis2.rotation.x = joints.j2 * DEG2RAD;
      rig.axis3.rotation.x = joints.j3 * DEG2RAD;
      rig.axis4.rotation.z = joints.j4 * DEG2RAD;
      rig.axis5.rotation.x = joints.j5 * DEG2RAD;
      rig.axis6.rotation.y = joints.j6 * DEG2RAD;

      // Gripper finger slide: 0 = closed (inward), 1 = open (outward)
      const slideOffset = (gripperOpen - 0.5) * 0.044;
      rig.fingerL.position.x = rig.fingerLRestX + slideOffset;
      rig.fingerR.position.x = rig.fingerRRestX - slideOffset;
    };

    applyTo(this.proceduralJoints);
    if (this.glbJoints) {
      applyTo(this.glbJoints);
    }
  }

  private syncObjectMeshes() {
    for (const obj of this.objects) {
      const mesh = this.objectMeshes.get(obj.id);
      if (mesh) {
        mesh.position.set(obj.position.x, obj.position.y, obj.position.z);
      }
      const shadow = this.objectShadows.get(obj.id);
      if (shadow) {
        const heightAboveTable = Math.max(
          0,
          obj.position.y - obj.halfHeight - WORKSPACE_BOUNDS.workbenchY
        );
        const scale = Math.max(0.4, 1 - heightAboveTable * 0.65);
        shadow.position.set(
          obj.position.x,
          WORKSPACE_BOUNDS.workbenchY + 0.002,
          obj.position.z
        );
        shadow.scale.setScalar(scale);
        (shadow.material as THREE.MeshBasicMaterial).opacity = Math.max(
          0.12,
          0.5 - heightAboveTable * 0.5
        );
      }
    }
  }

  private updateReticleAndSkeleton(elapsed: number) {
    const fk = forwardKinematics(this.currentJoints);

    // Update target orb
    this.reticleGroup.visible = this.mode !== 'fk' && !this.attractMode;
    if (this.reticleGroup.visible) {
      this.reticleGroup.position.set(
        this.targetPosition.x,
        this.targetPosition.y,
        this.targetPosition.z
      );
      const dropH = Math.max(
        0.02,
        this.targetPosition.y - WORKSPACE_BOUNDS.workbenchY
      );
      const posAttr = this.reticleLine.geometry.attributes
        .position as THREE.BufferAttribute;
      posAttr.setXYZ(0, 0, 0, 0);
      posAttr.setXYZ(1, 0, -dropH, 0);
      posAttr.needsUpdate = true;
      this.reticleTableGroup.position.y = -dropH + 0.004;

      const activeColor = this.precisionMode
        ? STUDIO.accentAmber
        : this.lastIkReachable
          ? STUDIO.accent
          : STUDIO.accentRed;
      this.reticleRingMat.color.setHex(activeColor);
      this.reticleOuterRingMat.color.setHex(activeColor);
      this.reticleLineMat.color.setHex(activeColor);
      (this.reticleHalo.material as THREE.SpriteMaterial).color.setHex(
        activeColor
      );

      if (this.prefersReducedMotion) {
        this.reticleCore.scale.setScalar(1);
        (this.reticleHalo.material as THREE.SpriteMaterial).opacity = 0.6;
      } else {
        const breathe = Math.sin(elapsed * 2.4);
        this.reticleCore.scale.setScalar(1 + breathe * 0.07);
        (this.reticleHalo.material as THREE.SpriteMaterial).opacity =
          0.56 + breathe * 0.14;
      }
    }

    // Update kinematic skeleton overlay
    this.skeletonGroup.visible = this.showKinematicsOverlay;
    if (this.showKinematicsOverlay) {
      const jp = fk.jointPositions;
      const pts = [jp.base, jp.shoulder, jp.elbow, jp.wrist, jp.flange, jp.tcp];
      const posAttr = this.skeletonLine.geometry.attributes
        .position as THREE.BufferAttribute;
      for (let i = 0; i < pts.length; i++) {
        posAttr.setXYZ(i, pts[i].x, pts[i].y, pts[i].z);
        this.skeletonJointDots[i].position.set(pts[i].x, pts[i].y, pts[i].z);
      }
      posAttr.needsUpdate = true;
    }
  }

  // Pointer interaction: drag the orb across the bench, or tap the worktop.
  private setupPointerInteraction() {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onDomPointerDown);
    dom.addEventListener('pointermove', this.onDomPointerMove);
    dom.addEventListener('pointerup', this.onDomPointerUp);
    dom.addEventListener('pointercancel', this.onDomPointerCancel);
    dom.addEventListener('pointerleave', this.onDomPointerLeave);
  }

  private removePointerInteraction() {
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onDomPointerDown);
    dom.removeEventListener('pointermove', this.onDomPointerMove);
    dom.removeEventListener('pointerup', this.onDomPointerUp);
    dom.removeEventListener('pointercancel', this.onDomPointerCancel);
    dom.removeEventListener('pointerleave', this.onDomPointerLeave);
  }

  private raycastPlane(
    event: { clientX: number; clientY: number },
    y: number
  ): THREE.Vector3 | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const ndc = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y);
    const hit = new THREE.Vector3();
    return raycaster.ray.intersectPlane(plane, hit) ? hit : null;
  }

  private isPointerNearTarget(
    event: { clientX: number; clientY: number },
    radius: number
  ): boolean {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _v2
      .set(this.targetPosition.x, this.targetPosition.y, this.targetPosition.z)
      .project(this.camera);
    const sx = rect.left + (_v2.x * 0.5 + 0.5) * rect.width;
    const sy = rect.top + (-_v2.y * 0.5 + 0.5) * rect.height;
    return Math.hypot(event.clientX - sx, event.clientY - sy) <= radius;
  }

  private onDomPointerDown = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (this.activePointerId !== null) return;
    const dom = this.renderer.domElement;

    if (this.mode !== 'fk' && !this.attractMode) {
      const hitRadius = event.pointerType === 'touch' ? 46 : 30;
      if (this.isPointerNearTarget(event, hitRadius)) {
        const point = this.raycastPlane(event, this.targetPosition.y);
        if (point) {
          this.activePointerId = event.pointerId;
          this.pointerMode = 'puck';
          this.pointerStartX = event.clientX;
          this.pointerStartY = event.clientY;
          this.pointerMoved = false;
          this.dragOffset.set(
            this.targetPosition.x - point.x,
            0,
            this.targetPosition.z - point.z
          );
          if (this.controls) this.controls.enabled = false;
          try {
            dom.setPointerCapture(event.pointerId);
          } catch {
            // Pointer capture is best-effort.
          }
          dom.style.cursor = 'grabbing';
          event.preventDefault();
          return;
        }
      }
    }

    // Remember the gesture so a still tap on the worktop can place the target.
    this.activePointerId = event.pointerId;
    this.pointerMode = 'tap';
    this.pointerStartX = event.clientX;
    this.pointerStartY = event.clientY;
    this.pointerMoved = false;
  };

  private onDomPointerMove = (event: PointerEvent) => {
    const dom = this.renderer.domElement;
    if (this.activePointerId === event.pointerId) {
      const dx = event.clientX - this.pointerStartX;
      const dy = event.clientY - this.pointerStartY;
      if (this.pointerMode === 'tap') {
        if (Math.hypot(dx, dy) > 7) this.pointerMoved = true;
        return;
      }
      if (this.pointerMode === 'puck') {
        const point = this.raycastPlane(event, this.targetPosition.y);
        if (point) {
          this.userSetTarget({
            x: point.x + this.dragOffset.x,
            y: this.targetPosition.y,
            z: point.z + this.dragOffset.z,
          });
        }
        return;
      }
      return;
    }
    if (this.activePointerId === null && !this.attractMode && this.mode !== 'fk') {
      const hitRadius = event.pointerType === 'touch' ? 46 : 28;
      dom.style.cursor = this.isPointerNearTarget(event, hitRadius) ? 'grab' : '';
    }
  };

  private onDomPointerUp = (event: PointerEvent) => {
    if (this.activePointerId !== event.pointerId) return;
    const mode = this.pointerMode;
    const moved = this.pointerMoved;
    this.activePointerId = null;
    this.pointerMode = 'none';
    this.pointerMoved = false;
    const dom = this.renderer.domElement;

    if (mode === 'puck') {
      try {
        if (dom.hasPointerCapture(event.pointerId)) {
          dom.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore capture release failures.
      }
      dom.style.cursor = '';
      if (this.controls && !this.attractMode) this.controls.enabled = true;
      return;
    }

    if (mode === 'tap' && !moved && !this.attractMode) {
      const point = this.raycastPlane(event, WORKSPACE_BOUNDS.workbenchY);
      if (
        point &&
        point.x >= WORKTOP.centerX - WORKTOP.width / 2 &&
        point.x <= WORKTOP.centerX + WORKTOP.width / 2 &&
        point.z >= WORKTOP.centerZ - WORKTOP.depth / 2 &&
        point.z <= WORKTOP.centerZ + WORKTOP.depth / 2
      ) {
        this.userSetTarget({
          x: point.x,
          y: this.targetPosition.y,
          z: point.z,
        });
      }
    }
  };

  private onDomPointerCancel = (event: PointerEvent) => {
    if (this.activePointerId !== event.pointerId) return;
    const wasPuck = this.pointerMode === 'puck';
    this.activePointerId = null;
    this.pointerMode = 'none';
    this.pointerMoved = false;
    if (wasPuck) {
      this.renderer.domElement.style.cursor = '';
      if (this.controls && !this.attractMode) this.controls.enabled = true;
    }
  };

  private onDomPointerLeave = () => {
    if (this.activePointerId === null) {
      this.renderer.domElement.style.cursor = '';
    }
  };

  // Public Control API
  public setMode(mode: ControlMode) {
    if (mode !== 'auto') {
      this.autoDemoActive = false;
      this.autoDemoStepLabel = null;
    }
    this.mode = mode;
    if (mode === 'ik' || mode === 'hand') {
      const fk = forwardKinematics(this.targetJoints);
      this.targetPosition = { ...fk.tcp };
    }
  }

  public setPrecisionMode(enabled: boolean) {
    this.precisionMode = enabled;
  }

  public setKinematicsOverlay(enabled: boolean) {
    this.showKinematicsOverlay = enabled;
  }

  public setManualJoints(joints: Partial<JointAnglesDeg>) {
    this.mode = 'fk';
    this.autoDemoActive = false;
    this.autoDemoStepLabel = null;
    this.targetJoints = clampJoints({ ...this.targetJoints, ...joints });
    this.targetPosition = forwardKinematics(this.targetJoints).tcp;
  }

  public setGripperTarget(openAmount: number) {
    this.targetGripperOpen = Math.max(0, Math.min(1, openAmount));
  }

  public setIKTarget(
    target: Partial<Vec3>,
    toolPitchDeg?: number,
    toolRollDeg?: number
  ) {
    if (this.mode === 'fk') this.mode = 'ik';
    if (toolPitchDeg !== undefined) this.toolPitchDeg = toolPitchDeg;
    if (toolRollDeg !== undefined) this.toolRollDeg = toolRollDeg;
    this.targetPosition = {
      x: target.x ?? this.targetPosition.x,
      y: target.y ?? this.targetPosition.y,
      z: target.z ?? this.targetPosition.z,
    };
    const res = inverseKinematics(
      this.targetPosition,
      this.toolPitchDeg,
      this.toolRollDeg
    );
    this.lastIkReachable = res.reachable;
    this.targetJoints = res.joints;
  }

  /** User-driven IK move: interrupts demos, switches to IK and clamps the target. */
  private userSetTarget(next: Vec3) {
    this.autoDemoActive = false;
    this.autoDemoStepLabel = null;
    this.mode = 'ik';
    const clamped = clampWorkspaceTarget(next);
    this.setIKTarget(clamped);
    this.callbacks.onUserControl?.();
  }

  /**
   * Jogs the target in the visitor's frame of reference: forward/back and
   * left/right follow the current camera view projected onto the bench plane,
   * while up/down always moves along world Y.
   */
  public jogCameraRelative(amount: {
    forward?: number;
    right?: number;
    up?: number;
  }) {
    const forward = amount.forward ?? 0;
    const right = amount.right ?? 0;
    const up = amount.up ?? 0;
    if (forward === 0 && right === 0 && up === 0) return;

    this.camera.getWorldDirection(_v1);
    _v1.y = 0;
    if (_v1.lengthSq() < 1e-6) {
      _v1.set(0, 0, -1);
    } else {
      _v1.normalize();
    }
    _v2.crossVectors(_v1, _yAxis).normalize();

    this.userSetTarget({
      x: this.targetPosition.x + _v1.x * forward + _v2.x * right,
      y: this.targetPosition.y + up,
      z: this.targetPosition.z + _v1.z * forward + _v2.z * right,
    });
  }

  public moveTarget(position: Partial<Vec3>) {
    const next: Vec3 = {
      x: position.x ?? this.targetPosition.x,
      y: position.y ?? this.targetPosition.y,
      z: position.z ?? this.targetPosition.z,
    };
    this.userSetTarget(next);
  }

  public jogTarget(delta: Partial<Vec3>) {
    this.userSetTarget({
      x: this.targetPosition.x + (delta.x ?? 0),
      y: this.targetPosition.y + (delta.y ?? 0),
      z: this.targetPosition.z + (delta.z ?? 0),
    });
  }

  public applyHandControl(
    workspaceTarget: Vec3,
    gripperOpenAmount: number,
    precisionMode: boolean
  ) {
    if (this.autoDemoActive) return;
    this.mode = 'hand';
    this.precisionMode = precisionMode;
    this.targetGripperOpen = gripperOpenAmount;
    this.setIKTarget(workspaceTarget, this.toolPitchDeg, this.toolRollDeg);
  }

  public setCameraPreset(preset: CameraPreset) {
    if (this.attractMode) {
      this.attractMode = false;
      window.clearTimeout(this.controlsReenableTimer);
    }
    const cfg = CAMERA_PRESETS[preset];
    _camPosTarget.set(...cfg.pos);
    _camLookTarget.set(...cfg.target);
    this.cameraTransitioning = true;
    this.controls.enabled = true;
  }

  public resetHome() {
    this.autoDemoActive = false;
    this.autoDemoStepLabel = null;
    this.mode = 'ik';
    this.targetJoints = { ...HOME_JOINTS };
    this.targetPosition = forwardKinematics(HOME_JOINTS).tcp;
    this.targetGripperOpen = 1;
    this.toolPitchDeg = 0;
    this.toolRollDeg = 0;
  }

  public resetObjects() {
    this.autoDemoActive = false;
    this.autoDemoStepLabel = null;
    this.objects = createInitialObjects();
    this.syncObjectMeshes();
  }

  public startAutoPickAndPlace() {
    // Pick the first unplaced object (or reset and start from 0)
    let nextIdx = this.objects.findIndex((o) => !o.placedZoneId);
    if (nextIdx === -1) {
      this.objects = createInitialObjects();
      nextIdx = 0;
    }
    this.autoDemoObjIndex = nextIdx;
    this.autoDemoActive = true;
    this.autoDemoStage = 0;
    this.autoDemoTimer = 0;
    this.mode = 'auto';
  }

  /** Stops an automatic sequence without moving the arm. */
  public stopAutoDemo() {
    this.autoDemoActive = false;
    this.autoDemoStepLabel = null;
    if (this.mode === 'auto') this.mode = 'ik';
  }

  /**
   * Classroom scaffolding: bring the open gripper around the next payload so a
   * first-time learner only has to close it to grasp. Uses the same pick height
   * as the automated sequence so closing the gripper always succeeds.
   */
  public guideOverObject(): Vec3 | null {
    const obj =
      this.objects.find((o) => !o.placedZoneId && !o.grasped) ??
      this.objects.find((o) => !o.grasped);
    if (!obj) return null;
    this.autoDemoActive = false;
    this.autoDemoStepLabel = null;
    this.mode = 'ik';
    this.targetGripperOpen = 1;
    const target = clampWorkspaceTarget({
      x: obj.position.x,
      y: obj.position.y + 0.01,
      z: obj.position.z,
    });
    this.setIKTarget(target);
    return this.targetPosition;
  }

  /**
   * Classroom scaffolding: carry the held payload to its matching station.
   * The learner releases the gripper when the arm arrives.
   */
  public guideOverStation(): Vec3 | null {
    const held =
      this.objects.find((o) => o.grasped) ??
      this.objects.find((o) => !o.placedZoneId);
    if (!held) return null;
    const zone =
      TARGET_ZONES.find((z) => z.id === held.targetZoneId) ?? TARGET_ZONES[0];
    this.autoDemoActive = false;
    this.autoDemoStepLabel = null;
    this.mode = 'ik';
    const target = clampWorkspaceTarget({
      x: zone.position.x,
      y: WORKSPACE_BOUNDS.workbenchY + held.halfHeight + 0.04,
      z: zone.position.z,
    });
    this.setIKTarget(target);
    return this.targetPosition;
  }

  public setAttractMode(enabled: boolean) {
    if (this.attractMode === enabled) return;
    this.attractMode = enabled;
    window.clearTimeout(this.controlsReenableTimer);
    if (enabled) {
      this.resetHome();
      this.controls.enabled = false;
      this.cameraTransitioning = false;
      this.renderer.domElement.style.cursor = '';
      this.activePointerId = null;
      this.pointerMode = 'none';
    } else {
      // Defer re-enabling orbit so the waking tap does not start a rotation.
      this.controlsReenableTimer = window.setTimeout(() => {
        if (!this.disposed && !this.attractMode) this.controls.enabled = true;
      }, 120);
    }
  }

  private stepAutoDemo(dt: number) {
    if (!this.autoDemoActive) return;
    this.autoDemoTimer += dt;

    const obj = this.objects[this.autoDemoObjIndex];
    const zone =
      TARGET_ZONES.find((z) => z.id === obj.targetZoneId) ?? TARGET_ZONES[0];

    const hoverY = WORKSPACE_BOUNDS.workbenchY + 0.3;
    const pickY = obj.position.y + 0.01;
    const dropY = WORKSPACE_BOUNDS.workbenchY + obj.halfHeight + 0.03;

    if (this.autoDemoStage === 0) {
      this.autoDemoStepLabel = `Approaching ${obj.name}`;
      this.targetGripperOpen = 1;
      this.setIKTarget({ x: obj.position.x, y: hoverY, z: obj.position.z });
      if (this.autoDemoTimer > 0.65) {
        this.autoDemoStage = 1;
        this.autoDemoTimer = 0;
      }
    } else if (this.autoDemoStage === 1) {
      this.autoDemoStepLabel = `Lowering to ${obj.name}`;
      this.setIKTarget({ x: obj.position.x, y: pickY, z: obj.position.z });
      if (this.autoDemoTimer > 0.55) {
        this.autoDemoStage = 2;
        this.autoDemoTimer = 0;
      }
    } else if (this.autoDemoStage === 2) {
      this.autoDemoStepLabel = 'Closing Gripper';
      this.targetGripperOpen = 0.08;
      if (this.autoDemoTimer > 0.35) {
        this.autoDemoStage = 3;
        this.autoDemoTimer = 0;
      }
    } else if (this.autoDemoStage === 3) {
      this.autoDemoStepLabel = `Moving to ${zone.label}`;
      this.setIKTarget({ x: zone.position.x, y: hoverY, z: zone.position.z });
      if (this.autoDemoTimer > 0.75) {
        this.autoDemoStage = 4;
        this.autoDemoTimer = 0;
      }
    } else if (this.autoDemoStage === 4) {
      this.autoDemoStepLabel = `Placing at ${zone.label}`;
      this.setIKTarget({ x: zone.position.x, y: dropY, z: zone.position.z });
      if (this.autoDemoTimer > 0.55) {
        this.autoDemoStage = 5;
        this.autoDemoTimer = 0;
      }
    } else if (this.autoDemoStage === 5) {
      this.autoDemoStepLabel = 'Releasing Gripper';
      this.targetGripperOpen = 1;
      if (this.autoDemoTimer > 0.35) {
        this.autoDemoStage = 6;
        this.autoDemoTimer = 0;
      }
    } else if (this.autoDemoStage === 6) {
      this.autoDemoStepLabel = 'Returning to Hover';
      this.setIKTarget({ x: zone.position.x, y: hoverY, z: zone.position.z });
      if (this.autoDemoTimer > 0.5) {
        this.autoDemoActive = false;
        this.autoDemoStepLabel = null;
        this.mode = 'ik';
      }
    }
  }

  private updateCameraProjection(width: number, height: number) {
    this.viewportWidth = width;
    this.viewportHeight = height;
    const aspect = width / height;
    this.camera.aspect = aspect;
    // Portrait screens lose horizontal field of view. Widening the lens keeps
    // the arm and the workbench in frame on phones.
    this.camera.fov = aspect < 0.7 ? 78 : aspect < 1 ? 64 : 48;
    if (Math.abs(this.viewLiftCurrent) > 0.05 || Math.abs(this.viewRightCurrent) > 0.05) {
      this.camera.setViewOffset(
        width,
        height,
        -this.viewRightCurrent,
        this.viewLiftCurrent,
        width,
        height
      );
    } else {
      this.camera.clearViewOffset();
    }
    this.camera.updateProjectionMatrix();
  }

  /**
   * Lens-shifts rendered content by `liftPx` (up) and `shiftRightPx` (right)
   * CSS pixels so the robot and workbench stay clear of the open drawer.
   */
  public setViewShift(liftPx: number, shiftRightPx = 0) {
    const maxLift = Math.max(this.viewportHeight * 0.34, 0);
    const maxRight = Math.max(this.viewportWidth * 0.2, 0);
    this.viewLiftTarget = Math.max(0, Math.min(liftPx, maxLift));
    this.viewRightTarget = Math.max(-maxRight, Math.min(shiftRightPx, maxRight));
    if (this.prefersReducedMotion) {
      this.viewLiftCurrent = this.viewLiftTarget;
      this.viewRightCurrent = this.viewRightTarget;
      this.updateCameraProjection(
        this.viewportWidth || Math.max(this.container.clientWidth, 320),
        this.viewportHeight || Math.max(this.container.clientHeight, 240)
      );
    }
  }

  private handleResize = () => {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 240);
    this.updateCameraProjection(width, height);
    this.renderer.setSize(width, height);
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;

    const dt = Math.min(this.clock.getDelta(), 0.16);
    const elapsed = this.clock.getElapsedTime();

    // Ease the lens shift that keeps the model clear of the open drawer.
    if (
      Math.abs(this.viewLiftCurrent - this.viewLiftTarget) > 0.05 ||
      Math.abs(this.viewRightCurrent - this.viewRightTarget) > 0.05
    ) {
      if (this.prefersReducedMotion) {
        this.viewLiftCurrent = this.viewLiftTarget;
        this.viewRightCurrent = this.viewRightTarget;
      } else {
        const k = 1 - Math.exp(-10 * dt);
        this.viewLiftCurrent += (this.viewLiftTarget - this.viewLiftCurrent) * k;
        this.viewRightCurrent += (this.viewRightTarget - this.viewRightCurrent) * k;
        if (Math.abs(this.viewLiftTarget - this.viewLiftCurrent) < 0.4) {
          this.viewLiftCurrent = this.viewLiftTarget;
        }
        if (Math.abs(this.viewRightTarget - this.viewRightCurrent) < 0.4) {
          this.viewRightCurrent = this.viewRightTarget;
        }
      }
      this.updateCameraProjection(
        this.viewportWidth || Math.max(this.container.clientWidth, 320),
        this.viewportHeight || Math.max(this.container.clientHeight, 240)
      );
    }

    this.stepAutoDemo(dt);

    // Smooth joint damping (slower & tighter in precision mode)
    const jointLambda = this.precisionMode ? 7.5 : 13.0;
    this.currentJoints = dampJoints(
      this.currentJoints,
      this.targetJoints,
      jointLambda,
      dt
    );
    this.currentGripperOpen = dampValue(
      this.currentGripperOpen,
      this.targetGripperOpen,
      14.0,
      dt
    );

    this.applyJointsToRig(this.currentJoints, this.currentGripperOpen);

    // Compute exact FK TCP for pick-and-place physics
    const fk = forwardKinematics(this.currentJoints);
    const phys = stepPickAndPlace({
      objects: this.objects,
      tcpPosition: fk.tcp,
      gripperOpenAmount: this.currentGripperOpen,
      dt,
    });
    this.objects = phys.objects;
    this.syncObjectMeshes();
    this.updateReticleAndSkeleton(elapsed);

    // Highlight active target zone if holding an object
    for (const zone of TARGET_ZONES) {
      const mat = this.zoneRingMats.get(zone.id);
      if (mat) {
        const heldObj = this.objects.find((o) => o.id === phys.graspedObjectId);
        const isTarget = heldObj?.targetZoneId === zone.id;
        mat.opacity = isTarget ? 0.95 : 0.7;
      }
    }

    // Attract mode: slow studio orbit around the installation
    if (this.attractMode) {
      const offset = _v1
        .copy(this.camera.position)
        .sub(this.controls.target);
      offset.applyAxisAngle(_yAxis, (this.prefersReducedMotion ? 0.015 : 0.065) * dt);
      this.camera.position.copy(this.controls.target).add(offset);
    }

    // Smooth camera preset transition
    if (this.cameraTransitioning) {
      const alpha = 1 - Math.exp(-6.5 * dt);
      this.camera.position.lerp(_camPosTarget, alpha);
      this.controls.target.lerp(_camLookTarget, alpha);
      if (
        _v1.copy(this.camera.position).distanceTo(_camPosTarget) < 0.015 &&
        _v2.copy(this.controls.target).distanceTo(_camLookTarget) < 0.015
      ) {
        this.cameraTransitioning = false;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    // Throttled telemetry push (<= 10Hz)
    if (elapsed - this.lastTelemetryTime >= 0.1) {
      this.lastTelemetryTime = elapsed;
      this.callbacks.onTelemetry({
        joints: { ...this.currentJoints },
        tcp: { ...fk.tcp },
        target: { ...this.targetPosition },
        gripperOpen: this.currentGripperOpen,
        reachable: this.lastIkReachable,
        graspedObjectId: phys.graspedObjectId,
        nearestObjectId: phys.nearestObjectId,
        placedCount: phys.placedCount,
        objects: this.objects,
        modelLoaded: this.modelLoaded,
        modelSource: this.modelSource,
        autoDemoStep: this.autoDemoStepLabel,
      });
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.clearTimeout(this.controlsReenableTimer);
    window.removeEventListener('resize', this.handleResize);
    this.removePointerInteraction();
    this.controls.dispose();
    this.ktx2Loader?.dispose();
    for (const item of this.disposables) {
      item.dispose();
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
