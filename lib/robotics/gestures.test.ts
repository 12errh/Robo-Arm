import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyHandLandmarks,
  generateSyntheticHandLandmarks,
} from './gestures';

test('classifyHandLandmarks detects OPEN_PALM and maps palm movement to workspace', () => {
  const rightOpen = generateSyntheticHandLandmarks(0.75, 0.3, 0.2, 1.0, false);
  const resRight = classifyHandLandmarks(rightOpen, undefined, 0, {
    mirrorX: true,
  });
  assert.equal(resRight.detected, true);
  assert.equal(resRight.gesture, 'OPEN_PALM');
  assert.equal(resRight.gripperTarget, 1);
  assert.equal(resRight.precisionMode, false);

  const leftOpen = generateSyntheticHandLandmarks(0.25, 0.7, 0.2, 1.0, false);
  const resLeft = classifyHandLandmarks(leftOpen, undefined, 0, {
    mirrorX: true,
  });
  // With mirrorX: true, normX = 1 - palmX, so palmX=0.25 -> larger X, palmY=0.3 -> higher Y
  assert.ok(
    resRight.workspaceTarget.y > resLeft.workspaceTarget.y,
    'raising hand (smaller y) should raise robot target Y'
  );
  assert.ok(
    resLeft.workspaceTarget.x !== resRight.workspaceTarget.x,
    'moving hand horizontally should sweep robot target X'
  );
});

test('classifyHandLandmarks detects CLOSED_FIST and closes gripper', () => {
  const fist = generateSyntheticHandLandmarks(0.5, 0.5, 0.2, 0.0, false);
  const res = classifyHandLandmarks(fist, undefined, 1);
  assert.equal(res.detected, true);
  assert.equal(res.gesture, 'CLOSED_FIST');
  assert.equal(res.gripperTarget, 0);
});

test('classifyHandLandmarks detects PINCH_PRECISION and attenuates motion', () => {
  const pinch = generateSyntheticHandLandmarks(0.8, 0.2, 0.2, 0.85, true);
  const prevTarget = { x: 0.85, y: 1.0, z: 0.68 };
  const res = classifyHandLandmarks(pinch, prevTarget, 0.5, {
    precisionScale: 0.35,
  });
  assert.equal(res.detected, true);
  assert.equal(res.gesture, 'PINCH_PRECISION');
  assert.equal(res.precisionMode, true);
  // Compare against non-pinched movement from same prevTarget
  const nonPinch = generateSyntheticHandLandmarks(0.8, 0.2, 0.2, 1.0, false);
  const resFull = classifyHandLandmarks(nonPinch, prevTarget, 0.5);
  const deltaPinch = Math.abs(res.workspaceTarget.x - prevTarget.x);
  const deltaFull = Math.abs(resFull.workspaceTarget.x - prevTarget.x);
  assert.ok(
    deltaPinch < deltaFull * 0.5,
    `precision delta (${deltaPinch}) should be significantly attenuated vs full (${deltaFull})`
  );
});
