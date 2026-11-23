// Frame-time instrumentation: GPU preference, rolling averages and timer-query handling.
import test from "node:test";
import assert from "node:assert/strict";
import { gpuPreference } from "../src/frame-timings.js";
test("desktop asks for the dedicated GPU, touch keeps low power", () => {
  assert.equal(gpuPreference(false), "high-performance");
  assert.equal(gpuPreference(true), "low-power");
});
