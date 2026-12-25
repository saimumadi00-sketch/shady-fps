// Unit low-poly shapes for the instanced renderer. Every shape fits the cube from -0.5 to 0.5
// on each axis, so an instance's w/h/d is its bounding box whatever its shape. The world's shapes
// are flat-faced; the soldiers' are finer, with normals that blend across the faces. Vertices are
// [x, y, z, nx, ny, nz].

// Fan-triangulate convex polygons, turning each to face away from the origin.
function solid(polygons) {
  const out = [];
  for (const p of polygons)
    for (let i = 1; i < p.length - 1; i++) {
      let [a, b, c] = [p[0], p[i], p[i + 1]];
      const u = b.map((v, k) => v - a[k]),
        v = c.map((w, k) => w - a[k]);
      let n = [
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0],
      ];
      const length = Math.hypot(...n);
      if (length < 1e-9) continue;
      n = n.map((k) => k / length);
      if (n[0] * a[0] + n[1] * a[1] + n[2] * a[2] < 0) {
        n = n.map((k) => -k);
        [b, c] = [c, b];
      }
      for (const q of [a, b, c]) out.push(...q, ...n);
    }
  return new Float32Array(out);
}
// Revolve a bottom-to-top profile of [radius, y] with `sides` flats, one facing each axis.
// `wobble(side, ring)` scales a corner's radius for irregular shapes.
function lathe(profile, sides, wobble = () => 1) {
  const reach = 1 / Math.cos(Math.PI / sides);
  const rings = profile.map(([r, y], ring) =>
    Array.from({ length: sides }, (_, i) => {
      const t = ((i + 0.5) / sides) * Math.PI * 2,
        k = r * reach * wobble(i, ring);
      return [Math.cos(t) * k, y, Math.sin(t) * k];
    }),
  );
  return loft(rings);
}
// Skin a stack of rings, bottom to top, that all have the same number of corners.
function loft(rings) {
  const sides = rings[0].length,
    polygons = [rings[0], rings.at(-1)];
  for (let j = 1; j < rings.length; j++)
    for (let i = 0; i < sides; i++) {
      const n = (i + 1) % sides,
        [a, b, c, d] = [
          rings[j - 1][i],
          rings[j - 1][n],
          rings[j][n],
          rings[j][i],
        ];
      polygons.push([a, b, c], [a, c, d]);
    }
  return solid(polygons);
}
// Blend the normals of faces that meet at less than about 50 degrees, so curves shade as curves
// while rims and soles keep their edge.
function smooth(data) {
  const corners = new Map(),
    key = (i) => [0, 1, 2].map((k) => Math.round(data[i + k] * 1e4)).join(),
    out = data.slice();
  for (let i = 0; i < data.length; i += 18) {
    const [a, b, c] = [0, 6, 12].map((o) => data.subarray(i + o, i + o + 3)),
      u = b.map((v, k) => v - a[k]),
      v = c.map((w, k) => w - a[k]),
      area = Math.hypot(
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0],
      ),
      face = { n: data.subarray(i + 3, i + 6), area };
    for (const o of [0, 6, 12]) {
      const k = key(i + o);
      if (!corners.has(k)) corners.set(k, []);
      corners.get(k).push(face);
    }
  }
  for (let i = 0; i < data.length; i += 6) {
    const own = data.subarray(i + 3, i + 6),
      sum = [0, 0, 0];
    for (const { n, area } of corners.get(key(i)))
      if (n[0] * own[0] + n[1] * own[1] + n[2] * own[2] > 0.64)
        for (let k = 0; k < 3; k++) sum[k] += n[k] * area;
    const length = Math.hypot(...sum);
    for (let k = 0; k < 3; k++) out[i + 3 + k] = sum[k] / length;
  }
  return out;
}
// A smooth body facing -Z from rings of [half width, front, back, height]. `square` above 2
// flattens the front, back and sides of an oval.
const body = (rings, sides, square = 2) =>
  smooth(
    loft(
      rings.map(([w, front, back, y]) =>
        Array.from({ length: sides }, (_, i) => {
          const t = ((i + 0.5) / sides) * Math.PI * 2,
            [x, z] = [Math.cos(t), Math.sin(t)].map(
              (v) => Math.sign(v) * Math.abs(v) ** (2 / square),
            );
          return [x * w, y, z * (z < 0 ? front : back)];
        }),
      ),
    ),
  );
// A box with round edges and corners, optionally narrowing toward the top.
function rounded(radius, top = 1) {
  const flat = 0.5 - radius,
    grid = [-0.5, -flat, flat, 0.5],
    polygons = [];
  const at = (k, side, a, b) => {
    const p = [0, 0, 0];
    p[k] = side;
    p[(k + 1) % 3] = a;
    p[(k + 2) % 3] = b;
    const inner = p.map((v) => Math.max(-flat, Math.min(flat, v))),
      d = p.map((v, i) => v - inner[i]),
      r = radius / Math.hypot(...d),
      q = inner.map((v, i) => v + d[i] * r),
      width = top + (1 - top) * (0.5 - q[1]);
    return [q[0] * width, q[1], q[2] * width];
  };
  for (let k = 0; k < 3; k++)
    for (const side of [-0.5, 0.5])
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 3; j++)
          polygons.push([
            at(k, side, grid[i], grid[j]),
            at(k, side, grid[i + 1], grid[j]),
            at(k, side, grid[i + 1], grid[j + 1]),
            at(k, side, grid[i], grid[j + 1]),
          ]);
  return smooth(solid(polygons));
}
// A box whose twelve edges are cut at 45 degrees by `cut` of its size.
function chamfered(cut) {
  const o = 0.5,
    c = 0.5 - cut,
    s = [-1, 1],
    polygons = [];
  // Place (a, b, d) on axes k, k+1, k+2.
  const on = (k, a, b, d) => {
    const p = [0, 0, 0];
    p[k] = a;
    p[(k + 1) % 3] = b;
    p[(k + 2) % 3] = d;
    return p;
  };
  for (let k = 0; k < 3; k++)
    for (const i of s) {
      polygons.push(
        [
          [c, c],
          [c, -c],
          [-c, -c],
          [-c, c],
        ].map(([b, d]) => on(k, i * o, b, d)),
      );
      for (const j of s)
        polygons.push([
          on(k, c, i * o, j * c),
          on(k, -c, i * o, j * c),
          on(k, -c, i * c, j * o),
          on(k, c, i * c, j * o),
        ]);
    }
  for (const x of s)
    for (const y of s)
      for (const z of s)
        polygons.push([
          [x * o, y * c, z * c],
          [x * c, y * o, z * c],
          [x * c, y * c, z * o],
        ]);
  return solid(polygons);
}
const arc = (from, steps) =>
  Array.from({ length: steps + 1 }, (_, i) => from + ((90 - from) * i) / steps);
const rad = Math.PI / 180;

export const SHAPES = Object.freeze({
  box: lathe(
    [
      [0.5, -0.5],
      [0.5, 0.5],
    ],
    4,
  ),
  // Box with cut edges: crates, bodywork, limbs.
  bevel: chamfered(0.14),
  // Four-sided frustum, narrower at the top.
  taper: lathe(
    [
      [0.5, -0.5],
      [0.35, 0.5],
    ],
    4,
  ),
  // Eight-sided column standing on Y; pitch it by PI / 2 to lie along Z.
  cylinder: lathe(
    [
      [0.5, -0.5],
      [0.5, 0.5],
    ],
    8,
  ),
  cone: lathe(
    [
      [0.5, -0.5],
      [0, 0.5],
    ],
    8,
  ),
  // Half a sphere, flat side down.
  dome: lathe(
    arc(0, 3).map((t) => [0.5 * Math.cos(t * rad), Math.sin(t * rad) - 0.5]),
    8,
  ),
  sphere: lathe(
    arc(-90, 4).map((t) => [0.5 * Math.cos(t * rad), 0.5 * Math.sin(t * rad)]),
    8,
  ),
  // Irregular boulder or foliage clump.
  rock: lathe(
    [
      [0.34, -0.5],
      [0.47, -0.12],
      [0.38, 0.26],
      [0.16, 0.5],
    ],
    7,
    (i, ring) => 0.84 + 0.055 * ((i * 5 + ring * 3) % 4) * 0.7,
  ),
  // Pitched roof: the ridge runs along X.
  gable: solid([
    [
      [-0.5, -0.5, -0.5],
      [0.5, -0.5, -0.5],
      [0.5, -0.5, 0.5],
      [-0.5, -0.5, 0.5],
    ],
    ...[-0.5, 0.5].map((z) => [
      [-0.5, -0.5, z],
      [0.5, -0.5, z],
      [0.5, 0.5, 0],
      [-0.5, 0.5, 0],
    ]),
    ...[-0.5, 0.5].map((x) => [
      [x, -0.5, -0.5],
      [x, -0.5, 0.5],
      [x, 0.5, 0],
    ]),
  ]),
  // ---- Soldiers: the smooth shapes
  // Pouches, plates, gloves and small features; `wedge` narrows toward the top.
  pad: rounded(0.2),
  wedge: rounded(0.2, 0.62),
  // Round column with a softened rim.
  tube: smooth(
    lathe(
      [
        [0.45, -0.5],
        [0.5, -0.42],
        [0.5, 0.42],
        [0.45, 0.5],
      ],
      12,
    ),
  ),
  ball: smooth(
    lathe(
      arc(-90, 6).map((t) => [
        0.5 * Math.cos(t * rad),
        0.5 * Math.sin(t * rad),
      ]),
      12,
    ),
  ),
  // Half a ball, flat side down.
  shell: smooth(
    lathe(
      arc(0, 4).map((t) => [0.5 * Math.cos(t * rad), Math.sin(t * rad) - 0.5]),
      12,
    ),
  ),
  // Arm or leg segment: round-ended and narrower at the top, so two overlap into a clean joint.
  limb: smooth(
    lathe(
      [
        [0.2, -0.5],
        [0.38, -0.46],
        [0.48, -0.38],
        [0.5, -0.26],
        [0.45, 0.02],
        [0.38, 0.34],
        [0.3, 0.45],
        [0.14, 0.5],
      ],
      12,
    ),
  ),
  // Waist, ribcage and sloping shoulders in one piece.
  torso: body(
    [
      [0.38, 0.38, 0.38, -0.5],
      [0.39, 0.41, 0.39, -0.3],
      [0.44, 0.47, 0.45, -0.04],
      [0.49, 0.5, 0.5, 0.16],
      [0.48, 0.47, 0.49, 0.27],
      [0.41, 0.41, 0.45, 0.36],
      [0.29, 0.34, 0.38, 0.43],
      [0.18, 0.27, 0.29, 0.5],
    ],
    14,
    2.4,
  ),
  // The jaw tapers forward to the chin and the back of the skull hangs over the neck.
  head: body(
    [
      [0.15, 0.4, 0.02, -0.5],
      [0.26, 0.48, 0.1, -0.45],
      [0.36, 0.49, 0.22, -0.32],
      [0.43, 0.465, 0.36, -0.14],
      [0.47, 0.46, 0.45, 0.02],
      [0.49, 0.465, 0.5, 0.18],
      [0.46, 0.42, 0.47, 0.32],
      [0.35, 0.31, 0.36, 0.43],
      [0.15, 0.13, 0.15, 0.5],
    ],
    14,
    2.3,
  ),
  // A boot from the ankle down: round heel, broad toe, and an instep sloping up to the shaft.
  shoe: body(
    [
      [0.44, 0.47, 0.46, -0.5],
      [0.5, 0.5, 0.5, -0.3],
      [0.49, 0.48, 0.5, 0],
      [0.45, 0.36, 0.48, 0.24],
      [0.4, 0.12, 0.46, 0.5],
    ],
    12,
    2.5,
  ),
});
// Cheaper stand-ins for soldiers too far off for the difference to show.
export const DISTANT = Object.freeze({
  pad: "bevel",
  wedge: "taper",
  tube: "cylinder",
  ball: "sphere",
  shell: "dome",
  shoe: "bevel",
});
export const SHAPE_NAMES = Object.freeze(Object.keys(SHAPES));
