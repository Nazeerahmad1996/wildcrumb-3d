const { test } = require('node:test');
const assert = require('node:assert/strict');
const { damp, progress, createDemandLoop } = require('../motion.js');

function harness(onFrame) {
  let id = 0;
  const frames = new Map();
  const loop = createDemandLoop({
    requestFrame(callback) { frames.set(++id, callback); return id; },
    cancelFrame(key) { frames.delete(key); },
    onFrame
  });
  return { loop, frames, tick(time) { const [key, callback] = frames.entries().next().value; frames.delete(key); callback(time); } };
}

test('a burst of input schedules one draw and resting scenes schedule none', () => {
  let draws = 0;
  const h = harness(() => { draws++; return false; });
  for (let i=0; i<30; i++) h.loop.request();
  assert.equal(h.frames.size, 1);
  h.tick(16.7);
  assert.equal(draws, 1);
  assert.equal(h.frames.size, 0);
});

test('finite tilt settling schedules only until it reaches its target', () => {
  let draws = 0;
  const h = harness(() => ++draws < 3);
  h.loop.request();
  h.tick(16.7);h.tick(33.4);h.tick(50.1);
  assert.equal(draws, 3);
  assert.equal(h.frames.size, 0);
});

test('background visibility cancels pending work and resumes with one draw', () => {
  let draws = 0;
  const h = harness(() => { draws++; return false; });
  h.loop.request();h.loop.setActive(false);
  for (let i=0; i<20; i++) h.loop.request();
  assert.equal(h.frames.size, 0);
  assert.equal(draws, 0);
  h.loop.setActive(true);h.tick(1000);
  assert.equal(draws, 1);
  assert.equal(h.frames.size, 0);
});

test('scroll positions map immediately to clamped progress, including reverse jumps', () => {
  assert.equal(progress(900, 1000), .9);
  assert.equal(progress(100, 1000), .1);
  assert.equal(progress(-50, 1000), 0);
  assert.equal(progress(1400, 1000), 1);
  assert.equal(progress(0, 0), 0);
});

test('parallax damping covers the same distance at 60 Hz and 120 Hz', () => {
  let hz60 = 0;
  let hz120 = 0;
  for(let i=0;i<30;i++) hz60 = damp(hz60, 1, 1000/60);
  for(let i=0;i<60;i++) hz120 = damp(hz120, 1, 1000/120);
  assert.ok(Math.abs(hz60 - hz120) < 1e-12);
});

test('settled parallax snaps within tolerance and cannot overshoot', () => {
  assert.equal(damp(.9998, 1, 16.7), 1);
  assert.ok(damp(0, 1, 100) < 1);
  assert.ok(damp(1, -1, 100) > -1);
});
