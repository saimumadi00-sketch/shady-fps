// Everything standing in or strung over Old Dhaka's bazaar, galis and back lanes. The vehicles,
// stalls and cargo are shared with the other Dhaka maps.
import { letter } from "./bangla-signs.js";
import {
  signs,
  green,
  red,
  pink,
  cream,
  timber,
  glass,
  jute,
  DARK,
  twice,
} from "./dhaka-kit.js";

const [scarlet, , yellow, blue] = signs,
  sky = [0.36, 0.66, 0.78],
  mint = [0.24, 0.66, 0.5],
  orange = [0.94, 0.48, 0.12],
  magenta = [0.82, 0.2, 0.48],
  steel = [0.62, 0.65, 0.66],
  tyre = [0.1, 0.12, 0.13],
  wood = [0.62, 0.43, 0.26],
  water = [0.46, 0.55, 0.6];

const Q = Math.PI / 2;
// Looks for flat parts: discs whose axis lies along Z or X, and pennants hanging point down
// that are thin along X or Z.
const discZ = { shape: "cylinder", pitch: Q },
  discX = { shape: "cylinder", pitch: Q, angle: Q },
  pennantX = { shape: "gable", pitch: Math.PI },
  pennantZ = { shape: "gable", pitch: Math.PI, angle: Q },
  round = { shape: "cylinder" },
  bevel = { shape: "bevel" },
  dome = { shape: "dome" },
  taper = { shape: "taper" };

// A bar from one point to another. For a run along X, `w` is its width across Z.
export function bar(put, [x, y, z], [x2, y2, z2], w, h, color, shape = "box") {
  const length = Math.hypot(x2 - x, y2 - y, z2 - z);
  put((x + x2) / 2, (y + y2) / 2, (z + z2) / 2, w, h, length, color, false, {
    shape,
    angle: Math.atan2(x2 - x, z2 - z),
    pitch: Math.asin((y - y2) / length),
  });
}
// Bars through a list of points, cycling through the colours.
export function strip(put, points, w, h, ...colors) {
  for (let i = 1; i < points.length; i++)
    bar(put, points[i - 1], points[i], w, h, colors[(i - 1) % colors.length]);
}
// Points along a cable that hangs `sag` below the straight line between its ends.
export const hang = (from, to, sag, steps) =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    return from.map(
      (v, axis) =>
        v + (to[axis] - v) * t - (axis === 1 ? sag * 4 * t * (1 - t) : 0),
    );
  });
// A thin triangle in the X-Y plane from the middle of its base to its tip.
function triangle(put, [x, y], [tx, ty], z, base, thickness, color) {
  put(
    (x + tx) / 2,
    (y + ty) / 2,
    z,
    thickness,
    Math.hypot(tx - x, ty - y),
    base,
    color,
    false,
    { shape: "gable", angle: Q, pitch: Math.atan2(tx - x, ty - y) },
  );
}
// Bicycle wheel for a vehicle that faces X. `behind` is the colour of the panel it stands
// against: a disc of it then looks like the gaps between spokes with fewer boxes.
function spokedWheel(put, x, z, r, behind) {
  const sides = 10;
  if (behind) {
    put(x, r, z, 2 * r, 0.05, 2 * r, tyre, false, discZ);
    put(x, r, z, 2 * r - 0.12, 0.08, 2 * r - 0.12, behind, false, discZ);
  }
  for (let i = 0; i < sides && !behind; i++) {
    const t = (i / sides) * Math.PI * 2;
    put(
      x + Math.sin(t) * (r - 0.03),
      r + Math.cos(t) * (r - 0.03),
      z,
      0.06,
      0.06,
      2 * r * Math.tan(Math.PI / sides),
      tyre,
      false,
      { angle: Q, pitch: t },
    );
  }
  for (let i = 0; i < 3; i++)
    put(x, r, z, behind ? 0.11 : 0.025, 2 * r - 0.08, 0.025, steel, false, {
      angle: Q,
      pitch: (i * Math.PI) / 3,
    });
  put(x, r, z, 0.13, 0.15, 0.13, yellow, false, discZ);
}
function tyreWheel(put, x, z, r, width, hub) {
  put(x, r, z, 2 * r, width, 2 * r, tyre, false, discZ);
  put(x, r, z, 1.1 * r, width + 0.05, 1.1 * r, hub, false, discZ);
}

// Cycle rickshaw: the seat box stops shots; hood, frame and wheels are only for show.

export function rickshaw(a, x, z) {
  twice(a, x, z, (put, k) => {
    const paint = k ? blue : scarlet,
      accent = k ? magenta : mint;
    put(-0.35, 0.65, 0, 1.3, 1, 1.1, paint);
    put(-0.35, 1.15, 0, 1.36, 0.06, 1.16, yellow, false);
    put(-0.2, 1.22, 0, 0.9, 0.12, 0.96, accent, false, bevel);
    bar(put, [-0.72, 1.2, 0], [-0.86, 1.62, 0], 0.96, 0.1, accent);
    // Painted sides and tail board.
    for (const s of [-1, 1]) {
      put(-0.35, 1.01, s * 0.56, 1.22, 0.17, 0.04, cream, false);
      for (const [i, c] of [orange, magenta, green].entries())
        put(-0.75 + i * 0.4, 1.01, s * 0.57, 0.06, 0.1, 0.1, c, false, {
          angle: Q,
          pitch: Q / 2,
        });
      spokedWheel(put, -0.35, s * 0.68, 0.42, paint);
      strip(
        put,
        [-68, -23, 23, 68].map((deg) => {
          const t = (deg * Math.PI) / 180;
          return [
            -0.35 + Math.sin(t) * 0.52,
            0.42 + Math.cos(t) * 0.52,
            s * 0.67,
          ];
        }),
        0.16,
        0.03,
        orange,
      );
    }

    put(-1.02, 0.68, 0, 0.06, 0.7, 0.9, sky, false);
    put(-1.05, 0.74, 0, 0.36, 0.04, 0.36, orange, false, discX);
    for (const [i, c] of [green, mint].entries())
      put(
        -1.06 - (i % 2) * 0.02,
        0.48,
        -0.17 + i * 0.34,
        0.03,
        0.26 - (i % 2) * 0.08,
        0.5,
        c,
        false,
        { shape: "gable" },
      );
    // Folding hood: slabs over the seat and a fan of cloth closing the back of each side.
    const arch = [
      [-1, 1.18],
      [-1.12, 1.52],
      [-1.02, 1.86],
      [-0.74, 2.08],
      [-0.36, 2.16],
      [0.02, 2.08],
    ];
    strip(
      put,
      arch.map(([hx, hy]) => [hx, hy, 0]),
      1.2,
      0.05,
      paint,
      yellow,
      paint,
      accent,
      paint,
    );
    for (const s of [-1, 1]) {
      for (const [i, c] of [paint, yellow, paint, accent].entries()) {
        const [p, q] = [arch[i], arch[i + 1]];
        triangle(
          put,
          // Pulled in a little so the corners stay under the hood slabs.
          [(p[0] + q[0]) * 0.46 - 0.04, (p[1] + q[1]) * 0.46 + 0.094],
          [-0.5, 1.18],
          s * 0.57,
          Math.hypot(q[0] - p[0], q[1] - p[1]) * 0.88,
          0.03,
          c,
        );
      }
      bar(
        put,
        [-0.48, 1.18, s * 0.58],
        [0.02, 2.06, s * 0.58],
        0.03,
        0.03,
        steel,
      );
    }
    for (let i = 0; i < 5; i++)
      put(
        0.03,
        1.99,
        -0.464 + i * 0.232,
        0.02,
        0.16,
        0.232,
        [yellow, magenta][i % 2],
        false,
        pennantX,
      );
    // Bicycle front end.
    spokedWheel(put, 1.45, 0, 0.42);

    bar(put, [0.3, 0.5, 0], [0.75, 0.42, 0], 0.05, 0.16, yellow);
    bar(put, [0.3, 0.86, 0], [1.2, 0.94, 0], 0.05, 0.05, paint);
    bar(put, [0.75, 0.42, 0], [1.22, 0.86, 0], 0.05, 0.05, paint);
    bar(put, [0.75, 0.42, 0], [0.62, 1.02, 0], 0.05, 0.05, paint);
    bar(put, [1.18, 1.14, 0], [1.45, 0.42, 0], 0.12, 0.05, steel);
    put(0.6, 1.05, 0, 0.32, 0.09, 0.2, tyre, false, bevel);
    for (const s of [-1, 1]) {
      bar(put, [1.2, 1.12, s * 0.03], [1, 1.24, s * 0.34], 0.045, 0.045, steel);

      put(0.75 + s * 0.14, 0.42, s * 0.12, 0.12, 0.03, 0.14, tyre, false);
    }
    strip(
      put,
      [
        [1.2, 0.86, 0],
        [1.45, 0.93, 0],
        [1.7, 0.86, 0],
      ],
      0.12,
      0.03,
      orange,
    );
    put(1.3, 1.08, 0, 0.13, 0.1, 0.13, yellow, false, discX);
  });
}

// CNG auto-rickshaw: tall enough to hide behind.

export function cng(a, x, z) {
  twice(a, x, z, (put) => {
    const body = [0.08, 0.5, 0.27],
      shade = [0.05, 0.36, 0.2];
    put(0, 1, 0, 2.6, 1.5, 1.4, body, true, { hidden: true });
    put(-0.05, 0.59, 0, 2.5, 0.68, 1.4, body, false);
    put(-0.05, 0.98, 0, 2.52, 0.06, 1.44, yellow, false);
    put(-0.12, 1.36, 0, 2.2, 0.72, 1.3, glass, false);
    put(-1.18, 1.36, 0, 0.2, 0.72, 1.4, body, false);
    put(-1.29, 1.42, 0, 0.03, 0.34, 0.8, glass, false);
    // Sloping windscreen between two green posts.
    bar(put, [1.22, 0.98, 0], [1, 1.72, 0], 1.24, 0.05, sky);

    for (const s of [-1, 1]) {
      bar(put, [1.24, 0.98, s * 0.65], [1.02, 1.74, s * 0.65], 0.1, 0.1, body);
      put(-0.02, 1.36, s * 0.67, 0.1, 0.72, 0.06, body, false);
      put(0, 1.3, s * 0.67, 2.1, 0.03, 0.03, body, false);

      put(0.1, 0.62, s * 0.7, 1.1, 0.48, 0.04, shade, false);

      put(-1.31, 0.62, s * 0.52, 0.04, 0.2, 0.16, red, false);

      put(1.16, 1.36, s * 0.79, 0.04, 0.16, 0.2, DARK, false);
      tyreWheel(put, -0.8, s * 0.65, 0.29, 0.16, steel);
    }
    put(-0.08, 1.75, 0, 2.36, 0.08, 1.46, shade, false);
    put(-0.1, 1.84, 0, 2.24, 0.18, 1.3, body, false, bevel);
    // Nose, lamp and front mudguard.
    put(1.24, 0.66, 0, 0.14, 0.5, 0.7, shade, false, bevel);
    put(1.31, 0.74, 0, 0.3, 0.08, 0.3, cream, false, discX);
    put(1.3, 0.74, 0, 0.38, 0.05, 0.38, DARK, false, discX);
    tyreWheel(put, 1.12, 0, 0.29, 0.15, steel);
    strip(
      put,
      [
        [1.18, 0.66, 0],
        [1.4, 0.56, 0],
        [1.5, 0.36, 0],
      ],
      0.24,
      0.04,
      yellow,
    );
  });
}

// Tea stalls break the long view down the street; the tarpaulin roof is decoration.

export function teaStall(a, x, z) {
  twice(a, x, z, (put, k) => {
    const cloth = k ? blue : scarlet;
    put(0, 1.1, 0, 2.6, 2.2, 1.8, timber, true, { hidden: true });
    put(0, 0.48, 0, 2.56, 0.96, 1.76, wood, false);
    put(0, 1.58, 0, 2.5, 1.24, 1.5, timber, false);
    for (const x of [-1.25, 1.25]) {
      put(x, 1.1, 0, 0.1, 2.2, 1.8, wood, false);
      put(x * 1.045, 1.5, 0, 0.04, 0.9, 1.3, k ? yellow : mint, false);
      letter("tea", 0, 1.5, 1.1, 0.62, (z, y, w, h) =>
        put(x * 1.06, y, -Math.sign(x) * z, 0.04, h, w, cloth, false),
      );
    }
    for (let i = 0; i < 5; i++)
      put(
        -1.4 + i * 0.7,
        2.5,
        0,
        0.7,
        0.56,
        2.9,
        i % 2 ? cream : cloth,
        false,
        { shape: "gable" },
      );
    for (const s of [-1, 1]) {
      for (const t of [-1, 1])
        put(s * 1.6, 1.14, t * 1.32, 0.07, 2.28, 0.07, DARK, false, round);
      for (let i = 0; i < 5; i++)
        put(
          -1.4 + i * 0.7,
          2.11,
          s * 1.44,
          0.02,
          0.24,
          0.7,
          i % 2 ? cream : cloth,
          false,
          pennantZ,
        );
      put(0, 0.99, s * 0.98, 2.7, 0.07, 0.46, cream, false);
      put(0, 1.58, s * 0.83, 2.4, 0.05, 0.2, wood, false);
      for (const [i, c] of [mint, yellow, magenta].entries())
        put(-0.8 + i * 0.8, 0.5, s * 0.89, 0.62, 0.56, 0.04, c, false);
      // Bench drawn up to the counter.
      put(0, 0.46, s * 1.16, 1.9, 0.05, 0.28, timber, false);
      for (const x of [-0.8, 0.8])
        put(x, 0.22, s * 1.16, 0.06, 0.44, 0.24, timber, false);
      // Kettle on its stove.
      put(-0.85, 1.09, s * 0.98, 0.34, 0.13, 0.34, DARK, false, round);
      put(-0.85, 1.27, s * 0.98, 0.32, 0.24, 0.32, steel, false, dome);

      bar(
        put,
        [-0.72, 1.2, s * 0.98],
        [-0.56, 1.36, s * 0.98],
        0.05,
        0.05,
        steel,
      );
      // Biscuit jars, stacked cups and a row of tins on the shelf.
      for (const [i, c] of [orange, pink].entries()) {
        const x = -0.3 + i * 0.3;
        put(x, 1.17, s * 0.98, 0.2, 0.28, 0.2, c, false, round);
        put(x, 1.34, s * 0.98, 0.16, 0.06, 0.16, scarlet, false, round);
      }
      for (const [x, y] of [
        [0.64, 1.08],
        [0.78, 1.08],
        [0.71, 1.18],
      ])
        put(x, y, s * 1, 0.11, 0.1, 0.11, sky, false, taper);
      for (const [i, c] of [yellow, scarlet, sky].entries())
        put(
          -0.7 + i * 0.7,
          1.74,
          s * 0.83,
          0.24,
          0.26,
          0.14,
          c,
          false,
          i % 2 ? round : {},
        );
    }
  });
}

// Decorated truck: slatted timber bed, painted cab and a crown board.

export function truck(a, x, z) {
  twice(a, x, z, (put, k) => {
    const paint = k ? green : blue;
    put(-0.6, 1.3, 0, 3, 1.8, 2, wood, true, { hidden: true });
    put(1.6, 1.15, 0, 1.4, 1.5, 1.9, yellow, true, { hidden: true });
    put(-0.6, 1.28, 0, 2.9, 1.72, 1.86, timber, false);
    for (const [i, y] of [0.53, 0.9, 1.27, 1.64, 2.05].entries())
      put(
        -0.6,
        y,
        0,
        2.96,
        i === 4 ? 0.3 : 0.28,
        1.95,
        [paint, yellow, wood, scarlet, yellow][i],
        false,
      );
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++)
        put(-2.02 + i * 0.947, 1.3, s * 0.99, 0.1, 1.8, 0.05, paint, false);
      for (let i = 0; i < 3; i++) {
        put(
          -1.547 + i * 0.947,
          1.24,
          s * 0.98,
          0.56,
          0.05,
          0.56,
          cream,
          false,
          discZ,
        );
        put(
          -1.547 + i * 0.947,
          1.24,
          s * 1,
          0.05,
          0.28,
          0.28,
          i % 2 ? magenta : orange,
          false,
          { angle: Q, pitch: Q / 2 },
        );
      }
      for (const x of [-1.4, 1.55])
        tyreWheel(put, x, s * 0.9, 0.42, 0.28, scarlet);
      // Cab door, window and mirror.
      put(1.5, 1.52, s * 0.95, 0.66, 0.42, 0.04, glass, false);
      put(1.5, 1.05, s * 0.95, 0.8, 0.3, 0.04, sky, false);

      put(2.16, 1.52, s * 1.04, 0.05, 0.3, 0.2, DARK, false);
      put(2.31, 0.78, s * 0.68, 0.28, 0.08, 0.28, cream, false, discX);
      put(2.3, 0.78, s * 0.68, 0.36, 0.05, 0.36, scarlet, false, discX);
    }
    put(1.6, 0.8, 0, 1.4, 0.8, 1.9, yellow, false);
    put(1.5, 1.52, 0, 1.18, 0.7, 1.88, yellow, false);
    put(1.6, 1.22, 0, 1.44, 0.08, 1.94, scarlet, false);
    bar(put, [2.29, 1.24, 0], [2.1, 1.84, 0], 1.6, 0.05, sky);

    for (const s of [-1, 1])
      bar(
        put,
        [2.25, 1.24, s * 0.87],
        [2.06, 1.86, s * 0.87],
        0.14,
        0.12,
        yellow,
      );
    put(1.55, 1.9, 0, 1.36, 0.1, 1.94, paint, false);
    bar(put, [2.2, 1.92, 0], [2.42, 1.8, 0], 1.8, 0.04, scarlet);
    put(2.3, 0.86, 0, 0.05, 0.4, 0.8, DARK, false);
    for (const y of [0.78, 0.94])
      put(2.33, y, 0, 0.04, 0.05, 0.76, steel, false);
    put(2.34, 0.48, 0, 0.12, 0.2, 1.96, scarlet, false);

    // What every truck here carries: "all Bangladesh, 5 tonnes".
    for (const s of [-1, 1])
      letter("truck", 0, 2.05, 2.8, 0.27, (x, y, w, h) =>
        put(-0.6 + s * x, y, s * 0.98, w, h, 0.02, scarlet, false),
      );
    // Crown board over the cab, painted with a sunrise.
    put(1, 2.24, 0, 0.06, 0.6, 1.84, paint, false);
    put(1.04, 2.24, 0, 0.05, 0.46, 1.68, cream, false);
    put(1.06, 2.2, 0, 0.32, 0.05, 0.32, orange, false, discX);
    for (const s of [-1, 1])
      put(1.07, 2.14, s * 0.48, 0.05, 0.26, 0.6, mint, false, {
        shape: "gable",
      });

    put(-2.11, 1.36, 0, 0.05, 1, 1.5, cream, false);
    put(-2.13, 1.36, 0, 0.6, 0.05, 0.6, scarlet, false, discX);
  });
}

// A stack of jute sacks filling a w x h x d box.
export function sacks(a, x, z, w, h, d) {
  twice(a, x, z, (put, k) => {
    put(0, h / 2, 0, w, h, d, jute, true, { hidden: true });
    const nx = Math.round(w / 0.65),
      nz = Math.round(d / 0.65),
      sw = w / nx,
      sd = d / nz;
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const sx = (i + 0.5) * sw - w / 2,
          sz = (j + 0.5) * sd - d / 2,
          n = i * nz + j + k,
          cloth = jute.map((c) => c * (0.9 + 0.1 * (n % 3)));
        if ((i + j) % 2) {
          // Two full sacks slumped on each other.
          put(sx, h * 0.26, sz, sw, h * 0.52, sd, cloth, false, bevel);
          put(sx, h * 0.75, sz, sw * 0.96, h * 0.5, sd * 0.96, jute, false, {
            shape: "bevel",
            angle: 0.08,
          });
          continue;
        }
        // An open sack with a rolled lip, heaped with spice, rice or lentils.
        put(sx, h * 0.44, sz, sw, h * 0.88, sd, cloth, false, bevel);
        put(sx, h * 0.87, sz, sw * 0.9, 0.09, sd * 0.9, wood, false, round);
        put(
          sx,
          h * 0.96,
          sz,
          sw * 0.76,
          0.16,
          sd * 0.76,
          [orange, cream, scarlet, yellow][n % 4],
          false,
          dome,
        );
      }
  });
}

// A slatted fruit crate, 2 m long and d deep.
export function crate(a, x, z, d) {
  twice(a, x, z, (put, k) => {
    put(0, 0.55, 0, 2, 1.1, d, timber, true, { hidden: true });
    // Slabs a little wider than the dark core read as slats on all four sides.
    put(0, 0.47, 0, 1.9, 0.94, d - 0.1, timber, false);
    for (const [i, y] of [0.12, 0.33, 0.55, 0.77, 0.98].entries())
      put(0, y, 0, 1.96, 0.16, d - 0.04, i < 2 ? wood : jute, false);
    for (const px of [-0.96, 0.96])
      for (const s of [-1, 1])
        put(px, 0.54, s * (d / 2 - 0.02), 0.1, 1.08, 0.07, wood, false);
    for (let i = 0; i < 3; i++)
      for (const s of [-1, 1])
        put(
          -0.6 + i * 0.6,
          1.1,
          s * d * 0.22,
          0.5,
          0.18,
          0.44,
          i % 2 ? (k ? mint : orange) : k ? yellow : green,
          false,
          dome,
        );
  });
}

export function street(a) {
  rickshaw(a, -12.5, -3.4);
  rickshaw(a, 4.5, -3.6);
  rickshaw(a, -19.5, -17.6);

  cng(a, -6.5, 1.8);

  teaStall(a, -17.5, -0.6);

  // Chowk centrepiece: a tiled plinth and a flag of Bangladesh.
  const chowk = (...args) => {
    const look = args[8] || {};
    return Object.assign(a.box(...args.slice(0, 8)), look);
  };
  chowk(0, 0.5, 0, 3.2, 1, 3.2, cream);
  chowk(0, 0.08, 0, 3.32, 0.16, 3.32, [0.56, 0.3, 0.24], false);
  chowk(0, 0.55, 0, 3.24, 0.56, 3.24, blue, false);
  chowk(0, 0.98, 0, 3.3, 0.1, 3.3, [0.56, 0.3, 0.24], false);
  chowk(0, 1.6, 0, 1.6, 1.2, 1.6, pink);
  chowk(0, 1.1, 0, 1.74, 0.16, 1.74, cream, false);
  chowk(0, 2.24, 0, 1.76, 0.12, 1.76, cream, false);
  chowk(0, 2.44, 0, 1.1, 0.3, 1.1, pink, false, taper);
  chowk(0, 5.1, 0, 0.1, 5.2, 0.1, steel, false, round);
  chowk(0, 7.74, 0, 0.18, 0.18, 0.18, yellow, false, { shape: "sphere" });
  for (const s of [-1, 1])
    for (const side of [0, 1]) {
      // Place a tile `u` along one of the four faces.
      const face = (u, y, out, size, color, look = {}) =>
        side
          ? chowk(s * out, y, u, 0.04, size, size, color, false, look)
          : chowk(u, y, s * out, 0.04, size, size, color, false, {
              ...look,
              angle: Q,
            });
      for (let i = 0; i < 5; i++) {
        face(-1.2 + i * 0.6, 0.55, 1.62, 0.32, i % 2 ? cream : yellow, {
          pitch: Q / 2,
        });
      }
      face(0, 1.66, 0.8, 0.7, cream);
      face(0, 1.66, 0.82, 0.4, green, { pitch: Q / 2 });
      // Marigold garland swagged under the cap.
      const swag = hang([-0.8, 2.12, 0], [0.8, 2.12, 0], 0.22, 4).map(
        ([u, y]) => (side ? [s * 0.86, y, u] : [u, y, s * 0.86]),
      );
      strip(
        (x, y, z, ...rest) => chowk(x, y, z, ...rest),
        swag,
        0.08,
        0.09,
        orange,
        yellow,
      );
    }
  chowk(1.15, 7, 0, 2.2, 1.32, 0.05, green, false);
  // Crossed bars turn the eight-sided disc into a sixteen-sided one. It sits toward the hoist.
  chowk(1.04, 7, 0, 0.88, 0.09, 0.88, red, false, discZ);
  for (let i = 0; i < 4; i++)
    chowk(1.04, 7, 0, 0.09, 0.88, 0.175, red, false, {
      angle: Q,
      pitch: ((i + 0.5) * Q) / 2,
    });

  // Jute sacks and crates. Each leaves a clear row of the 2 m bot grid.
  for (const [x, z, w, h, d] of [
    [-6, -4.3, 1.6, 1, 1.1],
    [-21.6, -4.2, 1.2, 1.1, 1.8],
    [17, -17.9, 1.8, 1, 1.4],
  ])
    sacks(a, x, z, w, h, d);
  for (const [x, z, d] of [
    [-13, 4.2, 1.2],
    [-12, -17.8, 1.6],
  ])
    crate(a, x, z, d);

  truck(a, 3.5, -14.2);

  // Electric poles along the bazaar, strung with drooping cable.
  const poles = [-20, -4.8, 10.8],
    lines = [
      [-4.2, 6.52],
      [-4.5, 6.52],
      [-4.35, 5.92],
    ];
  for (const x of poles)
    twice(a, x, -4.75, (put) => {
      put(0, 3.5, 0, 0.18, 7, 0.18, [0.5, 0.48, 0.45], true, round);
      put(0, 0.5, 0, 0.24, 1, 0.24, [0.62, 0.6, 0.56], false, round);
      put(0, 6.3, 0.05, 0.1, 0.1, 1.3, timber, false);
      put(0, 5.7, 0.2, 0.1, 0.1, 0.7, timber, false);

      for (const [z, y] of [...lines, [-5.2, 6.52]])
        put(0, y - 0.09, z + 4.75, 0.12, 0.18, 0.12, cream, false, taper);
      // Transformer can.
      put(0, 4.9, 0.3, 0.44, 0.66, 0.44, steel, false, round);

      for (const s of [-1, 1])
        put(s * 0.1, 5.3, 0.3, 0.09, 0.16, 0.09, orange, false, taper);
    });
  twice(a, 0, 0, (put) => {
    for (const [i, [z, y]] of lines.entries()) {
      const ends = [...poles, 21];
      for (let p = 1; p < ends.length; p++) {
        const span = ends[p] - ends[p - 1];
        strip(
          put,
          hang(
            [ends[p - 1], y, z],
            [ends[p], y, z],
            span * (0.03 + i * 0.012),
            span < 12 ? 3 : 4,
          ),
          0.035,
          0.035,
          tyre,
        );
      }
    }
  });

  // Festival bunting across the street and washing across the galis.
  for (const x of [-10.5, -2.5])
    twice(a, x, 0, (put) => {
      const rope = hang([0, 5.5, -5], [0, 5.5, 5], 0.6, 10);
      for (let i = 0; i < 10; i += 2)
        bar(put, rope[i], rope[i + 2], 0.025, 0.025, cream);
      for (let i = 1; i < 10; i++)
        put(
          0,
          rope[i][1] - 0.2,
          rope[i][2],
          0.02,
          0.5,
          0.56,
          [scarlet, yellow, mint, cream, blue, orange][i % 6],
          false,
          pennantX,
        );
    });
  for (const x of [-15, -3, 9])
    twice(a, x, -9, (put, k) => {
      const line = hang([-1.5, 4.5, 0], [1.5, 4.5, 0], 0.1, 2);
      strip(put, line, 0.025, 0.025, cream);
      for (const [i, [w, h]] of [
        [0.7, 0.9],
        [0.44, 0.6],
        [0.8, 1.1],
      ].entries()) {
        const color = [magenta, cream, sky, yellow, scarlet][(i + k * 2) % 5],
          px = -0.9 + i * 0.86,
          top = i % 2 ? 4.42 : 4.45;
        put(px, top - h / 2, 0, w, h, 0.03, color, false, {
          pitch: i % 2 ? 0.1 : -0.07,
        });
        // A contrasting hem, or sleeves that make a shirt of it.
        if (i % 2)
          put(px, top - 0.12, 0, w + 0.28, 0.2, 0.025, color, false, {
            pitch: 0.1,
          });
        else if (!i)
          put(px, top - h * 0.8, 0, w + 0.01, 0.1, 0.05, orange, false, {
            pitch: -0.07,
          });
      }
    });

  // Flat colour on the ground: puddles, manhole covers and dropped marigolds.
  for (const [x, z, w, d] of [
    [-9.5, 0.6, 1.5, 0.8],
    [2.5, 2.3, 1.1, 0.7],
    [-16, -15.6, 1.4, 0.7],
    [-15.1, -11, 0.8, 1.2],
  ])
    twice(a, x, z, (put) => {
      put(0, 0.022, 0, w, 0.02, d, water, false, round);
    });
  for (const [x, z] of [
    [-14.5, 1.6],
    [6.5, -0.8],
    [-8, -15.6],
  ])
    twice(a, x, z, (put) => {
      put(0, 0.02, 0, 0.8, 0.02, 0.8, [0.26, 0.27, 0.27], false, round);
      put(0, 0.035, 0, 0.62, 0.02, 0.62, [0.46, 0.46, 0.44], false, round);
    });
  // Shallow baskets of flowers by the plinth and the stalls.
  for (const [x, z] of [
    [-2.1, -1],
    [-15.6, 0.7],
  ])
    twice(a, x, z, (put, k) => {
      put(0, 0.02, 0, 0.5, 0.04, 0.5, wood, false, round);
      put(0, 0.035, 0, 0.4, 0.03, 0.4, k ? magenta : orange, false, dome);
    });
}
