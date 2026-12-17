import test from 'node:test';
import assert from 'node:assert/strict';
import { HOME_JOINTS } from '../robotics/kinematics';
import {
  EMPTY_CONTEXT,
  EMPTY_PROGRESS,
  completeMission,
  isMissionObjectiveMet,
  nextMissionId,
  parseProgress,
  resetProgress,
  setActiveMission,
  type ClassroomSnapshot,
} from './lessons';

const idleSnapshot: ClassroomSnapshot = {
  joints: { ...HOME_JOINTS },
  graspedObjectId: null,
  placedCount: 0,
  autoDemoStep: null,
  inputSource: 'manual',
  handDetected: false,
  handGesture: 'NONE',
  handGripperTarget: 1,
};

test('meet mission requires ≥10° deviation from home', () => {
  assert.equal(isMissionObjectiveMet('meet', idleSnapshot), false);
  const nudge = { ...idleSnapshot, joints: { ...HOME_JOINTS, j1: HOME_JOINTS.j1 + 6 } };
  assert.equal(isMissionObjectiveMet('meet', nudge), false);
  const moved = { ...idleSnapshot, joints: { ...HOME_JOINTS, j2: HOME_JOINTS.j2 - 10 } };
  assert.equal(isMissionObjectiveMet('meet', moved), true);
});

test('reach and place missions respond to grasp and placement state', () => {
  assert.equal(isMissionObjectiveMet('reach', idleSnapshot), false);
  assert.equal(
    isMissionObjectiveMet('reach', { ...idleSnapshot, graspedObjectId: 'obj-cube' }),
    true
  );
  assert.equal(isMissionObjectiveMet('place', idleSnapshot), false);
  assert.equal(
    isMissionObjectiveMet('place', { ...idleSnapshot, placedCount: 1 }),
    true
  );
});

test('hand mission only counts a detected non-manual closed hand', () => {
  assert.equal(isMissionObjectiveMet('hand', idleSnapshot), false);
  // Manual input must not complete a hand mission even if a virtual hand is idle.
  assert.equal(
    isMissionObjectiveMet('hand', {
      ...idleSnapshot,
      inputSource: 'manual',
      handDetected: true,
      handGesture: 'CLOSED_FIST',
      handGripperTarget: 0,
    }),
    false
  );
  assert.equal(
    isMissionObjectiveMet('hand', {
      ...idleSnapshot,
      inputSource: 'virtual',
      handDetected: true,
      handGesture: 'CLOSED_FIST',
      handGripperTarget: 0,
    }),
    true
  );
  assert.equal(
    isMissionObjectiveMet('hand', {
      ...idleSnapshot,
      inputSource: 'webcam',
      handDetected: true,
      handGesture: 'CLOSED_FIST',
      handGripperTarget: 0,
    }),
    true
  );
});

test('automate mission requires a new placement after the auto demo starts', () => {
  const running = { ...idleSnapshot, placedCount: 2, autoDemoStep: 'APPROACH' };
  assert.equal(isMissionObjectiveMet('automate', running, EMPTY_CONTEXT), false);
  assert.equal(
    isMissionObjectiveMet('automate', running, {
      autoStarted: true,
      placedAtAutoStart: 2,
    }),
    false
  );
  assert.equal(
    isMissionObjectiveMet('automate', running,     {
      autoStarted: true,
      placedAtAutoStart: 1,
    }),
    true
  );
  assert.equal(
    isMissionObjectiveMet(
      'automate',
      { ...running, autoDemoStep: null },
      { autoStarted: true, placedAtAutoStart: 1 }
    ),
    false
  );
});

test('parseProgress drops unknown data and keeps completed missions in order', () => {
  assert.deepEqual(parseProgress('not json'), EMPTY_PROGRESS);
  assert.deepEqual(parseProgress(null), EMPTY_PROGRESS);
  const parsed = parseProgress(
    JSON.stringify({
      onboarded: true,
      completed: ['automate', 'bogus', 'meet', 'meet'],
      activeMissionId: 'place',
      updatedAt: '2026-01-01T00:00:00.000Z',
    })
  );
  assert.equal(parsed.onboarded, true);
  assert.deepEqual(parsed.completed, ['meet', 'automate']);
  assert.equal(parsed.activeMissionId, 'place');
});

test('progress reducers mark completion once and choose the next mission', () => {
  let progress = setActiveMission(EMPTY_PROGRESS, 'meet');
  assert.equal(progress.activeMissionId, 'meet');
  assert.equal(nextMissionId(progress), 'meet');

  const afterMeet = completeMission(progress, 'meet');
  assert.deepEqual(afterMeet.completed, ['meet']);
  assert.equal(afterMeet.onboarded, true);
  assert.equal(completeMission(afterMeet, 'meet'), afterMeet);
  assert.equal(nextMissionId(afterMeet), 'reach');

  progress = afterMeet;
  for (const id of ['reach', 'place', 'hand', 'automate'] as const) {
    progress = completeMission(progress, id);
  }
  assert.equal(progress.completed.length, 5);
  assert.equal(nextMissionId(progress), null);

  const reset = resetProgress(progress, true);
  assert.deepEqual(reset.completed, []);
  assert.equal(reset.activeMissionId, null);
  assert.equal(reset.onboarded, true);
  assert.equal(resetProgress(progress, false).onboarded, false);
});
