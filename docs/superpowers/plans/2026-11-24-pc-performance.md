# PC Performance (measure, then fix) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Run on the dedicated GPU on desktop and show a per-frame CPU/GPU time breakdown in the debug line, so the user can measure on their PC and we can fix the real bottleneck.

**Architecture:** One new pure module `src/frame-timings.js` holds the GPU-preference rule, a rolling frame-time averager, and a WebGL timer-query wrapper. `src/renderer.js` uses the preference and wraps its draw in the GPU timer; `src/main.js` times the update and render phases; `src/hud.js` appends the averages to the existing stats line.

**Tech Stack:** Vanilla JS ES modules, WebGL 2, `node:test`.

**Spec:** `docs/superpowers/specs/2026-11-24-pc-performance-design.md`

## Global Constraints

- Phones/touch devices keep `"low-power"`; desktop uses `"high-performance"`.
- Extend the existing stats line (`src/hud.js:290`, shown with `?debug=1` or the Show stats setting). No second overlay.
- GPU time shows `"n/a"` when `EXT_disjoint_timer_query_webgl2` is unavailable.
- No per-frame allocation in the timing code.
- `npm test` and `npm run test:browser` keep passing.

## Review Focus

- WebGL context lost then restored: old query objects are invalid; the GPU timer must be recreated in `initialize()` and must not throw.
- Disjoint GPU events (power state change, tab switch): results flagged disjoint are dropped, not shown as huge spikes.
- Browser without the timer extension (Firefox, many phones): the line reads `gpu n/a`, nothing throws.
- Paused, menu or hidden-tab frames: not counted, so averages describe match frames only.
- Online matches: the local update loop is skipped, so update time reads near 0. That is correct; it must not show `NaN`.

---

### Task 1: Use the high-performance GPU on desktop

**Files:**
- Create: `src/frame-timings.js`
- Modify: `src/renderer.js:88-93` (`getContext` options)
- Test: `tests/frame-timings.test.mjs` (new), plus add it to the `test` script in `package.json`

**Interfaces:**
- Produces: `gpuPreference(coarsePointer: boolean): "high-performance" | "low-power"`

- [ ] **Step 1: Write the failing test**

```js
import test from "node:test";
import assert from "node:assert/strict";
import { gpuPreference } from "../src/frame-timings.js";
test("desktop asks for the dedicated GPU, touch keeps low power", () => {
  assert.equal(gpuPreference(false), "high-performance");
  assert.equal(gpuPreference(true), "low-power");
});
```

- [ ] **Step 2: Run it.** `node --test tests/frame-timings.test.mjs` → FAIL, module not found.
- [ ] **Step 3: Implement `gpuPreference`** in `src/frame-timings.js`. In `renderer.js` `initialize()`, use `powerPreference: gpuPreference(matchMedia("(pointer: coarse)").matches)` (the same media query `src/input.js:21` uses for touch).
- [ ] **Step 4: Run it.** `node --test tests/frame-timings.test.mjs` → PASS. Add `tests/frame-timings.test.mjs` to the `test` script, then `npm test` → all pass.
- [ ] **Step 5: Commit** `git commit -m "Ask for the high-performance GPU on desktop"`

### Task 2: CPU frame-time breakdown in the stats line

**Files:**
- Modify: `src/frame-timings.js`, `src/main.js:533-570` (frame loop), `src/hud.js:151,288-290` (`update` and the stats line)
- Test: `tests/frame-timings.test.mjs`

**Interfaces:**
- Consumes: nothing from Task 1.
- Produces: `class FrameTimings` with `add(name: "update"|"render"|"gpu", ms: number): void`, `frame(dt: number): void` (call once per match frame), `averages: { update: number, render: number, gpu: number|null }` (refreshed once per 1 s window; `gpu` stays `null` until a GPU sample arrives), and `label(): string`, which returns `"cpu 3.2 ms update · 1.4 ms render · gpu 6.8 ms"` (one decimal place; `"gpu n/a"` when `gpu` is `null`).

- [ ] **Step 1: Write the failing tests**

```js
test("frame timings average per window and format the label", () => {
  const t = new FrameTimings();
  for (let i = 0; i < 4; i++) { t.add("update", 2 + i); t.add("render", 1); t.frame(0.25); }
  assert.deepEqual(t.averages, { update: 3.5, render: 1, gpu: null });
  assert.equal(t.label(), "cpu 3.5 ms update · 1.0 ms render · gpu n/a");
});
test("frames with no update samples average to zero, not NaN", () => {
  const t = new FrameTimings();
  for (let i = 0; i < 4; i++) { t.add("render", 2); t.frame(0.25); }
  assert.equal(t.averages.update, 0);
});
test("gpu average appears once a sample arrives", () => {
  const t = new FrameTimings();
  t.add("gpu", 6); t.add("gpu", 8);
  for (let i = 0; i < 4; i++) t.frame(0.25);
  assert.equal(t.averages.gpu, 7);
});
```

Averages are sum ÷ frame count for `update` and `render`, and sum ÷ sample count for `gpu`, because GPU results arrive late and not every frame.

- [ ] **Step 2: Run.** `node --test tests/frame-timings.test.mjs` → the new tests FAIL.
- [ ] **Step 3: Implement `FrameTimings`.** Store sums and counts in plain number fields; no arrays or objects created per frame.
- [ ] **Step 4: Wire it in.** In `main.js`, create one `timings = new FrameTimings()` next to `quality`. Inside the `game.match.state === "playing"` branch, time the fixed-step `while` loop with `performance.now()` → `timings.add("update", ms)` and call `timings.frame(raw)`. Time `renderer.render(...)` the same way, but only while playing → `timings.add("render", ms)`. Pass `timings` to `hud.update(game, quality, renderer, timings)`, and append `` · ${timings.label()}`` to the stats line before the network label.
- [ ] **Step 5: Run.** `npm test` → PASS. Then `npm run dev`, open `/arena.html?debug=1`, start a match: the stats line shows the cpu figures.
- [ ] **Step 6: Commit** `git commit -m "Show CPU update and render time in the stats line"`

### Task 3: GPU time via timer queries

**Files:**
- Modify: `src/frame-timings.js`, `src/renderer.js` (`initialize()` and `render()`), `src/main.js` (pass `timings` to the renderer)
- Test: `tests/frame-timings.test.mjs`

**Interfaces:**
- Consumes: `FrameTimings.add("gpu", ms)` from Task 2.
- Produces: `class GpuTimer` with `constructor(gl)` (gets `EXT_disjoint_timer_query_webgl2`, sets `supported: boolean`), `begin(): void`, `end(): void`, and `poll(onResult: (ms: number) => void): void`. All three are no-ops when unsupported.

- [ ] **Step 1: Write the failing tests** against a fake `gl`: an object with `getExtension`, `createQuery`, `beginQuery`, `endQuery`, `getQueryParameter`, `getParameter`, `deleteQuery`, and the constants `QUERY_RESULT_AVAILABLE` and `QUERY_RESULT`, with the extension exposing `TIME_ELAPSED_EXT` and `GPU_DISJOINT_EXT`.
  - `"unsupported browser: GpuTimer is a no-op"`: `getExtension` returns `null` → `supported === false`, and `begin/end/poll` don't throw and never call `onResult`.
  - `"reports elapsed nanoseconds as milliseconds"`: a result of `5_000_000` ns that becomes available on the next poll → `onResult(5)`.
  - `"drops results when the GPU reports a disjoint event"`: `getParameter(GPU_DISJOINT_EXT)` returns `true` → `onResult` is not called, and the query is recycled.
  - `"never has more than 4 queries in flight"`: call `begin/end` 10 times with results never available → `createQuery` is called at most 4 times, and frames beyond that are skipped, not queued.
- [ ] **Step 2: Run.** → FAIL.
- [ ] **Step 3: Implement `GpuTimer`** with a fixed pool of 4 queries, created lazily and reused, and a pending ring. `poll` checks the oldest pending queries in order, stops at the first unavailable one, and recycles each finished query.
- [ ] **Step 4: Wire it in.** In `renderer.initialize()`, set `this.gpuTimer = new GpuTimer(gl)`. This runs again on context restore, so stale queries are discarded with the old context. In `render(game, quality, time, timings)`, call `this.gpuTimer.poll((ms) => timings?.add("gpu", ms))` first, then `begin()` before the clear and `end()` after the last draw. `main.js` passes `timings` only while playing.
- [ ] **Step 5: Run.** `npm test` and `npm run test:browser` → PASS. Manually, in Chrome on desktop with `?debug=1`, the line shows a `gpu … ms` figure. Firefox shows `gpu n/a`.
- [ ] **Step 6: Commit** `git commit -m "Measure GPU frame time with timer queries"`

### Task 4: Measurement round on the user's PC

Not code. This hands off to the user.

- [ ] **Step 1:** `npm run build`, then ask the user to run `python main.py` and open `http://localhost:8080/arena.html?debug=1`. They play about a minute on each map (Yard 07, Rail Cut, Foundry, Quarry, Outpost Conquest) at Medium with auto quality off, and send a screenshot or the numbers from the stats line for each, plus their CPU and GPU model.
- [ ] **Step 2:** Record the results in the spec under a new `## Measurements` heading and commit.
- [ ] **Step 3:** Pick the biggest cost (update vs render vs gpu), and write the fix plan for it as a follow-up plan. Fixes are chosen from data, as the spec says, so they are not planned here.
