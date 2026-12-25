// Shared helpers for the point-symmetric box maps in tdm-maps.js and dhaka.js.
// TEAM_COLORS is only read when a map is built, because world.js imports the maps.
import { TEAM_COLORS } from "../world.js";

export const DARK = [0.22, 0.32, 0.32];

// Floor plus a perimeter wall; perimeter boxes are flagged so the overview leaves them out.
export function enclose(a, w, d, floor, wall, height = 4) {
  a.box(0, -0.22, 0, w, 0.4, d, floor);
  for (const s of [-1, 1]) {
    a.box(0, height / 2, (s * (d + 1)) / 2, w + 2, height, 1, wall).edge = true;
    a.box((s * (w + 1)) / 2, height / 2, 0, 1, height, d, wall).edge = true;
  }
}
// Add a box and its point-symmetric twin (one box when it sits on the centre).
export function pair(a, x, y, z, w, h, d, color, solid = true) {
  a.box(x, y, z, w, h, d, color, solid);
  if (x !== 0 || z !== 0) a.box(-x, y, -z, w, h, d, color, solid);
}
// Five spawns per team on x = -edge (Cyan) and x = +edge (Ember), with a painted pad.
export function spawnColumns(a, edge, rows, padLength) {
  for (let t = 0; t < 2; t++) {
    const x = t ? edge : -edge;
    a.box(x, 0.006, 0, 3, 0.025, padLength, TEAM_COLORS[t], false);
    // Ember mirrors Cyan through the centre, so its rows are negated.
    for (const z of rows) a.spawns[t].push({ x, z: t ? -z || 0 : z });
  }
}
// An axis-aligned wall from (x1, z1) to (x2, z2), 0.6 m thick, with a darker cap.
export function wall(a, x1, z1, x2, z2, color, height = 4) {
  const w = Math.abs(x2 - x1) || 0.6,
    d = Math.abs(z2 - z1) || 0.6,
    x = (x1 + x2) / 2,
    z = (z1 + z2) / 2;
  pair(a, x, height / 2, z, w, height, d, color);
  pair(a, x, height + 0.06, z, w + 0.1, 0.12, d + 0.1, DARK, false);
}
