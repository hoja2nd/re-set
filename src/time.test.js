import test from 'node:test';
import assert from 'node:assert/strict';
import { isTargetMinute, minuteDigit, restProgress, targetFromTime } from './time.js';

test('only the ones digit of the local minute is displayed', () => {
  assert.equal(minuteDigit(new Date(2026, 9, 2, 17, 43)), 3);
  assert.equal(minuteDigit(new Date(2026, 9, 2, 17, 50)), 0);
});

test('target uses the full time and crosses hour boundaries', () => {
  assert.equal(targetFromTime(new Date(2026, 9, 2, 17, 43), 4).digit, 7);
  assert.equal(targetFromTime(new Date(2026, 9, 2, 17, 48), 4).digit, 2);
  assert.equal(targetFromTime(new Date(2026, 9, 2, 17, 59), 4).digit, 3);
});

test('match is only signaled in the intended minute and only once', () => {
  const target = targetFromTime(new Date(2026, 9, 2, 17, 43, 20), 4);
  assert.equal(isTargetMinute(new Date(2026, 9, 2, 17, 46, 59), target), false);
  assert.equal(isTargetMinute(new Date(2026, 9, 2, 17, 47, 0), target), true);
  target.signaled = true;
  assert.equal(isTargetMinute(new Date(2026, 9, 2, 17, 47, 20), target), false);
  assert.equal(isTargetMinute(new Date(2026, 9, 2, 17, 57, 0), target), false);
});

test('color progress moves within a minute and reaches the goal at the matching minute', () => {
  const started = new Date(2026, 9, 2, 17, 43, 20);
  const target = targetFromTime(started, 4);
  assert.equal(restProgress(new Date(started.getTime() - 1000), target), 0);
  assert.equal(restProgress(new Date(2026, 9, 2, 17, 45, 10), target), 0.5);
  assert.ok(restProgress(new Date(2026, 9, 2, 17, 45, 11), target) > 0.5);
  assert.equal(restProgress(new Date(target.minuteStart), target), 1);
  assert.equal(restProgress(new Date(target.minuteStart + 60_000), target), 1);
});

test('short presets change color faster and saved sessions preserve progress', () => {
  const started = new Date(2026, 9, 2, 17, 43);
  const later = new Date(started.getTime() + 30_000);
  assert.equal(restProgress(later, targetFromTime(started, 1)), 0.5);
  const longer = targetFromTime(started, 4);
  assert.equal(restProgress(later, longer), 0.125);
  assert.equal(restProgress(later, JSON.parse(JSON.stringify(longer))), 0.125);
});
