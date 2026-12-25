// Old Dhaka's shop-houses and the two courtyard houses that line the bazaar.
import { letter } from "./bangla-signs.js";
import {
  plaster,
  signs,
  green,
  pink,
  cream,
  timber,
  glass,
  DARK,
  twice,
} from "./dhaka-kit.js";

const FLAT = Math.PI / 2;
const steel = [0.4, 0.45, 0.46],
  soil = [0.62, 0.32, 0.22],
  leaf = [0.2, 0.5, 0.26],
  water = [0.2, 0.42, 0.46];
export const shade = (color, k) => color.map((v) => Math.min(1, v * k));

// Decorate the wall that stands `reach` from a prop's centre and faces yaw `angle`. On it, x runs
// along the wall and `out` is how far the front of a piece sticks out of the wall.
export const wall = (put, angle, reach) => {
  const s = Math.round(Math.sin(angle)),
    c = Math.round(Math.cos(angle));
  return (x, y, out, w, h, d, color, look = {}) => {
    const depth = reach + out - (look.depth ?? d) / 2;
    const { depth: _, ...rest } = look;
    put(x * c + depth * s, y, depth * c - x * s, w, h, d, color, false, {
      ...rest,
      angle: angle + (look.angle || 0),
    });
  };
};
// A disc on a wall, flat side out.
export const disc = (on, x, y, out, size, thick, color) =>
  on(x, y, out, size, thick, size, color, {
    shape: "cylinder",
    pitch: FLAT,
    depth: thick,
  });
// A round-headed panel standing on `y`; the disc's lower half is lost in the rectangle.
export const arch = (on, x, y, out, w, h, color) => {
  on(x, y + (h - w / 2) / 2, out, w, h - w / 2, 0.1, color);
  disc(on, x, y + h - w / 2, out, w, 0.1, color);
};
// Open window. Shutters and louvres are single strips passing behind the frame; upper floors,
// seen from further off, get fewer.
export const openWindow = (on, x, y, h, round, paint) => {
  const leafH = round ? h - 0.5 : h - 0.12;
  on(x, y + leafH / 2, 0.06, 1.72, leafH, 0.1, paint);
  for (const t of y < 4 ? [0.32, 0.68] : [0.5])
    on(x, y + leafH * t, 0.08, 1.64, 0.09, 0.05, shade(paint, 0.6));
  if (round) {
    arch(on, x, y, 0.11, 1.06, h, cream);
    arch(on, x, y, 0.13, 0.82, h - 0.13, glass);
  } else {
    on(x, y + h / 2, 0.11, 1.06, h, 0.1, cream);
    on(x, y + h / 2, 0.13, 0.82, h - 0.24, 0.1, glass);
    on(x, y + h + 0.08, 0.42, 1.5, 0.07, 0.5, cream, { pitch: 0.25 });
  }
};
// Closed shutters for the quiet walls.
const shutWindow = (on, x, y, h, paint) => {
  on(x, y + h / 2, 0.07, 1.06, h, 0.1, paint);
  if (y < 4) on(x, y + h / 2, 0.09, 0.05, h, 0.05, shade(paint, 0.5));
};
const balcony = (on, y, w, color, sides) => {
  on(0, y, 0.8, w, 0.12, 0.84, cream);
  on(0, y + 0.86, 0.78, w, 0.08, 0.08, color);
  const n = Math.round(w / (sides ? 0.55 : 0.9));
  for (let i = 0; i <= n; i++)
    on((i / n - 0.5) * (w - 0.08), y + 0.44, 0.76, 0.05, 0.78, 0.05, color);
  for (const s of [-1, 1]) {
    on(s * (w / 2 - 0.25), y - 0.24, 0.5, 0.18, 0.4, 0.5, cream, {
      shape: "taper",
      pitch: Math.PI,
    });
    if (sides) on(s * (w / 2 - 0.02), y + 0.44, 0.78, 0.05, 0.78, 0.76, color);
  }
};
const pot = (on, x, y, out) => {
  on(x, y + 0.14, out, 0.3, 0.28, 0.3, soil, {
    shape: "taper",
    pitch: Math.PI,
  });
  on(x, y + 0.5, out + 0.08, 0.46, 0.5, 0.46, leaf, { shape: "rock" });
};
// Shuttered shops under one striped awning, with a signboard above.
const shopfront = (on, w, seed) => {
  const paint = signs[seed % 4],
    metal = [steel, [0.24, 0.36, 0.34], [0.3, 0.34, 0.44]][seed % 3];
  on(0, 1.2, 0.08, w - 0.5, 2.4, 0.1, metal);
  for (const y of [0.8, 1.6])
    on(0, y, 0.1, w - 0.5, 0.05, 0.05, shade(metal, 0.7));
  for (const s of [-1, 0, 1])
    on(s * (w / 2 - 0.17), 1.35, 0.15, 0.34, 2.7, 0.16, cream);
  for (let i = 0; i < 5; i++)
    on(
      ((i - 2) * (w - 0.3)) / 5,
      2.62,
      0.84,
      (w - 0.3) / 5,
      0.06,
      0.88,
      i % 2 ? cream : paint,
      { pitch: 0.38 },
    );
  const board = signs[(seed + 1) % 4];
  on(0, 3.08, 0.2, w - 0.4, 0.56, 0.2, board);
  letter(
    ["sweets", "books", "biryani", "saree", "fuchka"][seed % 5],
    0.25,
    3.08,
    w - 1.9,
    0.42,
    (x, y, width, height) => on(x, y, 0.22, width, height, 0.1, cream),
  );
  disc(on, 1.05 - w / 2, 3.08, 0.23, 0.4, 0.1, signs[(seed + 3) % 4]);
};
// A curved gable: two flattened domes and a small round vent.
const roundedGable = (on, y, w, color) => {
  on(0, y + w * 0.23, 0.08, w, w * 0.46, 0.3, cream, { shape: "dome" });
  on(0, y + w * 0.19, 0.18, w * 0.8, w * 0.38, 0.3, color, { shape: "dome" });
  disc(on, 0, y + w * 0.16, 0.22, w * 0.2, 0.2, glass);
};
// The parapet's silhouette above roof level `y`.
const crest = (on, y, w, style, color) => {
  const back = { depth: 0.3 };
  if (style === 0)
    for (const [i, k] of [0.66, 0.36].entries()) {
      on(0, y + 0.2 + i * 0.5, 0.06, w * k, 0.4, 0.3, color);
      on(0, y + 0.45 + i * 0.5, 0.12, w * k + 0.16, 0.1, 0.42, cream);
    }
  else if (style === 1) {
    roundedGable(on, y, w * 0.6, color);
  } else if (style === 2) {
    // Yawed a quarter turn so the gable's triangle faces the street.
    for (const [k, out, paint] of [
      [1, 0.06, cream],
      [0.76, 0.09, color],
    ])
      on(0, y + 0.5 * k, out, 0.3, k, w * 0.7 * k, paint, {
        ...back,
        shape: "gable",
        angle: FLAT,
      });
  } else if (style === 3)
    for (let i = 0; i < 5; i++)
      on((i / 2 - 1) * (w / 2 - 0.3), y + 0.25, 0.06, 0.6, 0.5, 0.3, color, {
        shape: "taper",
      });
  else {
    on(0, y + 0.62, 0.08, w, 0.12, 0.3, cream);
    for (let i = 0; i < 6; i++)
      on((i / 2.5 - 1) * (w / 2 - 0.2), y + 0.28, 0.02, 0.18, 0.56, 0.2, cream);
  }
  if (style === 1 || style === 2)
    for (const s of [-1, 1])
      on(s * (w / 2 - 0.25), y + 0.3, 0.06, 0.36, 0.6, 0.36, cream, {
        shape: "cone",
      });
};

export function buildings(a) {
  // Plots run from the bazaar (z = -5) to the back lane (z = -13), with 3 m galis between.
  // `open` lists the sides that face a gali or a spawn; the others touch a neighbour.
  for (const [i, [x, w, h, open]] of [
    [-18.75, 4.5, 9.5, [-1, 1]],
    [0.75, 4.5, 11.5, [-1]],
    [5.25, 4.5, 8, [1]],
    [13, 5, 10, [-1]],
    [18.25, 5.5, 7, [1]],
  ].entries())
    twice(a, x, -9, (put, k) => {
      const color = plaster[(i + k * 3) % plaster.length],
        paint = [green, timber, shade(signs[3], 0.9)][(i + k) % 3],
        style = (i + k * 2) % 5,
        floors = Math.round((h - 3.3) / 2.8),
        step = (h - 3.3) / floors,
        tall = Math.min(1.9, step * 0.62),
        front = wall(put, 0, 4),
        back = wall(put, Math.PI, 4);
      put(0, h / 2, 0, w, h, 8, color);
      // Neighbours' plinths differ in depth so they never share a plane.
      const plinth = 0.08 + (i % 2) * 0.05;
      put(0, 0.4, 0, w + plinth, 0.8, 8 + plinth, shade(color, 0.62), false);
      put(0, h + 0.3, 0, w + 0.16, 0.6, 8.16, color, false);
      put(0, h, 0, w + 0.3, 0.16, 8.3, cream, false);

      shopfront(front, w, i + k * 2);
      for (let f = 0; f < floors; f++) {
        const y = 3.65 + f * step;
        put(0, 3.3 + f * step, 0, w + 0.12, 0.14, 8.12, cream, false);
        for (const s of [-1, 1]) {
          openWindow(front, (s * w) / 4, y, tall, (style + f) % 2, paint);
          shutWindow(back, (s * w) / 4, y, tall, paint);
        }
        back(0, y + tall + 0.05, 0.2, w * 0.8, 0.1, 0.22, cream);
      }
      if (i % 2 === 0) {
        balcony(front, 3.44, w - 0.5, i ? DARK : paint, true);
        pot(front, 0.1, 3.5, 0.62);
      }
      crest(front, h + 0.6, w, style, color);
      for (const s of [-1, 1])
        front(s * (w / 2 - 0.3), h - 0.24, 0.3, 0.2, 0.34, 0.3, cream, {
          shape: "taper",
          pitch: Math.PI,
        });
      arch(back, w / 4 - 0.1, 0, 0.12, 1.5, 2.6, cream);
      arch(back, w / 4 - 0.1, 0, 0.14, 1.2, 2.42, paint);

      for (const s of open) {
        const side = wall(put, s * FLAT, w / 2);
        shutWindow(side, -1, 3.65, tall, paint);
        side(-1, 3.7 + tall, 0.2, 1.4, 0.1, 0.22, cream);
        side(3.6, h / 2, 0.14, 0.12, h, 0.12, steel, { shape: "cylinder" });
      }

      // Rooftop water tank, then a stair hut or an antenna.
      const roof = h + 0.6,
        z = i % 2 ? 1.4 : -0.6;
      const tank = k ? [0.2, 0.36, 0.52] : [0.14, 0.15, 0.17];
      put(1, roof + 0.7, z, 1.4, 1.4, 1.4, tank, false, { shape: "cylinder" });
      put(1, roof + 1.6, z, 1.4, 0.4, 1.4, shade(tank, 1.4), false, {
        shape: i % 2 ? "dome" : "cone",
      });
      if (i % 2) {
        put(-0.8, roof + 1.1, -2, 2, 2.2, 2.4, shade(color, 0.85), false);
        put(-0.8, roof + 2.26, -2, 2.4, 0.12, 2.8, cream, false);
      } else {
        put(-1.2, roof + 1.6, 1, 0.06, 3.2, 0.06, DARK, false);
        for (const [y, l] of [
          [2.5, 1.3],
          [2.9, 0.8],
        ])
          put(-1.2, roof + y, 1, l, 0.05, 0.05, DARK, false);
      }
    });
  // Courtyard house: open to the sky, with a doorway to the bazaar and one to the back lane.
  twice(a, -9, -9, (put, k) => {
    const color = k ? plaster[2] : pink,
      paint = k ? timber : green;
    for (const s of [-1, 1]) {
      put(s * 4.2, 3, 0, 0.6, 6, 8, color);
      for (const t of [-1, 1]) put(s * 2.6, 3, t * 3.7, 2.6, 6, 0.6, color);
      put(0, 4.35, s * 3.7, 2.6, 3.3, 0.6, color);
      put(0, 6.1, s * 3.7, 9.2, 0.25, 0.9, cream, false);
      put(s * 4.2, 6.1, 0, 0.9, 0.25, 8.2, cream, false);
      put(s * 4.2, 0.35, 0, 0.7, 0.7, 7.96, shade(color, 0.65), false);

      const on = wall(put, s > 0 ? 0 : Math.PI, 4);
      for (const t of [-1, 1]) {
        on(t * 1.55, 3, 0.13, 0.46, 6, 0.2, cream);
        on(t * 4.32, 3, 0.13, 0.4, 6, 0.2, cream);
        // Square bars turned 45 degrees cut the doorway's corners into an arch.
        on(t * 1.3, 2.7, -0.02, 0.56, 0.56, 0.56, cream, {
          angle: FLAT,
          pitch: FLAT / 2,
        });
        arch(on, t * 2.95, 0.75, 0.12, 1.1, 1.65, cream);
        arch(on, t * 2.95, 0.87, 0.14, 0.84, 1.4, paint);
        if (s > 0) openWindow(on, t * 2.95, 3.7, 1.8, true, paint);
        else shutWindow(on, t * 2.95, 3.7, 1.6, paint);
        for (const x of s > 0 ? [0.75, 2.95] : [2.95])
          on(t * x, 5.83, 0.36, 0.2, 0.3, 0.36, cream, {
            shape: "taper",
            pitch: Math.PI,
          });
        if (s > 0)
          on(t * 4.2, 6.55, 0.1, 0.5, 0.7, 0.5, cream, { shape: "cone" });
      }
      on(0, 2.84, 0.15, 3.5, 0.24, 0.24, cream);
      if (s > 0) {
        openWindow(on, 0, 3.55, 2, true, paint);
        balcony(on, 3.36, 2.5, paint, true);
      } else shutWindow(on, 0, 3.7, 1.6, paint);
      roundedGable(on, 6.2, 2.8, color);

      // Inside: a timber gallery over blind arches.
      const inner = wall(put, -s * FLAT, -3.9);
      for (const x of [-1.8, 1.8]) {
        arch(inner, x, 0, 0.08, 1.7, 2.5, shade(color, 0.72));
      }
      balcony(inner, 3.1, 6, timber, false);
    }
    put(0, 0.01, 0, 7.6, 0.02, 6.6, [0.62, 0.42, 0.34], false);
    put(0, 0.02, 0, 5.4, 0.03, 4.6, [0.74, 0.6, 0.46], false);
    // Old well for cover, off the straight line between the doors.
    put(2.4, 0.5, 0, 1.4, 1, 1.4, [0.55, 0.5, 0.45], true, { hidden: true });
    put(2.4, 0.43, 0, 1.3, 0.86, 1.3, [0.55, 0.5, 0.45], false, {
      shape: "cylinder",
    });
    put(2.4, 0.9, 0, 1.4, 0.18, 1.4, cream, false, { shape: "cylinder" });
    put(2.4, 1, 0, 0.96, 0.02, 0.96, water, false, { shape: "cylinder" });
  });
}
