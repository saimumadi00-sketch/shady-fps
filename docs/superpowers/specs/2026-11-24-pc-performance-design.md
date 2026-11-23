# PC performance: measure, then fix

## Intent
The game runs poorly on low-to-mid-range PCs. The user first asked for a C++ rewrite to fix this; we chose to measure the current browser game on real hardware and fix what is actually slow. A rewrite is reconsidered only if measurements show the browser itself is the ceiling.

## Goals
- Use the dedicated GPU when the machine has one.
- Show, in the existing debug line, where each frame's time goes: CPU (game update vs. render submission) and GPU.
- Find the top costs on the user's PC and fix them until a match holds a steady frame rate. *Proposed target (our call): 60 fps at Medium quality on the user's PC. Fixes are chosen from what the measurements show.*

## Non-goals
- No C++ rewrite, no desktop wrapper (`.exe`).
- No new graphics features or visual redesign.

## Anti-goals
- Breaking phone play. Every fix must keep touch parity (PRODUCT.md), and phones keep running on battery-friendly settings.
- Making the game look noticeably worse just to hit the number. Lower quality presets may cut more, but High and Medium should not visibly regress.

## Constraints
- The renderer is raw WebGL 2 with instanced boxes and dynamic resolution (`src/renderer.js`, `src/settings.js`). Work inside it.
- The existing debug line (`src/hud.js:290`, `?debug=1`) already shows fps, resolution scale and draw calls. Extend it; don't add a second overlay.
- The existing tests (`npm test`, `npm run test:browser`) must keep passing.

## Approaches considered
1. **Measure, then fix the current game** (chosen): days of work, keeps phone play and zero install, and yields evidence.
2. Wrap as a Windows `.exe` (Electron/Tauri/WebView2): a desktop app, but the game code runs at the same speed.
3. Rewrite in C++ (SDL+OpenGL or raylib): months, drops phone play, and only pays off if the browser is proven to be the bottleneck.

## Decided
- Step 1: `powerPreference` changes from `"low-power"` to `"high-performance"` on desktop. *Our call: phones/touch devices keep `"low-power"`.*
- Step 2: frame-time breakdown in the debug line: update ms, render-submit ms, GPU ms (via `EXT_disjoint_timer_query_webgl2` when the browser exposes it; shown as "n/a" otherwise).
- Step 3: the user plays a match on each map with `?debug=1` and reports the numbers (or a screenshot of the debug line). Fixes target the biggest measured cost.

## Left to the builder
- How to sample and average the timings (keep it cheap; no per-frame allocation).
- The specific fixes in step 3, chosen from the data.
