// Palette and placement helper shared by the Old Dhaka map's files.
export { DARK } from "./build.js";

export const plaster = [
    [0.78, 0.66, 0.42],
    [0.7, 0.44, 0.34],
    [0.47, 0.62, 0.58],
    [0.76, 0.71, 0.6],
    [0.62, 0.36, 0.3],
    [0.5, 0.58, 0.68],
  ],
  signs = [
    [0.8, 0.16, 0.14],
    [0.08, 0.42, 0.3],
    [0.9, 0.68, 0.12],
    [0.12, 0.3, 0.62],
  ],
  green = [0.05, 0.42, 0.25],
  red = [0.82, 0.12, 0.16],
  pink = [0.85, 0.42, 0.42],
  cream = [0.9, 0.86, 0.74],
  timber = [0.42, 0.28, 0.18],
  glass = [0.14, 0.19, 0.2],
  jute = [0.68, 0.56, 0.36];

// Build a prop at (x, z) and its twin turned half a circle about the map centre. `k` is 0 for
// the north copy and 1 for the south one, so the two can be painted differently. `put` places
// one shape by its offset from the prop's centre; `look` may set `shape` (see shapes.js),
// `angle` and `pitch` in radians, and `hidden` for a solid that only collides. Collision
// always uses the unrotated bounding box, so rotate decoration, never a solid.
export function twice(a, x, z, make) {
  for (const [k, s] of [1, -1].entries())
    make((dx, y, dz, w, h, d, color, solid = true, look = {}) => {
      const b = a.box(s * (x + dx), y, s * (z + dz), w, h, d, color, solid);
      Object.assign(b, look, { angle: (look.angle || 0) + (k ? Math.PI : 0) });
      return b;
    }, k);
}
