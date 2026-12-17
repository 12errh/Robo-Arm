import test from 'node:test';
import assert from 'node:assert/strict';
import {
  forwardKinematics,
  inverseKinematics,
  HOME_JOINTS,
  clampJoints,
} from './kinematics';
import { createInitialObjects, stepPickAndPlace, TARGET_ZONES } from './physics';

test('forwardKinematics computes zero-angle pose accurately', () => {
  const fk = forwardKinematics({ j1: 0, j2: 0, j3: 0, j4: 0, j5: 0, j6: 0 });
  assert.ok(fk.tcp.y > 1.5 && fk.tcp.y < 1.8, `unexpected tcp.y=${fk.tcp.y}`);
  assert.ok(fk.tcp.z > 1.0 && fk.tcp.z < 1.2, `unexpected tcp.z=${fk.tcp.z}`);
  assert.ok(
    Math.abs(fk.toolDirection.y + 1) < 1e-4,
    `tool should point straight down at zero angles, got y=${fk.toolDirection.y}`
  );
});

test('inverseKinematics round-trips across reachable workbench targets within 2mm', () => {
  const targets = [
    { x: 0.58, y: 0.685, z: 0.88 },
    { x: 0.72, y: 0.692, z: 0.7 },
    { x: 0.6, y: 0.682, z: 0.44 },
    { x: 1.04, y: 0.685, z: 0.9 },
    { x: 1.04, y: 0.692, z: 0.6 },
    { x: 0.92, y: 0.682, z: 0.34 },
  ];

  for (const target of targets) {
    const ik = inverseKinematics(target, 0, 0);
    assert.equal(ik.reachable, true, `target ${JSON.stringify(target)} should be reachable`);
    assert.ok(
      ik.errorMeters < 0.002,
      `IK round-trip error ${ik.errorMeters}m exceeds 2mm for ${JSON.stringify(target)}`
    );
    assert.ok(
      Math.abs(ik.fk.toolDirection.y + 1) < 0.02,
      `tool should remain vertical, got ${ik.fk.toolDirection.y}`
    );
  }
});

test('clampJoints enforces joint limits', () => {
  const clamped = clampJoints({
    j1: 250,
    j2: -150,
    j3: 150,
    j4: -220,
    j5: 200,
    j6: 300,
  });
  assert.equal(clamped.j1, 170);
  assert.equal(clamped.j2, -95);
  assert.equal(clamped.j3, 85);
  assert.equal(clamped.j4, -180);
  assert.equal(clamped.j5, 120);
  assert.equal(clamped.j6, 180);
});

test('HOME_JOINTS stays above workbench', () => {
  const fk = forwardKinematics(HOME_JOINTS);
  assert.ok(fk.tcp.y > 0.75);
});

test('pick-and-place physics grasps, transports, and scores placement', () => {
  let objs = createInitialObjects();
  const cube = objs[0];

  // Move TCP over cube and close gripper
  let step = stepPickAndPlace({
    objects: objs,
    tcpPosition: { ...cube.position },
    gripperOpenAmount: 0.1,
    dt: 0.016,
  });
  assert.equal(step.graspedObjectId, cube.id);
  objs = step.objects;

  // Move TCP over Station A and keep closed
  const zoneA = TARGET_ZONES[0];
  step = stepPickAndPlace({
    objects: objs,
    tcpPosition: { x: zoneA.position.x, y: zoneA.position.y + 0.05, z: zoneA.position.z },
    gripperOpenAmount: 0.1,
    dt: 0.016,
  });
  assert.equal(step.graspedObjectId, cube.id);
  objs = step.objects;

  // Open gripper to release and settle
  for (let i = 0; i < 20; i++) {
    step = stepPickAndPlace({
      objects: objs,
      tcpPosition: { x: zoneA.position.x, y: zoneA.position.y + 0.2, z: zoneA.position.z },
      gripperOpenAmount: 0.9,
      dt: 0.03,
    });
    objs = step.objects;
  }

  assert.equal(step.graspedObjectId, null);
  assert.equal(step.placedCount, 1);
  assert.equal(objs[0].placedZoneId, 'zone-a');
  assert.ok((objs[0].placementErrorMm ?? 999) < 10);
});
