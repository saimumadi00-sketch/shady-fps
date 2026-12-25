// Shared helpers for the point-symmetric box maps in this folder.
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
// Five spawns per team on x = -edge (Cyan) and x = +edge (Ember), with a painted pad.
export function spawnColumns(a, edge, rows, padLength) {
  for (let t = 0; t < 2; t++) {
    const x = t ? edge : -edge;
    a.box(x, 0.006, 0, 3, 0.025, padLength, TEAM_COLORS[t], false);
    // Ember mirrors Cyan through the centre, so its rows are negated.
    for (const z of rows) a.spawns[t].push({ x, z: t ? -z || 0 : z });
  }
}
