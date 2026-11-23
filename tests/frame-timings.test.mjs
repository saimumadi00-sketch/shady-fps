// Frame-time instrumentation: GPU preference, rolling averages and timer-query handling.
import test from "node:test";
import assert from "node:assert/strict";
import { gpuPreference, FrameTimings, GpuTimer } from "../src/frame-timings.js";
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
// A WebGL 2 stand-in whose queries finish when `ready` holds and report `ns` elapsed.
function fakeGl({ supported = true, ready = () => true, ns = 5_000_000, disjoint = false } = {}) {
  const ext = { TIME_ELAPSED_EXT: 1, GPU_DISJOINT_EXT: 2 };
  const gl = {
    QUERY_RESULT_AVAILABLE: 3,
    QUERY_RESULT: 4,
    created: 0,
    getExtension: (name) => (supported && name === "EXT_disjoint_timer_query_webgl2" ? ext : null),
    createQuery: () => ({ id: ++gl.created }),
    beginQuery() {},
    endQuery() {},
    deleteQuery() {},
    getParameter: (p) => (p === ext.GPU_DISJOINT_EXT ? disjoint : 0),
    getQueryParameter: (q, p) => (p === gl.QUERY_RESULT_AVAILABLE ? ready(q) : ns),
  };
  return gl;
}
test("unsupported browser: GpuTimer is a no-op", () => {
  const t = new GpuTimer(fakeGl({ supported: false }));
  assert.equal(t.supported, false);
  t.begin();
  t.end();
  t.poll(() => assert.fail("no result expected"));
});
test("reports elapsed nanoseconds as milliseconds", () => {
  const t = new GpuTimer(fakeGl());
  const got = [];
  t.begin();
  t.end();
  t.poll((ms) => got.push(ms));
  assert.deepEqual(got, [5]);
});
test("drops results when the GPU reports a disjoint event", () => {
  const gl = fakeGl({ disjoint: true });
  const t = new GpuTimer(gl);
  for (let i = 0; i < 6; i++) {
    t.begin();
    t.end();
    t.poll(() => assert.fail("disjoint result must be dropped"));
  }
  assert.equal(gl.created, 1, "the query is recycled");
});
test("never has more than 4 queries in flight", () => {
  const gl = fakeGl({ ready: () => false });
  const t = new GpuTimer(gl);
  for (let i = 0; i < 10; i++) {
    t.begin();
    t.end();
    t.poll(() => assert.fail("nothing is ready"));
  }
  assert.ok(gl.created <= 4, `created ${gl.created}`);
});
test("a disjoint event also drops results still in flight", () => {
  let ready = false,
    disjointOnce = true;
  const gl = fakeGl({ ready: () => ready });
  gl.getParameter = () => {
    const d = disjointOnce;
    disjointOnce = false; // reading the flag clears it, as in WebGL
    return d;
  };
  const t = new GpuTimer(gl);
  t.begin();
  t.end();
  t.poll(() => assert.fail("in-flight result must be dropped"));
  ready = true;
  t.poll(() => assert.fail("in-flight result must be dropped"));
});
