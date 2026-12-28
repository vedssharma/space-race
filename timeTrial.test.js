import test from 'node:test';
import assert from 'node:assert/strict';

import {
  GHOST_HZ,
  formatSplitDelta,
  createSplitTracker,
  createGhostRecorder,
  sampleGhostPose,
  trimGhostStorage,
} from './src/timeTrial.js';

test('GHOST_HZ is 10', () => {
  assert.equal(GHOST_HZ, 10);
});

test('formatSplitDelta formats ahead, behind, and zero with U+2212 minus', () => {
  assert.equal(formatSplitDelta(-1.234), '−1.23 s');
  assert.equal(formatSplitDelta(0), '−0.00 s');
  assert.equal(formatSplitDelta(-0), '−0.00 s');
  assert.equal(formatSplitDelta(0.5), '+0.50 s');
  assert.equal(formatSplitDelta(2.349), '+2.35 s');
  assert.equal(formatSplitDelta(-0.01).charCodeAt(0), 0x2212);
});

test('createSplitTracker returns null deltas on first run and tracks splits', () => {
  const tracker = createSplitTracker(4);

  const g1 = tracker.recordGate(1, 3.1234);
  assert.deepEqual(g1, {
    gate: 1,
    time: 3.1234,
    delta: null,
    ahead: null,
    label: null,
  });

  const g2 = tracker.recordGate(2, 7.5);
  assert.deepEqual(g2, {
    gate: 2,
    time: 7.5,
    delta: null,
    ahead: null,
    label: null,
  });

  const splits = tracker.getSplits();
  assert.deepEqual(splits, [3.123, 7.5]);

  // getSplits returns a shallow copy
  splits.push(99);
  assert.deepEqual(tracker.getSplits(), [3.123, 7.5]);
});

test('createSplitTracker computes ahead/behind deltas against previous splits', () => {
  const tracker = createSplitTracker(4, [5.0, 10.0, 15.0, 20.0]);

  const ahead = tracker.recordGate(1, 4.25);
  assert.equal(ahead.gate, 1);
  assert.equal(ahead.time, 4.25);
  assert.equal(ahead.delta, -0.75);
  assert.equal(ahead.ahead, true);
  assert.equal(ahead.label, '−0.75 s');

  const even = tracker.recordGate(2, 10.0);
  assert.equal(even.delta, 0);
  assert.equal(even.ahead, true);
  assert.equal(even.label, '−0.00 s');

  const behind = tracker.recordGate(3, 16.4);
  assert.ok(Math.abs(behind.delta - 1.4) < 1e-9);
  assert.equal(behind.ahead, false);
  assert.equal(behind.label, '+1.40 s');
});

test('createSplitTracker fills skipped gates and ignores duplicate/out-of-range gates', () => {
  const tracker = createSplitTracker(5, [2.0, 4.0, 6.0, 8.0, 10.0]);

  // Invalid times and gates
  assert.equal(tracker.recordGate(0, 1.0), null);
  assert.equal(tracker.recordGate(6, 1.0), null);
  assert.equal(tracker.recordGate(1, -0.1), null);
  assert.equal(tracker.recordGate(1, Number.NaN), null);
  assert.equal(tracker.recordGate(1, Number.POSITIVE_INFINITY), null);
  assert.deepEqual(tracker.getSplits(), []);

  // Skip gates 1 and 2, hit gate 3
  const jumped = tracker.recordGate(3, 5.5556);
  assert.equal(jumped.gate, 3);
  assert.ok(Math.abs(jumped.delta - -0.4444) < 1e-9);
  assert.equal(jumped.ahead, true);
  assert.equal(jumped.label, '−0.44 s');
  assert.deepEqual(tracker.getSplits(), [5.556, 5.556, 5.556]);

  // Duplicate and backwards gates ignored
  assert.equal(tracker.recordGate(3, 6.0), null);
  assert.equal(tracker.recordGate(2, 6.0), null);
  assert.equal(tracker.recordGate(6, 12.0), null);
  assert.deepEqual(tracker.getSplits(), [5.556, 5.556, 5.556]);
});

test('createGhostRecorder quantizes frames and respects sample rate', () => {
  const recorder = createGhostRecorder(10);

  recorder.sample(-0.1, { x: 1, y: 2, deck: 0, z: 3, yaw: 0.1 });
  recorder.sample(0.0, null);
  recorder.sample(0.0, { x: 1.24, y: 0.34, deck: 2.0, z: -4.56, yaw: 1.2346 });
  // Too early for next 10Hz sample
  recorder.sample(0.05, { x: 99, y: 99, deck: 99, z: 99, yaw: 0 });
  // Valid next sample
  recorder.sample(0.1, { x: 2.26, y: 0.5, z: -3.5, yaw: -0.5 });
  // Skip ahead to 0.32s
  recorder.sample(0.32, { x: 3.0, z: 0.0, yaw: 0.0 });
  // Before next slot (0.4s)
  recorder.sample(0.39, { x: 99, z: 99, yaw: 99 });

  const exported = recorder.exportFrames();
  assert.equal(exported.hz, 10);
  assert.deepEqual(exported.frames, [
    [12, 234, -46, 1235],
    [23, 50, -35, -500],
    [30, 0, 0, 0],
  ]);
});

test('sampleGhostPose interpolates linearly and wraps yaw via shortest angle across ±π', () => {
  const ghostData = {
    hz: 10,
    frames: [
      [0, 100, 200, Math.round((Math.PI - 0.1) * 1000)],
      [100, 300, 400, Math.round((-Math.PI + 0.1) * 1000)],
    ],
  };

  const mid = sampleGhostPose(ghostData, 0.05);
  assert.ok(Math.abs(mid.x - 5.0) < 1e-9);
  assert.ok(Math.abs(mid.y - 2.0) < 1e-9);
  assert.ok(Math.abs(mid.z - 30.0) < 1e-9);
  // Halfway from +(π - 0.1) to -(π - 0.1) across the ±π seam should point near ±π, not 0
  assert.ok(Math.abs(Math.abs(mid.yaw) - Math.PI) < 0.002);

  // Reverse direction across ±π
  const reverse = {
    hz: 10,
    frames: [
      [0, 0, 0, Math.round((-Math.PI + 0.2) * 1000)],
      [20, 0, 0, Math.round((Math.PI - 0.2) * 1000)],
    ],
  };
  const rMid = sampleGhostPose(reverse, 0.05);
  assert.ok(Math.abs(rMid.x - 1.0) < 1e-9);
  assert.ok(Math.abs(Math.abs(rMid.yaw) - Math.PI) < 0.002);
});

test('sampleGhostPose returns null for invalid input, negative time, or past end', () => {
  assert.equal(sampleGhostPose(null, 0), null);
  assert.equal(sampleGhostPose({ hz: 10, frames: [] }, 0), null);
  assert.equal(sampleGhostPose({ hz: 10, frames: [[0, 0, 0, 0]] }, 0), null);

  const ghostData = {
    hz: 10,
    frames: [
      [0, 0, 0, 0],
      [10, 0, 0, 0],
      [20, 0, 0, 0],
    ],
  };
  assert.equal(sampleGhostPose(ghostData, -0.01), null);
  assert.equal(sampleGhostPose(ghostData, Number.NaN), null);
  assert.equal(sampleGhostPose(ghostData, Number.POSITIVE_INFINITY), null);
  assert.ok(sampleGhostPose(ghostData, 0) !== null);
  assert.ok(sampleGhostPose(ghostData, 0.19) !== null);
  assert.equal(sampleGhostPose(ghostData, 0.2), null);
  assert.equal(sampleGhostPose(ghostData, 1.0), null);
});

test('trimGhostStorage caps entries at maxEntries and always keeps keepKey', () => {
  assert.equal(trimGhostStorage(null, 'a', 2), null);

  const map = {};
  for (let i = 1; i <= 15; i += 1) {
    map[`k${i}`] = { hz: 10, frames: [[i, 0, 0, 0]] };
  }

  // Default maxEntries = 12, keepKey is the very first key so it must survive
  const result = trimGhostStorage(map, 'k1');
  assert.equal(result, map);
  assert.equal(Object.keys(map).length, 12);
  assert.equal('k1' in map, true);
  assert.equal('k2' in map, false);
  assert.equal('k3' in map, false);
  assert.equal('k4' in map, false);
  assert.equal('k5' in map, true);

  // Custom maxEntries
  trimGhostStorage(map, 'k1', 2);
  assert.equal(Object.keys(map).length, 2);
  assert.equal('k1' in map, true);
  assert.equal('k15' in map, true);
});
