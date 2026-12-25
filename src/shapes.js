// Unit low-poly shapes for the instanced renderer. Every shape fits the cube from -0.5 to 0.5
// on each axis, so an instance's w/h/d is its bounding box whatever its shape. Faces are flat:
// each triangle carries its own normal. Vertices are [x, y, z, nx, ny, nz].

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
// A head facing -Z. Each ring is [half width, front, back, height]: the jaw tapers forward to the
// chin and the back of the skull hangs over the neck.
const headRings = [
  [0.22, 0.42, 0.02, -0.5],
  [0.38, 0.5, 0.2, -0.32],
  [0.5, 0.47, 0.44, 0],
  [0.49, 0.45, 0.5, 0.26],
  [0.3, 0.27, 0.32, 0.5],
].map(([w, front, back, y]) =>
  [
    [-0.6, -1],
    [0.6, -1],
    [1, -0.45],
    [1, 0.4],
    [0.55, 1],
    [-0.55, 1],
    [-1, 0.4],
    [-1, -0.45],
  ].map(([x, z]) => [x * w, y, z * (z < 0 ? front : back)]),
);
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
  // Arm or leg segment: round-ended and narrower at the top, so two overlap into a clean joint.
  limb: lathe(
    [
      [0.26, -0.5],
      [0.5, -0.36],
      [0.37, 0.4],
      [0.2, 0.5],
    ],
    8,
  ),
  // Waist, ribcage and sloping shoulders in one piece.
  torso: lathe(
    [
      [0.38, -0.5],
      [0.4, -0.3],
      [0.5, 0.16],
      [0.46, 0.32],
      [0.2, 0.5],
    ],
    8,
  ),
  head: loft(headRings),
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
});
export const SHAPE_NAMES = Object.freeze(Object.keys(SHAPES));
