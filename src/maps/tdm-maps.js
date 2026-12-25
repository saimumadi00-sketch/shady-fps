// The Team Deathmatch maps, first one first choice, built from boxes like the rest of the engine. Each map is point
// symmetric about the origin, (x, z) -> (-x, -z), so neither team gets the better half.
// Cyan (team 0) always spawns on the west (negative x) edge, Ember on the east.
// `build(arena)` adds geometry with arena.box(x, y, z, w, h, d, color, solid) and pushes five
// spawn points per team; `bounds` is the playable floor so navigation and the overview fit it.
// Shared building helpers live in build.js. Set `shape` (see shapes.js), `angle` or `pitch` on
// a returned box to draw it differently; collision always uses the unrotated bounding box.
import { TEAM_NAMES } from "../world.js";
import { DHAKA } from "./dhaka.js";
import { SADARGHAT } from "./sadarghat.js";
import { LALBAGH } from "./lalbagh.js";

export const TDM_MAPS = Object.freeze([DHAKA, SADARGHAT, LALBAGH]);

export function tdmMap(id) {
  return TDM_MAPS.find((m) => m.id === id) || TDM_MAPS[0];
}

// Top-down overview of a built TDM arena in the setup screen's map-art style.
export function tdmOverview(arena, id = "") {
  const map = tdmMap(arena.mapId),
    { w, d } = map.bounds;
  const r = (v) => Math.round(v * 100) / 100;
  let solids = "",
    crates = "";
  for (const b of arena.solids) {
    // Only ground-standing boxes: stacked upper blocks would draw as duplicate outlines.
    if (b.edge || b.y + b.h / 2 < 0.2 || b.y - b.h / 2 > 0.5 || b.w >= w)
      continue;
    const rect = `<rect x="${r(b.x - b.w / 2)}" y="${r(b.z - b.d / 2)}" width="${r(b.w)}" height="${r(b.d)}"/>`;
    if (b.y + b.h / 2 >= 2) solids += rect;
    else crates += rect;
  }
  const teams = arena.spawns
    .map((points, t) => {
      const cls = t ? "team-b" : "team-a",
        x = points[0].x,
        zs = points.map((p) => p.z),
        top = Math.min(...zs) - 1.5,
        bottom = Math.max(...zs) + 1.5;
      return `<rect class="${cls}" x="${r(x - 0.8)}" y="${r(top)}" width="1.6" height="${r(bottom - top)}" rx="0.4"/><text class="${cls}" x="${x}" y="${r(top - 1.1)}"${t ? ' text-anchor="end"' : ""}>${TEAM_NAMES[t]}</text>`;
    })
    .join("");
  // A 5 m map grid, lettered west to east and numbered north to south, like a briefing map.
  const GRID = 5;
  let grid = "",
    labels = "";
  for (let i = 0, x = -w / 2; x <= w / 2 + 1e-6; i++, x += GRID) {
    grid += `<line x1="${r(x)}" y1="${r(-d / 2)}" x2="${r(x)}" y2="${r(d / 2)}"/>`;
    if (x + GRID <= w / 2 + 1e-6)
      labels += `<text x="${r(x + GRID / 2)}" y="${r(d / 2 + 1.5)}" text-anchor="middle">${String.fromCharCode(65 + i)}</text>`;
  }
  for (let i = 0, z = -d / 2; z <= d / 2 + 1e-6; i++, z += GRID) {
    grid += `<line x1="${r(-w / 2)}" y1="${r(z)}" x2="${r(w / 2)}" y2="${r(z)}"/>`;
    if (z + GRID <= d / 2 + 1e-6)
      labels += `<text x="${r(-w / 2 - 0.7)}" y="${r(z + GRID / 2 + 0.45)}" text-anchor="end">${i + 1}</text>`;
  }
  const label = `${map.name}: ${map.summary}. ${TEAM_NAMES[0]} spawns on the west edge, ${TEAM_NAMES[1]} on the east. Grid squares are ${GRID} m.`;
  return `<svg${id ? ` id="${id}"` : ""} viewBox="${-w / 2 - 2.6} ${-d / 2 - 3} ${w + 3.6} ${d + 5.4}" role="img" aria-label="${label}"><rect class="floor" x="${-w / 2}" y="${-d / 2}" width="${w}" height="${d}"/><g class="grid">${grid}</g><g class="grid-label">${labels}</g><g class="solid">${solids}</g><g class="crate">${crates}</g>${teams}</svg>`;
}
