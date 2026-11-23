// Frame-time instrumentation: GPU preference, rolling averages and timer-query handling.
import test from "node:test";
import assert from "node:assert/strict";
import { gpuPreference, FrameTimings } from "../src/frame-timings.js";
test("desktop asks for the dedicated GPU, touch keeps low power", () => {
  assert.equal(gpuPreference(false), "high-performance");
  assert.equal(gpuPreference(true), "low-power");
});
test("frame timings average per window and format the label", () => {
  const t = new FrameTimings();
  for (let i = 0; i < 4; i++) {
    t.add("update", 2 + i);
    t.add("render", 1);
    t.frame(0.25);
  }
  assert.deepEqual(t.averages, { update: 3.5, render: 1, gpu: null });
  assert.equal(t.label(), "cpu 3.5 ms update · 1.0 ms render · gpu n/a");
});
test("frames with no update samples average to zero, not NaN", () => {
  const t = new FrameTimings();
  for (let i = 0; i < 4; i++) {
    t.add("render", 2);
    t.frame(0.25);
  }
  assert.equal(t.averages.update, 0);
});
test("gpu average appears once a sample arrives", () => {
  const t = new FrameTimings();
  t.add("gpu", 6);
  t.add("gpu", 8);
  for (let i = 0; i < 4; i++) t.frame(0.25);
  assert.equal(t.averages.gpu, 7);
});
