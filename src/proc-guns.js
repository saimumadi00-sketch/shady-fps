// Every gun and optic, built in code as one faceted low-poly set: flat colour planes with cut
// edges, two or three materials each and an amber accent. A model is named parts, sockets in
// metres, positions in 1/20000 m and one colour per triangle, which a2b-guns.js places in the
// viewmodel frame for the hand solver, the reload animation, optics and finishes.
//
// Model space: metres, +Y up, +Z toward the muzzle, -X the right-hand (ejection) side.
//
// Part names matter: `trigger`, `pistol_grip` (or a pistol's `frame`), a part matching
// /receiver/, `magazine` and `handguard` are measured for the hands; `magazine`,
// `charging_handle`, `slide` and `feed_cover` are moved by the reload animation. Neutral dark
// planes of stocks, grips, receivers and handguards take the cosmetic finish; warm colours
// (wood, tan, amber) and STEEL never do.
export const QUANTUM = 1 / 20000;

const METAL = [0.35, 0.405, 0.485],
  STEEL = [0.6, 0.65, 0.71],
  DARK = [0.2, 0.235, 0.29],
  POLY = [0.255, 0.3, 0.37],
  WOOD = [0.57, 0.4, 0.26],
  WALNUT = [0.48, 0.31, 0.21],
  BAKELITE = [0.57, 0.275, 0.16],
  TAN = [0.69, 0.585, 0.43],
  OLIVE = [0.42, 0.47, 0.28],
  AMBER = [0.96, 0.62, 0.16],
  GLASS = [0.3, 0.62, 0.72],
  SLOT = [0.055, 0.065, 0.085];
// Cut edges are drawn as lighter planes above and darker ones below, so they read as highlights
// even in flat light.
const shade = (color, up) =>
  color.map((n) => n * (1 + (up > 0 ? 0.32 : 0.24) * up));

// A box standing in for a [z, y] outline: its centre, size and the lean of its `h` axis from
// straight up toward the stock. It is the tightest box, left upright unless leaning fits clearly
// better, then slimmed toward the outline's own area so a wedge-shaped stock does not turn into
// a slab.
function standIn(outline) {
  let area = 0,
    cz = 0,
    cy = 0;
  outline.forEach(([z, y], i) => {
    const [nz, ny] = outline[(i + 1) % outline.length],
      k = z * ny - nz * y;
    area += k / 2;
    cz += ((z + nz) * k) / 6;
    cy += ((y + ny) * k) / 6;
  });
  const fit = (lean) => {
    const c = Math.cos(lean),
      s = Math.sin(lean),
      us = outline.map(([z, y]) => z * c + y * s),
      vs = outline.map(([z, y]) => y * c - z * s),
      d = Math.max(...us) - Math.min(...us),
      h = Math.max(...vs) - Math.min(...vs);
    // Centred along its length, and on the outline's own middle across it.
    const u = d > h ? Math.min(...us) + d / 2 : (cz * c + cy * s) / area,
      v = d > h ? (cy * c - cz * s) / area : Math.min(...vs) + h / 2;
    return { lean, d, h, z: u * c - v * s, y: u * s + v * c };
  };
  let best = fit(0);
  outline.forEach(([z, y], i) => {
    const [nz, ny] = outline[(i + 1) % outline.length];
    // Measure along each edge, folded so the box never leans more than 45 degrees.
    let a = Math.atan2(ny - y, nz - z);
    a -= Math.round(a / (Math.PI / 2)) * (Math.PI / 2);
    const box = fit(a);
    if (box.d * box.h < best.d * best.h * (best.lean ? 1 : 0.88)) best = box;
  });
  const fill = (1 + Math.abs(area) / (best.d * best.h)) / 2;
  if (best.d > best.h) best.h *= fill;
  else best.d *= fill;
  return best;
}

// Collects triangles part by part. Every face is wound so its normal points outward.
function builder() {
  const pos = [],
    idx = [],
    col = [],
    parts = [],
    // One entry per primitive: its triangles, and the box or cylinder that stands in for it on
    // soldiers seen in the world (null for surface details).
    solids = [];
  let open = null;
  const count = () => idx.length / 3;
  const close = () => {
    if (!open) return;
    parts.push({
      name: open.name,
      v0: open.v0,
      vn: pos.length / 3 - open.v0,
      t0: open.t0,
      tn: count() - open.t0,
    });
    open = null;
  };
  const tri = (a, b, c, color, out) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
      n = [
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0],
      ];
    if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) [b, c] = [c, b];
    const first = pos.length / 3;
    for (const p of [a, b, c])
      pos.push(...p.map((n) => Math.round(n / QUANTUM)));
    idx.push(first, first + 1, first + 2);
    col.push(...color.map((n) => Math.round(Math.min(1, n) * 255)));
  };
  const quad = (a, b, c, d, color, out) => {
    tri(a, b, c, color, out);
    tri(a, c, d, color, out);
  };
  const solid = (t0, block) =>
    solids.push({ t0, tn: count() - t0, part: open.name, block });
  const g = {
    part(name) {
      close();
      open = { name, v0: pos.length / 3, t0: count() };
      return g;
    },
    box(x0, x1, y0, y1, z0, z1, color, cut) {
      return g.prism(
        [
          [z0, y0],
          [z1, y0],
          [z1, y1],
          [z0, y1],
        ],
        x0,
        x1,
        color,
        cut,
      );
    },
    // A side profile, as [z, y] points in order around the outline, extruded from x0 to x1,
    // with the edges of both side faces cut back by `cut`.
    prism(profile, x0, x1, color, cut) {
      const t0 = count(),
        lo = Math.min(x0, x1),
        hi = Math.max(x0, x1),
        n = profile.length,
        rect = standIn(profile);
      let area = 0;
      for (let i = 0; i < n; i++) {
        const [z, y] = profile[i],
          [nz, ny] = profile[(i + 1) % n];
        area += z * ny - nz * y;
      }
      const sign = area > 0 ? 1 : -1;
      // Outward normal of each edge, as [z, y].
      const outs = profile.map(([z, y], i) => {
        const [nz, ny] = profile[(i + 1) % n],
          l = Math.hypot(nz - z, ny - y);
        return [((ny - y) * sign) / l, (-(nz - z) * sign) / l];
      });
      const least = Math.min(hi - lo, rect.d, rect.h);
      cut ??= Math.min(0.0045, least * 0.22);
      if (cut < 0.0007) cut = 0;
      const face = cut
        ? profile.map(([z, y], i) => {
            const a = outs[(i + n - 1) % n],
              b = outs[i],
              k = cut / Math.max(0.5, 1 + a[0] * b[0] + a[1] * b[1]);
            return [z - (a[0] + b[0]) * k, y - (a[1] + b[1]) * k];
          })
        : profile;
      const ears = earClip(face, sign);
      for (const [x, nx] of [
        [lo, -1],
        [hi, 1],
      ]) {
        for (const ear of ears)
          tri(...ear.map((i) => [x, face[i][1], face[i][0]]), color, [
            nx,
            0,
            0,
          ]);
        if (!cut) continue;
        const edge = x - nx * cut;
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          quad(
            [x, face[i][1], face[i][0]],
            [x, face[j][1], face[j][0]],
            [edge, profile[j][1], profile[j][0]],
            [edge, profile[i][1], profile[i][0]],
            shade(color, outs[i][1]),
            [nx, outs[i][1], outs[i][0]],
          );
        }
      }
      for (let i = 0; i < n; i++) {
        const [z, y] = profile[i],
          [nz, ny] = profile[(i + 1) % n];
        quad(
          [lo + cut, y, z],
          [hi - cut, y, z],
          [hi - cut, ny, nz],
          [lo + cut, ny, nz],
          color,
          [0, outs[i][1], outs[i][0]],
        );
      }
      solid(t0, {
        shape: "box",
        c: [(lo + hi) / 2, rect.y, rect.z],
        s: [hi - lo, rect.h, rect.d],
        lean: rect.lean,
        color,
      });
      return g;
    },
    // Flat shapes laid on both side faces (or one: side 1 is the left): vents, panels, ports.
    mark(profile, hw, color, side = 0) {
      const t0 = count();
      for (const s of side ? [side] : [-1, 1])
        for (let i = 1; i < profile.length - 1; i++)
          tri(
            ...[0, i, i + 1].map((k) => [
              s * (hw + 0.0005),
              profile[k][1],
              profile[k][0],
            ]),
            color,
            [s, 0, 0],
          );
      solid(t0, null);
      return g;
    },
    // A row of slanted vents.
    vents(z, step, n, y0, y1, width, hw, color = SLOT) {
      for (let i = 0; i < n; i++) {
        const a = z + i * step;
        g.mark(
          [
            [a, y0],
            [a + width, y0],
            [a + width + 0.008, y1],
            [a + 0.008, y1],
          ],
          hw,
          color,
        );
      }
      return g;
    },
    // A turned shape along the bore direction: [z, radius] rings from back to front, centred on
    // (x, y), with flats on top, bottom and sides. `ends` colours the back and front caps.
    turn(rings, y, color, sides = 8, x = 0, ends = [color, color]) {
      const t0 = count();
      const ring = ([z, r]) =>
        Array.from({ length: sides }, (_, i) => {
          const a = ((i + 0.5) / sides) * Math.PI * 2;
          return [x + Math.cos(a) * r, y + Math.sin(a) * r, z];
        });
      const all = rings.map(ring);
      for (let j = 1; j < all.length; j++)
        for (let i = 0; i < sides; i++) {
          const k = (i + 1) % sides,
            mid = ((i + 1) / sides) * Math.PI * 2;
          const slope = rings[j - 1][1] - rings[j][1],
            run = rings[j][0] - rings[j - 1][0];
          quad(all[j - 1][i], all[j - 1][k], all[j][k], all[j][i], color, [
            Math.cos(mid) * run,
            Math.sin(mid) * run,
            slope,
          ]);
        }
      for (const [points, z, tint, nz] of [
        [all[0], rings[0][0], ends[0], -1],
        [all.at(-1), rings.at(-1)[0], ends[1], 1],
      ])
        for (let i = 0; i < sides; i++)
          tri([x, y, z], points[i], points[(i + 1) % sides], tint, [0, 0, nz]);
      const z0 = rings[0][0],
        z1 = rings.at(-1)[0],
        r = Math.max(...rings.map((q) => q[1]));
      solid(t0, {
        shape: "cylinder",
        c: [x, y, (z0 + z1) / 2],
        s: [r * 1.9, z1 - z0, r * 1.9],
        lean: Math.PI / 2,
        color,
      });
      return g;
    },
    tube: (z0, z1, y, r, color, sides, x) =>
      g.turn(
        [
          [z0, r],
          [z1, r],
        ],
        y,
        color,
        sides,
        x,
      ),
    // The business end: a tube with cut rims and a dark bore.
    muzzle: (z0, z1, y, r, color) =>
      g.turn(
        [
          [z0, r * 0.8],
          [z0 + 0.004, r],
          [z1 - 0.004, r],
          [z1, r * 0.72],
        ],
        y,
        color,
        8,
        0,
        [color, SLOT],
      ),
    // A disc with its axis across the gun: a drum magazine.
    drum(zc, yc, r, x0, x1, color, sides = 10, cut) {
      g.prism(
        Array.from({ length: sides }, (_, i) => {
          const a = ((i + 0.5) / sides) * Math.PI * 2;
          return [zc + Math.cos(a) * r, yc + Math.sin(a) * r];
        }),
        x0,
        x1,
        color,
        cut,
      );
      Object.assign(solids.at(-1).block, { shape: "bevel", lean: 0 });
      return g;
    },
    // The same shape on both sides of the gun.
    pair(fn) {
      fn(1);
      fn(-1);
      return g;
    },
    // A curved trigger spanning z to z + 0.012 below `top`, in a guard that reaches down to
    // `low` and runs from `back` to `front`.
    trigger(
      color,
      front = 0.05,
      { z = 0, top = 0, drop = 0.028, low = -0.041, back = -0.012 } = {},
    ) {
      g.part("trigger").prism(
        [
          [z, top],
          [z + 0.009, top],
          [z + 0.007, top - drop * 0.55],
          [z + 0.012, top - drop],
          [z + 0.006, top - drop],
          [z + 0.001, top - drop * 0.55],
        ],
        -0.003,
        0.003,
        STEEL,
        0,
      );
      const mid = z + 0.006,
        t = 0.0045;
      g.part("trigger_guard").prism(
        [
          [back, low + 0.002],
          [mid, low],
          [front - 0.008, low + 0.001],
          [front, low + 0.01],
          [front, top + 0.003],
          [front - t, top + 0.003],
          [front - t, low + 0.012],
          [front - 0.01, low + t + 0.001],
          [mid, low + t],
          [back, low + t + 0.002],
        ],
        -0.006,
        0.006,
        color,
        0,
      );
      return g;
    },
    // Front sight: an amber-tipped post on a ramp, between two ears. Its tip is the aim point.
    front(z, base, tip, color = DARK, ears = 0.009) {
      g.part("front_sight")
        .prism(
          [
            [z - 0.014, base],
            [z + 0.018, base],
            [z + 0.012, base + (tip - base) * 0.4],
            [z - 0.008, base + (tip - base) * 0.4],
          ],
          -0.0085,
          0.0085,
          color,
        )
        .box(
          -0.0022,
          0.0022,
          base + (tip - base) * 0.3,
          tip - 0.0045,
          z,
          z + 0.006,
          color,
          0,
        )
        .box(-0.0022, 0.0022, tip - 0.0045, tip, z, z + 0.006, AMBER, 0);
      if (ears)
        g.pair((s) =>
          g.prism(
            [
              [z - 0.008, base + (tip - base) * 0.3],
              [z + 0.012, base + (tip - base) * 0.3],
              [z + 0.007, tip + 0.0035],
              [z - 0.002, tip + 0.0035],
            ],
            s * (ears - 0.0028),
            s * ears,
            color,
            0,
          ),
        );
      return g;
    },
    // A front-sight hood: side plates and a roof around a post whose tip is at `tip`.
    hood(z, tip, color = DARK) {
      return g
        .pair((s) =>
          g.prism(
            [
              [z - 0.012, tip - 0.03],
              [z + 0.018, tip - 0.03],
              [z + 0.012, tip + 0.0085],
              [z - 0.006, tip + 0.0085],
            ],
            s * 0.0088,
            s * 0.0118,
            color,
            0,
          ),
        )
        .box(
          -0.0118,
          0.0118,
          tip + 0.0085,
          tip + 0.012,
          z - 0.006,
          z + 0.012,
          color,
          0,
        );
    },
    // Rear sight: an open notch whose ears end just above the aim line.
    rear(z0, z1, base, aim, color = DARK, hw = 0.011) {
      return g
        .part("rear_sight")
        .box(-hw, hw, base, aim - 0.0085, z0, z1, METAL)
        .pair((s) =>
          g.prism(
            [
              [z0, aim - 0.0095],
              [z1, aim - 0.0095],
              [z1 - (z1 - z0) * 0.35, aim + 0.002],
              [z0 + (z1 - z0) * 0.2, aim + 0.002],
            ],
            s * 0.0052,
            s * hw,
            color,
            0.0012,
          ),
        );
    },
    finish(sockets) {
      close();
      return {
        pos: Int16Array.from(pos),
        idx: Uint16Array.from(idx),
        col: Uint8Array.from(col),
        parts,
        solids,
        sockets,
      };
    },
  };
  return g;
}

// Triangulate a simple outline by cutting ears; returns index triples.
function earClip(points, sign) {
  const left = points.map((_, i) => i),
    out = [];
  const cross = (a, b, c) =>
    ((points[b][0] - points[a][0]) * (points[c][1] - points[a][1]) -
      (points[b][1] - points[a][1]) * (points[c][0] - points[a][0])) *
    sign;
  const inside = (p, a, b, c) =>
    cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
  let guard = 0;
  while (left.length > 3 && guard++ < 400) {
    let cut = false;
    for (let i = 0; i < left.length; i++) {
      const a = left[(i + left.length - 1) % left.length],
        b = left[i],
        c = left[(i + 1) % left.length];
      if (cross(a, b, c) <= 0) continue;
      if (left.some((p) => p !== a && p !== b && p !== c && inside(p, a, b, c)))
        continue;
      out.push([a, b, c]);
      left.splice(i, 1);
      cut = true;
      break;
    }
    if (!cut) break;
  }
  if (left.length === 3) out.push(left);
  return out;
}

// A raked grip behind the trigger; `drop` is how far it hangs below the frame.
const grip = (g, color, top = 0, drop = 0.1, hw = 0.0145) =>
  g.part("pistol_grip").prism(
    [
      [-0.052, top],
      [-0.008, top],
      [-0.03, top - drop],
      [-0.075, top - drop],
    ],
    -hw,
    hw,
    color,
    0.0055,
  );
// The wrist of a one-piece wooden stock, held like a shallow pistol grip.
const wrist = (g, color) =>
  g.part("pistol_grip").prism(
    [
      [-0.05, 0.012],
      [-0.008, 0],
      [-0.03, -0.08],
      [-0.078, -0.078],
    ],
    -0.016,
    0.016,
    color,
    0.006,
  );

const GUNS = {
  // ---------------------------------------------------------------- Modern
  carbine_m4() {
    const g = builder();
    g.part("lower_receiver")
      .prism(
        [
          [-0.055, 0.034],
          [0.13, 0.034],
          [0.13, 0.008],
          [0.06, 0.004],
          [-0.02, 0.002],
          [-0.055, 0.012],
        ],
        -0.0145,
        0.0145,
        METAL,
      )
      // Flared magazine well.
      .prism(
        [
          [0.054, 0.028],
          [0.13, 0.028],
          [0.128, -0.006],
          [0.12, -0.024],
          [0.058, -0.02],
        ],
        -0.018,
        0.018,
        METAL,
      )
      .mark(
        [
          [-0.012, 0.014],
          [0.002, 0.014],
          [0.002, 0.02],
          [-0.012, 0.02],
        ],
        0.0145,
        AMBER,
      );
    g.part("upper_receiver")
      .prism(
        [
          [-0.055, 0.034],
          [0.135, 0.034],
          [0.135, 0.066],
          [-0.045, 0.066],
          [-0.055, 0.058],
        ],
        -0.0158,
        0.0158,
        METAL,
        0.006,
      )
      .box(-0.01, 0.01, 0.066, 0.074, -0.05, 0.135, DARK)
      .box(-0.025, -0.015, 0.046, 0.058, -0.045, -0.02, METAL)
      .mark(
        [
          [0.02, 0.042],
          [0.088, 0.042],
          [0.088, 0.058],
          [0.02, 0.058],
        ],
        0.0158,
        STEEL,
        -1,
      );
    g.part("charging_handle")
      .box(-0.021, 0.021, 0.0575, 0.0665, -0.067, -0.054, STEEL)
      .box(-0.006, 0.006, 0.058, 0.0655, -0.054, -0.005, STEEL, 0);
    g.part("buffer_tube").tube(-0.223, -0.053, 0.0435, 0.0165, DARK);
    g.part("buttstock")
      .prism(
        [
          [-0.13, 0.062],
          [-0.125, 0.052],
          [-0.128, 0.024],
          [-0.165, 0.012],
          [-0.21, -0.018],
          [-0.284, -0.04],
          [-0.284, 0.064],
        ],
        -0.02,
        0.02,
        POLY,
      )
      .box(-0.021, 0.021, -0.042, 0.064, -0.3, -0.284, DARK)
      .mark(
        [
          [-0.272, -0.022],
          [-0.225, -0.008],
          [-0.18, 0.016],
          [-0.272, 0.016],
        ],
        0.02,
        SLOT,
      );
    // A square-shouldered handguard with a tan lower panel.
    g.part("handguard")
      .box(-0.0205, 0.0205, 0.041, 0.069, 0.134, 0.366, POLY, 0.0075)
      .prism(
        [
          [0.136, 0.0415],
          [0.362, 0.0415],
          [0.348, 0.026],
          [0.15, 0.026],
        ],
        -0.022,
        0.022,
        TAN,
        0.006,
      )
      .box(-0.01, 0.01, 0.0685, 0.074, 0.134, 0.366, DARK)
      .vents(0.158, 0.05, 4, 0.049, 0.06, 0.026, 0.0205);
    g.part("barrel")
      .tube(0.13, 0.452, 0.05, 0.0082, DARK)
      .muzzle(0.45, 0.5, 0.05, 0.0115, STEEL);
    g.part("magazine")
      .prism(
        [
          [0.0605, 0.014],
          [0.112, 0.014],
          [0.115, -0.05],
          [0.127, -0.098],
          [0.139, -0.134],
          [0.095, -0.144],
          [0.079, -0.1],
          [0.066, -0.05],
        ],
        -0.0115,
        0.0115,
        POLY,
      )
      .prism(
        [
          [0.09, -0.134],
          [0.141, -0.1235],
          [0.1442, -0.137],
          [0.094, -0.1492],
        ],
        -0.0125,
        0.0125,
        AMBER,
      );
    g.part("pistol_grip").prism(
      [
        [-0.044, 0.0095],
        [-0.003, 0.0105],
        [-0.008, -0.012],
        [-0.0245, -0.083],
        [-0.063, -0.0876],
        [-0.043, -0.02],
      ],
      -0.0155,
      0.0155,
      POLY,
      0.006,
    );
    g.trigger(METAL, 0.056, {
      z: 0.0215,
      top: 0.006,
      drop: 0.018,
      low: -0.0272,
      back: -0.004,
    });
    g.front(0.345, 0.07, 0.0905);
    g.rear(-0.044, -0.028, 0.072, 0.0905);
    return g.finish({
      grip_r: [0, -0.035, -0.022],
      grip_l: [0, 0.026, 0.25],
      muzzle: [0, 0.05, 0.5],
      aim: [0, 0.0905, -0.036],
      rail_top: [0, 0.074, -0.015],
    });
  },
  smg_mp5() {
    const g = builder();
    g.part("receiver")
      .prism(
        [
          [-0.0775, 0.022],
          [0.17, 0.022],
          [0.17, 0.072],
          [0.155, 0.079],
          [-0.06, 0.079],
          [-0.0775, 0.066],
        ],
        -0.0195,
        0.0195,
        METAL,
        0.0075,
      )
      // Magazine well.
      .prism(
        [
          [0.1, 0.024],
          [0.168, 0.024],
          [0.166, -0.012],
          [0.106, -0.016],
        ],
        -0.0165,
        0.0165,
        METAL,
      )
      // Cocking tube.
      .turn(
        [
          [0.16, 0.0125],
          [0.35, 0.0125],
          [0.358, 0.009],
        ],
        0.068,
        DARK,
      )
      .box(-0.0085, 0.0085, 0.076, 0.082, 0.02, 0.11, DARK)
      .mark(
        [
          [0.095, 0.045],
          [0.15, 0.045],
          [0.15, 0.062],
          [0.095, 0.062],
        ],
        0.0195,
        STEEL,
        -1,
      );
    g.part("charging_handle").prism(
      [
        [0.292, 0.0625],
        [0.306, 0.0625],
        [0.312, 0.074],
        [0.296, 0.074],
      ],
      0.01,
      0.031,
      AMBER,
    );
    g.part("handguard")
      .prism(
        [
          [0.166, 0.054],
          [0.34, 0.054],
          [0.344, 0.046],
          [0.336, 0.018],
          [0.3, 0.0105],
          [0.2, 0.0105],
          [0.166, 0.02],
        ],
        -0.0255,
        0.0255,
        POLY,
        0.009,
      )
      .vents(0.196, 0.036, 4, 0.026, 0.04, 0.014, 0.0255);
    g.part("barrel")
      .tube(0.33, 0.43, 0.042, 0.0085, DARK)
      .muzzle(0.4, 0.4545, 0.042, 0.0125, DARK);
    g.part("pistol_grip")
      // Trigger housing.
      .prism(
        [
          [-0.05, 0.03],
          [0.0885, 0.03],
          [0.0885, 0.006],
          [0.03, 0.013],
          [-0.036, 0.008],
        ],
        -0.0175,
        0.0175,
        POLY,
      )
      .prism(
        [
          [-0.031, 0.02],
          [0.025, 0.02],
          [0.017, -0.01],
          [0.013, -0.069],
          [-0.027, -0.071],
          [-0.025, -0.012],
        ],
        -0.0165,
        0.0165,
        POLY,
        0.006,
      );
    g.part("fire_selector").mark(
      [
        [0.0, 0.017],
        [0.018, 0.017],
        [0.018, 0.023],
        [0.0, 0.023],
      ],
      0.0175,
      AMBER,
    );
    g.part("stock")
      .prism(
        [
          [-0.07, 0.066],
          [-0.07, 0.026],
          [-0.13, 0.014],
          [-0.262, -0.042],
          [-0.262, 0.06],
          [-0.12, 0.066],
        ],
        -0.0175,
        0.0175,
        POLY,
        0.006,
      )
      .box(-0.0195, 0.0195, -0.046, 0.063, -0.278, -0.262, DARK);
    g.part("magazine").prism(
      [
        [0.112, 0.0045],
        [0.151, 0.0045],
        [0.154, -0.07],
        [0.163, -0.125],
        [0.1746, -0.168],
        [0.134, -0.1743],
        [0.12, -0.125],
        [0.112, -0.07],
      ],
      -0.0125,
      0.0125,
      DARK,
    );
    g.trigger(POLY, 0.082, {
      z: 0.0325,
      top: 0.015,
      drop: 0.018,
      low: -0.0175,
      back: 0.004,
    });
    // Hooded front sight, the family's signature ring.
    g.front(0.338, 0.055, 0.09, DARK, 0);
    g.hood(0.338, 0.09);
    g.rear(-0.057, -0.033, 0.074, 0.09);
    return g.finish({
      grip_r: [0, -0.024, -0.002],
      grip_l: [0, 0.018, 0.255],
      muzzle: [0, 0.042, 0.4545],
      aim: [0, 0.09, -0.045],
      rail_top: [0, 0.082, 0.065],
    });
  },
  demo_pistol() {
    const g = builder();
    g.part("frame")
      // Dust cover and grip tang.
      .prism(
        [
          [-0.047, 0.028],
          [0.14, 0.028],
          [0.142, 0.016],
          [0.136, 0.006],
          [0.062, 0.003],
          [-0.02, 0.003],
          [-0.0474, 0.018],
        ],
        -0.0125,
        0.0125,
        POLY,
      )
      .prism(
        [
          [-0.035, 0.012],
          [0.0195, 0.012],
          [0.0185, -0.012],
          [0.0, -0.068],
          [-0.046, -0.0706],
          [-0.032, -0.022],
        ],
        -0.0145,
        0.0145,
        POLY,
        0.0055,
      );
    // The sights ride on the slide.
    g.part("slide")
      .prism(
        [
          [-0.045, 0.028],
          [0.145, 0.028],
          [0.145, 0.05],
          [0.138, 0.058],
          [-0.041, 0.058],
          [-0.045, 0.052],
        ],
        -0.0125,
        0.0125,
        METAL,
        0.0045,
      )
      .vents(-0.036, 0.011, 3, 0.034, 0.05, 0.0045, 0.0125)
      .mark(
        [
          [0.036, 0.044],
          [0.072, 0.044],
          [0.072, 0.0535],
          [0.036, 0.0535],
        ],
        0.0125,
        STEEL,
        -1,
      )
      .box(-0.0019, 0.0019, 0.056, 0.0605, 0.131, 0.138, DARK, 0)
      .box(-0.0019, 0.0019, 0.0605, 0.064, 0.131, 0.138, AMBER, 0)
      .box(-0.0085, 0.0085, 0.056, 0.0598, -0.041, -0.031, DARK)
      .pair((s) =>
        g.box(s * 0.003, s * 0.0085, 0.0595, 0.0652, -0.041, -0.031, DARK, 0),
      );
    g.part("barrel").muzzle(0.02, 0.148, 0.044, 0.0078, STEEL);
    g.part("magazine").prism(
      [
        [-0.021, 0.01],
        [0.0035, 0.01],
        [-0.002, -0.0755],
        [-0.054, -0.078],
        [-0.052, -0.0695],
        [-0.042, -0.068],
      ],
      -0.0125,
      0.0125,
      AMBER,
    );
    g.trigger(POLY, 0.06, {
      z: 0.0235,
      top: 0.012,
      drop: 0.023,
      low: -0.0262,
      back: 0.012,
    });
    g.part("slide_stop").box(
      0.012,
      0.0148,
      0.021,
      0.0265,
      0.018,
      0.045,
      STEEL,
      0,
    );
    return g.finish({
      grip_r: [0, 0, 0],
      grip_l: [0, -0.03, -0.01],
      muzzle: [0, 0.046, 0.145],
      aim: [0, 0.064, -0.036],
      rail_top: [0, 0.058, -0.028],
    });
  },
  br_scar_h() {
    const g = builder();
    // One long tan upper over a dark lower.
    g.part("upper_receiver")
      .prism(
        [
          [-0.067, 0.03],
          [0.346, 0.03],
          [0.363, 0.038],
          [0.363, 0.07],
          [-0.06, 0.07],
          [-0.067, 0.062],
        ],
        -0.0225,
        0.0225,
        TAN,
        0.0085,
      )
      .box(-0.0105, 0.0105, 0.069, 0.0775, -0.06, 0.346, DARK)
      .box(-0.014, 0.014, 0.0245, 0.031, 0.157, 0.342, DARK)
      .vents(0.232, 0.04, 3, 0.041, 0.058, 0.018, 0.0225)
      .mark(
        [
          [0.05, 0.04],
          [0.15, 0.04],
          [0.15, 0.058],
          [0.05, 0.058],
        ],
        0.0225,
        STEEL,
        -1,
      );
    g.part("lower_receiver")
      .prism(
        [
          [-0.068, 0.032],
          [0.172, 0.032],
          [0.17, 0.008],
          [0.07, 0.004],
          [-0.05, 0.002],
          [-0.068, 0.014],
        ],
        -0.0165,
        0.0165,
        METAL,
      )
      .prism(
        [
          [0.074, 0.028],
          [0.172, 0.028],
          [0.17, -0.014],
          [0.082, -0.022],
        ],
        -0.02,
        0.02,
        METAL,
      )
      .mark(
        [
          [-0.02, 0.014],
          [-0.004, 0.014],
          [-0.004, 0.0205],
          [-0.02, 0.0205],
        ],
        0.0165,
        AMBER,
      );
    // Boot-shaped stock with a raised cheek piece.
    g.part("stock")
      .prism(
        [
          [-0.066, 0.064],
          [-0.066, 0.022],
          [-0.12, 0.006],
          [-0.18, -0.006],
          [-0.24, -0.052],
          [-0.305, -0.058],
          [-0.305, 0.062],
        ],
        -0.0185,
        0.0185,
        POLY,
        0.006,
      )
      .prism(
        [
          [-0.1, 0.06],
          [-0.115, 0.073],
          [-0.255, 0.073],
          [-0.265, 0.06],
        ],
        -0.016,
        0.016,
        TAN,
      )
      .box(-0.02, 0.02, -0.058, 0.064, -0.323, -0.305, DARK);
    g.part("pistol_grip").prism(
      [
        [-0.049, 0.0055],
        [-0.006, 0.0065],
        [-0.011, -0.015],
        [-0.028, -0.0875],
        [-0.0709, -0.0925],
        [-0.049, -0.024],
      ],
      -0.0158,
      0.0158,
      POLY,
      0.006,
    );
    g.part("barrel")
      .tube(0.35, 0.515, 0.046, 0.0095, DARK)
      .box(-0.0085, 0.0085, 0.05, 0.068, 0.362, 0.4, DARK)
      .turn(
        [
          [0.505, 0.0095],
          [0.512, 0.013],
          [0.536, 0.013],
          [0.54, 0.0095],
          [0.546, 0.0095],
          [0.55, 0.013],
          [0.566, 0.013],
          [0.571, 0.009],
        ],
        0.046,
        STEEL,
        8,
        0,
        [STEEL, SLOT],
      );
    g.part("magazine").prism(
      [
        [0.094, 0.022],
        [0.161, 0.022],
        [0.161, -0.06],
        [0.162, -0.146],
        [0.083, -0.158],
        [0.088, -0.06],
      ],
      -0.0135,
      0.0135,
      DARK,
    );
    g.trigger(METAL, 0.066, {
      z: 0.0195,
      top: 0.002,
      drop: 0.016,
      low: -0.0292,
      back: -0.006,
    });
    g.part("charging_handle").box(
      0.018,
      0.038,
      0.053,
      0.065,
      0.206,
      0.222,
      AMBER,
    );
    // Folded front sight: the fitted scope is this rifle's only sight.
    g.part("front_sight").box(-0.009, 0.009, 0.076, 0.085, 0.325, 0.352, DARK);
    return g.finish({
      grip_r: [0, -0.032, -0.032],
      grip_l: [0, 0.032, 0.255],
      muzzle: [0, 0.046, 0.571],
      aim: [0, 0.095, -0.036],
      rail_top: [0, 0.077, 0.095],
    });
  },
  lmg_m60() {
    const g = builder();
    g.part("receiver")
      .prism(
        [
          [-0.111, 0.058],
          [-0.111, 0.014],
          [-0.08, 0.002],
          [0.1, -0.004],
          [0.24, -0.009],
          [0.254, 0.0],
          [0.254, 0.058],
          [0.2, 0.066],
          [-0.09, 0.066],
        ],
        -0.0235,
        0.0235,
        METAL,
        0.006,
      )
      // Feed tray reaching out to the ammunition box on the left.
      .box(0.02, 0.046, 0.034, 0.052, 0.02, 0.136, STEEL);
    g.part("feed_cover").prism(
      [
        [-0.0225, 0.0575],
        [0.1847, 0.0575],
        [0.1847, 0.07],
        [0.165, 0.085],
        [0.01, 0.085],
        [-0.0225, 0.072],
      ],
      -0.0255,
      0.0255,
      METAL,
      0.007,
    );
    g.part("handguard")
      .prism(
        [
          [0.255, 0.066],
          [0.455, 0.066],
          [0.47, 0.054],
          [0.47, 0.012],
          [0.44, -0.0035],
          [0.27, -0.0035],
          [0.22, 0.01],
          [0.22, 0.05],
        ],
        -0.0285,
        0.0285,
        POLY,
        0.01,
      )
      .vents(0.268, 0.044, 4, 0.034, 0.052, 0.02, 0.0285);
    g.part("barrel")
      .tube(0.45, 0.72, 0.048, 0.0105, DARK)
      .tube(0.45, 0.62, 0.02, 0.0085, DARK)
      .box(-0.008, 0.008, 0.012, 0.05, 0.605, 0.628, DARK)
      .turn(
        [
          [0.705, 0.0105],
          [0.715, 0.0145],
          [0.755, 0.0145],
          [0.769, 0.0095],
        ],
        0.048,
        STEEL,
        8,
        0,
        [STEEL, SLOT],
      );
    // Folded bipod legs beside the gas tube.
    g.part("bipod").pair((s) =>
      g.prism(
        [
          [0.632, 0.034],
          [0.646, 0.03],
          [0.49, 0.002],
          [0.478, 0.01],
        ],
        s * 0.013,
        s * 0.021,
        STEEL,
      ),
    );
    g.part("stock")
      .prism(
        [
          [-0.1, 0.056],
          [-0.1, 0.018],
          [-0.17, 0.0],
          [-0.25, -0.045],
          [-0.305, -0.05],
          [-0.305, 0.06],
        ],
        -0.0185,
        0.0185,
        POLY,
        0.006,
      )
      .box(-0.0205, 0.0205, -0.052, 0.063, -0.32, -0.305, DARK);
    g.part("pistol_grip").prism(
      [
        [-0.019, -0.005],
        [0.03, -0.005],
        [0.018, -0.024],
        [-0.007, -0.094],
        [-0.054, -0.0935],
        [-0.028, -0.024],
      ],
      -0.0155,
      0.0155,
      POLY,
      0.006,
    );
    g.part("magazine")
      .box(0.024, 0.1, -0.118, 0.018, 0.017, 0.139, OLIVE, 0.007)
      .box(0.028, 0.096, 0.016, 0.0245, 0.022, 0.134, DARK)
      // The belt, climbing into the feed tray.
      .prism(
        [
          [0.05, 0.02],
          [0.106, 0.02],
          [0.106, 0.036],
          [0.05, 0.036],
        ],
        0.032,
        0.06,
        AMBER,
      )
      .box(0.0235, 0.1005, -0.066, -0.05, 0.0165, 0.1395, AMBER, 0);
    g.trigger(METAL, 0.07, {
      z: 0.0315,
      top: 0.0,
      drop: 0.02,
      low: -0.0352,
      back: 0.006,
    });
    g.part("charging_handle").box(
      -0.049,
      -0.021,
      0.037,
      0.051,
      0.13,
      0.152,
      STEEL,
    );
    g.front(0.68, 0.055, 0.098);
    g.rear(-0.064, -0.04, 0.064, 0.098);
    return g.finish({
      grip_r: [0, -0.032, -0.028],
      grip_l: [0, 0.012, 0.345],
      muzzle: [0, 0.048, 0.768],
      aim: [0, 0.098, -0.052],
      rail_top: [0, 0.085, 0.076],
    });
  },
  proc_ak74() {
    const g = builder();
    g.part("lower_receiver")
      .prism(
        [
          [-0.07, 0.062],
          [0.19, 0.062],
          [0.19, 0.012],
          [0.17, 0],
          [-0.07, 0],
        ],
        -0.017,
        0.017,
        METAL,
      )
      .mark(
        [
          [-0.01, 0.028],
          [0.05, 0.034],
          [0.05, 0.041],
          [-0.01, 0.036],
        ],
        0.017,
        STEEL,
        -1,
      )
      .mark(
        [
          [0.06, 0.018],
          [0.1, 0.018],
          [0.094, 0.034],
          [0.066, 0.034],
        ],
        0.017,
        DARK,
      );
    g.part("upper_receiver").prism(
      [
        [-0.065, 0.06],
        [0.13, 0.06],
        [0.13, 0.074],
        [0.118, 0.08],
        [-0.05, 0.08],
        [-0.065, 0.072],
      ],
      -0.0155,
      0.0155,
      METAL,
      0.006,
    );
    g.rear(0.135, 0.165, 0.072, 0.094);
    g.part("gas_tube")
      .prism(
        [
          [0.195, 0.06],
          [0.34, 0.06],
          [0.336, 0.082],
          [0.205, 0.085],
        ],
        -0.0145,
        0.0145,
        WOOD,
        0.006,
      )
      .tube(0.34, 0.44, 0.073, 0.0078, DARK)
      .prism(
        [
          [0.415, 0.04],
          [0.45, 0.04],
          [0.45, 0.06],
          [0.43, 0.083],
          [0.415, 0.083],
        ],
        -0.0105,
        0.0105,
        DARK,
      );
    g.part("handguard").prism(
      [
        [0.19, 0.056],
        [0.37, 0.056],
        [0.37, 0.024],
        [0.35, 0.01],
        [0.21, 0.01],
        [0.19, 0.02],
      ],
      -0.02,
      0.02,
      WOOD,
      0.0075,
    );
    g.part("barrel")
      .tube(0.36, 0.61, 0.047, 0.0085, DARK)
      .turn(
        [
          [0.6, 0.0095],
          [0.606, 0.0135],
          [0.63, 0.0135],
          [0.634, 0.01],
          [0.64, 0.01],
          [0.644, 0.0135],
          [0.658, 0.0135],
          [0.665, 0.009],
        ],
        0.047,
        STEEL,
        8,
        0,
        [STEEL, SLOT],
      );
    g.front(0.545, 0.044, 0.094);
    g.part("magazine").prism(
      [
        [0.05, 0.002],
        [0.112, 0.002],
        [0.117, -0.04],
        [0.13, -0.085],
        [0.165, -0.165],
        [0.108, -0.178],
        [0.082, -0.11],
        [0.066, -0.05],
      ],
      -0.0135,
      0.0135,
      BAKELITE,
    );
    grip(g, BAKELITE, 0, 0.097, 0.014);
    g.trigger(METAL);
    g.part("buttstock")
      .prism(
        [
          [-0.068, 0.058],
          [-0.068, 0.012],
          [-0.11, 0.006],
          [-0.303, -0.052],
          [-0.303, 0.046],
          [-0.2, 0.05],
        ],
        -0.0165,
        0.0165,
        WOOD,
        0.0065,
      )
      .box(-0.0173, 0.0173, -0.054, 0.046, -0.315, -0.302, STEEL);
    g.part("charging_handle").box(
      -0.033,
      -0.0165,
      0.046,
      0.058,
      0.05,
      0.07,
      STEEL,
    );
    return g.finish({
      grip_r: [0, -0.048, -0.038],
      grip_l: [0, 0.01, 0.28],
      muzzle: [0, 0.047, 0.665],
      aim: [0, 0.094, 0.145],
      rail_top: [0, 0.08, 0.03],
    });
  },
  proc_ump45() {
    const g = builder();
    // A tall slab-sided polymer upper: the boxiest gun of the set.
    g.part("upper_receiver")
      .prism(
        [
          [-0.09, 0.028],
          [0.26, 0.028],
          [0.26, 0.07],
          [0.245, 0.085],
          [-0.075, 0.085],
          [-0.09, 0.07],
        ],
        -0.021,
        0.021,
        POLY,
        0.0065,
      )
      .box(-0.0095, 0.0095, 0.084, 0.091, -0.04, 0.2, DARK)
      .mark(
        [
          [0.05, 0.05],
          [0.11, 0.05],
          [0.11, 0.07],
          [0.05, 0.07],
        ],
        0.021,
        STEEL,
        -1,
      )
      .mark(
        [
          [-0.06, 0.038],
          [0.12, 0.038],
          [0.112, 0.046],
          [-0.06, 0.046],
        ],
        0.021,
        METAL.map((n) => n * 1.35),
        1,
      );
    g.part("lower_receiver")
      .prism(
        [
          [-0.07, 0.03],
          [0.13, 0.03],
          [0.13, 0.012],
          [0.11, -0.008],
          [0.04, -0.008],
          [0.03, 0],
          [-0.07, 0],
        ],
        -0.018,
        0.018,
        METAL,
      )
      .mark(
        [
          [-0.03, 0.012],
          [-0.014, 0.012],
          [-0.014, 0.0185],
          [-0.03, 0.0185],
        ],
        0.018,
        AMBER,
      );
    g.part("handguard")
      .prism(
        [
          [0.13, 0.032],
          [0.258, 0.032],
          [0.258, 0.018],
          [0.24, 0.006],
          [0.13, 0.006],
        ],
        -0.0225,
        0.0225,
        METAL,
        0.006,
      )
      .vents(0.15, 0.03, 3, 0.014, 0.024, 0.014, 0.0225);
    g.part("barrel").muzzle(0.255, 0.33, 0.055, 0.0125, DARK);
    g.rear(-0.075, -0.05, 0.083, 0.104);
    g.front(0.215, 0.083, 0.104);
    g.part("magazine")
      .prism(
        [
          [0.05, 0.002],
          [0.1, 0.002],
          [0.1, -0.19],
          [0.05, -0.19],
        ],
        -0.0125,
        0.0125,
        METAL,
      )
      .mark(
        [
          [0.068, -0.02],
          [0.082, -0.02],
          [0.082, -0.17],
          [0.068, -0.17],
        ],
        0.0125,
        AMBER,
      );
    grip(g, POLY);
    g.trigger(METAL);
    // Folding skeleton stock, shown open.
    g.part("buttstock")
      .box(-0.0125, 0.0125, 0.05, 0.076, -0.305, -0.088, METAL)
      .prism(
        [
          [-0.088, 0.052],
          [-0.088, 0.03],
          [-0.305, -0.034],
          [-0.305, -0.01],
        ],
        -0.0105,
        0.0105,
        METAL,
      )
      .prism(
        [
          [-0.3, 0.08],
          [-0.3, -0.036],
          [-0.312, -0.036],
          [-0.32, -0.026],
          [-0.32, 0.08],
        ],
        -0.0155,
        0.0155,
        DARK,
      );
    g.part("charging_handle").box(
      0.018,
      0.035,
      0.066,
      0.079,
      0.158,
      0.18,
      STEEL,
    );
    return g.finish({
      grip_r: [0, -0.05, -0.04],
      grip_l: [0, 0, 0.2],
      muzzle: [0, 0.055, 0.33],
      aim: [0, 0.104, -0.064],
      rail_top: [0, 0.091, 0.02],
    });
  },
  proc_svd() {
    const g = builder();
    g.part("upper_receiver").prism(
      [
        [-0.07, 0.028],
        [0.16, 0.028],
        [0.16, 0.07],
        [0.12, 0.078],
        [-0.055, 0.078],
        [-0.07, 0.066],
      ],
      -0.016,
      0.016,
      METAL,
      0.006,
    );
    g.part("lower_receiver")
      .prism(
        [
          [-0.06, 0.03],
          [0.13, 0.03],
          [0.13, 0.008],
          [0.115, 0],
          [-0.06, 0],
        ],
        -0.0165,
        0.0165,
        METAL,
      )
      .mark(
        [
          [-0.03, 0.012],
          [0.03, 0.018],
          [0.03, 0.0245],
          [-0.03, 0.02],
        ],
        0.0165,
        STEEL,
      );
    // Skeleton stock: comb, lower rail and butt around an open middle, with a cheek rest.
    g.part("buttstock")
      .prism(
        [
          [-0.068, 0.07],
          [-0.068, 0.032],
          [-0.34, 0.012],
          [-0.34, 0.054],
        ],
        -0.0155,
        0.0155,
        WOOD,
      )
      .prism(
        [
          [-0.066, -0.068],
          [-0.07, -0.094],
          [-0.34, -0.066],
          [-0.34, -0.03],
        ],
        -0.0155,
        0.0155,
        WOOD,
      )
      .box(-0.0155, 0.0155, -0.058, 0.05, -0.338, -0.3, WOOD)
      .box(-0.0163, 0.0163, -0.066, 0.056, -0.352, -0.337, DARK)
      .prism(
        [
          [-0.1, 0.06],
          [-0.112, 0.077],
          [-0.19, 0.075],
          [-0.205, 0.054],
        ],
        -0.0165,
        0.0165,
        DARK,
      );
    grip(g, WOOD, 0, 0.094);
    g.part("handguard")
      .prism(
        [
          [0.16, 0.072],
          [0.36, 0.068],
          [0.38, 0.058],
          [0.38, 0.028],
          [0.34, 0.019],
          [0.16, 0.012],
        ],
        -0.0195,
        0.0195,
        WOOD,
        0.0075,
      )
      .vents(0.205, 0.05, 3, 0.046, 0.055, 0.026, 0.0195);
    g.part("barrel")
      .tube(0.37, 0.73, 0.05, 0.008, DARK)
      .tube(0.37, 0.45, 0.068, 0.006, DARK)
      .prism(
        [
          [0.435, 0.04],
          [0.468, 0.04],
          [0.468, 0.06],
          [0.455, 0.078],
          [0.435, 0.078],
        ],
        -0.0095,
        0.0095,
        DARK,
      )
      .turn(
        [
          [0.715, 0.008],
          [0.725, 0.012],
          [0.78, 0.0135],
          [0.79, 0.0095],
        ],
        0.05,
        STEEL,
        8,
        0,
        [STEEL, SLOT],
      );
    g.front(0.69, 0.048, 0.09);
    g.part("rear_sight").box(-0.009, 0.009, 0.07, 0.086, 0.162, 0.19, DARK);
    g.part("magazine").prism(
      [
        [0.045, 0.002],
        [0.105, 0.002],
        [0.118, -0.06],
        [0.135, -0.11],
        [0.075, -0.118],
        [0.06, -0.06],
      ],
      -0.0135,
      0.0135,
      DARK,
    );
    g.trigger(METAL);
    g.part("charging_handle").box(
      -0.032,
      -0.0155,
      0.045,
      0.057,
      0.04,
      0.06,
      STEEL,
    );
    return g.finish({
      grip_r: [0, -0.047, -0.046],
      grip_l: [0, 0.008, 0.27],
      muzzle: [0, 0.05, 0.79],
      aim: [0, 0.092, 0.175],
      rail_top: [0, 0.078, 0.02],
    });
  },
  proc_m249() {
    const g = builder();
    g.part("upper_receiver")
      .prism(
        [
          [-0.07, 0.018],
          [0.22, 0.018],
          [0.22, 0.072],
          [0.21, 0.08],
          [-0.06, 0.08],
          [-0.07, 0.072],
        ],
        -0.022,
        0.022,
        METAL,
        0.0055,
      )
      .mark(
        [
          [0.0, 0.034],
          [0.17, 0.034],
          [0.162, 0.044],
          [0.0, 0.044],
        ],
        0.022,
        DARK,
      );
    g.part("feed_cover").prism(
      [
        [-0.03, 0.078],
        [0.18, 0.078],
        [0.18, 0.09],
        [0.15, 0.102],
        [0.02, 0.102],
        [-0.03, 0.093],
      ],
      -0.0225,
      0.0225,
      METAL,
      0.007,
    );
    g.part("lower_receiver").box(-0.0165, 0.0165, 0, 0.021, -0.07, 0.08, METAL);
    g.part("handguard")
      .prism(
        [
          [0.22, 0.05],
          [0.43, 0.05],
          [0.43, 0.026],
          [0.41, 0.018],
          [0.22, 0.012],
        ],
        -0.0235,
        0.0235,
        POLY,
        0.0075,
      )
      .box(-0.018, 0.018, 0.049, 0.072, 0.22, 0.4, DARK)
      .vents(0.24, 0.04, 4, 0.055, 0.0655, 0.02, 0.018);
    g.part("barrel")
      .tube(0.39, 0.605, 0.055, 0.0105, DARK)
      .tube(0.43, 0.55, 0.034, 0.0078, DARK)
      .muzzle(0.595, 0.65, 0.055, 0.0145, STEEL)
      // Carrying handle, folded beside the barrel so it stays under the sight line.
      .prism(
        [
          [0.262, 0.07],
          [0.274, 0.07],
          [0.274, 0.086],
          [0.345, 0.086],
          [0.345, 0.099],
          [0.262, 0.099],
        ],
        0.007,
        0.019,
        AMBER,
      );
    // Bipod folded back under the barrel.
    g.part("bipod").pair((s) =>
      g.prism(
        [
          [0.44, 0.012],
          [0.44, 0.022],
          [0.585, 0.036],
          [0.6, 0.028],
        ],
        s * 0.009,
        s * 0.017,
        STEEL,
      ),
    );
    g.part("buttstock")
      .prism(
        [
          [-0.068, 0.07],
          [-0.068, 0.024],
          [-0.16, 0.01],
          [-0.22, -0.024],
          [-0.285, -0.034],
          [-0.285, 0.056],
        ],
        -0.0175,
        0.0175,
        POLY,
        0.006,
      )
      .box(-0.019, 0.019, -0.036, 0.057, -0.3, -0.284, DARK)
      .mark(
        [
          [-0.265, -0.014],
          [-0.225, -0.004],
          [-0.17, 0.026],
          [-0.265, 0.026],
        ],
        0.0175,
        SLOT,
      );
    grip(g, POLY);
    g.part("magazine")
      .box(-0.035, 0.035, -0.12, 0, 0.07, 0.19, OLIVE, 0.007)
      .box(-0.0355, 0.0355, -0.07, -0.055, 0.0695, 0.1905, AMBER, 0);
    g.front(0.52, 0.056, 0.114);
    g.rear(-0.04, -0.012, 0.086, 0.114);
    g.trigger(METAL);
    g.part("charging_handle").box(
      -0.038,
      -0.021,
      0.04,
      0.053,
      0.02,
      0.045,
      STEEL,
    );
    return g.finish({
      grip_r: [0, -0.05, -0.04],
      grip_l: [0, 0.008, 0.32],
      muzzle: [0, 0.055, 0.65],
      aim: [0, 0.114, -0.027],
      rail_top: [0, 0.102, 0.06],
    });
  },
  // ---------------------------------------------------------------- Second World War
  proc_stg44() {
    const g = builder();
    g.part("lower_receiver")
      .prism(
        [
          [-0.06, 0.05],
          [0.2, 0.05],
          [0.2, 0.02],
          [0.15, -0.006],
          [-0.06, -0.006],
        ],
        -0.0185,
        0.0185,
        METAL,
      )
      .mark(
        [
          [0.075, 0.004],
          [0.13, 0.004],
          [0.15, 0.03],
          [0.075, 0.03],
        ],
        0.0185,
        DARK,
      );
    g.part("upper_receiver")
      .prism(
        [
          [-0.07, 0.048],
          [0.36, 0.048],
          [0.36, 0.078],
          [0.345, 0.088],
          [-0.055, 0.088],
          [-0.07, 0.076],
        ],
        -0.0172,
        0.0172,
        METAL,
        0.0065,
      )
      .turn(
        [
          [0.355, 0.0085],
          [0.485, 0.0085],
          [0.5, 0.005],
        ],
        0.077,
        STEEL,
      );
    g.part("handguard")
      .prism(
        [
          [0.2, 0.05],
          [0.33, 0.05],
          [0.33, 0.026],
          [0.315, 0.02],
          [0.2, 0.02],
        ],
        -0.0195,
        0.0195,
        METAL,
      )
      .vents(0.215, 0.032, 3, 0.028, 0.041, 0.016, 0.0195);
    g.part("barrel")
      .tube(0.35, 0.565, 0.052, 0.0085, DARK)
      .muzzle(0.555, 0.585, 0.052, 0.012, STEEL);
    // Hooded front sight.
    g.front(0.532, 0.05, 0.106, DARK, 0);
    g.hood(0.532, 0.106);
    g.rear(0.12, 0.155, 0.084, 0.106);
    g.part("magazine").prism(
      [
        [0.07, -0.004],
        [0.125, -0.004],
        [0.128, -0.06],
        [0.145, -0.13],
        [0.175, -0.22],
        [0.12, -0.232],
        [0.094, -0.14],
        [0.078, -0.06],
      ],
      -0.0125,
      0.0125,
      DARK,
    );
    grip(g, WOOD, -0.006, 0.096, 0.014);
    g.trigger(METAL);
    g.part("buttstock")
      .prism(
        [
          [-0.068, 0.078],
          [-0.068, 0.024],
          [-0.11, 0.014],
          [-0.298, -0.042],
          [-0.298, 0.054],
          [-0.18, 0.066],
        ],
        -0.0175,
        0.0175,
        WOOD,
        0.007,
      )
      .box(-0.0183, 0.0183, -0.044, 0.054, -0.31, -0.297, STEEL);
    g.part("charging_handle").box(
      0.0165,
      0.032,
      0.066,
      0.079,
      0.13,
      0.15,
      STEEL,
    );
    return g.finish({
      grip_r: [0, -0.054, -0.036],
      grip_l: [0, 0.018, 0.265],
      muzzle: [0, 0.052, 0.585],
      aim: [0, 0.106, 0.135],
      rail_top: [0, 0.088, 0.02],
    });
  },
  proc_garand() {
    const g = builder();
    g.part("buttstock")
      .prism(
        [
          [-0.098, 0.04],
          [-0.098, -0.03],
          [-0.15, -0.036],
          [-0.342, -0.076],
          [-0.342, 0.036],
          [-0.2, 0.04],
        ],
        -0.0195,
        0.0195,
        WOOD,
        0.008,
      )
      .box(-0.0203, 0.0203, -0.077, 0.036, -0.355, -0.341, STEEL)
      // The stock's belly runs into the grip.
      .prism(
        [
          [-0.05, 0.004],
          [-0.069, -0.056],
          [-0.12, -0.042],
          [-0.2, -0.046],
          [-0.2, 0.004],
        ],
        -0.0155,
        0.0155,
        WOOD,
        0.005,
      );
    wrist(g, WOOD);
    // The stock runs under the action; the steel receiver sits in it.
    g.part("lower_receiver").prism(
      [
        [-0.1, 0.04],
        [-0.06, 0.047],
        [0.12, 0.047],
        [0.12, 0],
        [-0.045, 0],
        [-0.1, -0.03],
      ],
      -0.02,
      0.02,
      WOOD,
      0.007,
    );
    g.part("upper_receiver")
      .prism(
        [
          [-0.055, 0.044],
          [0.13, 0.044],
          [0.13, 0.074],
          [0.115, 0.076],
          [-0.03, 0.076],
          [-0.055, 0.056],
        ],
        -0.0165,
        0.0165,
        METAL,
        0.006,
      )
      .mark(
        [
          [0.02, 0.055],
          [0.1, 0.055],
          [0.1, 0.068],
          [0.02, 0.068],
        ],
        0.0165,
        STEEL,
        -1,
      );
    g.rear(-0.04, -0.014, 0.068, 0.094);
    g.part("handguard").prism(
      [
        [0.12, 0.046],
        [0.47, 0.046],
        [0.47, 0.024],
        [0.12, 0],
      ],
      -0.02,
      0.02,
      WOOD,
      0.0075,
    );
    g.part("gas_tube")
      .prism(
        [
          [0.135, 0.045],
          [0.44, 0.045],
          [0.44, 0.068],
          [0.16, 0.075],
          [0.135, 0.07],
        ],
        -0.0165,
        0.0165,
        WALNUT,
        0.0065,
      )
      .box(-0.0205, 0.0205, 0.02, 0.07, 0.44, 0.47, STEEL, 0.006)
      .muzzle(0.465, 0.6, 0.037, 0.0095, STEEL);
    g.part("barrel")
      .tube(0.44, 0.59, 0.058, 0.0082, DARK)
      .muzzle(0.58, 0.61, 0.058, 0.0105, DARK);
    g.front(0.585, 0.055, 0.094);
    // The fixed magazine shows only as the belly ahead of the trigger guard.
    g.part("magazine").box(-0.014, 0.014, -0.016, 0.002, 0.035, 0.1, DARK, 0);
    g.trigger(METAL, 0.04);
    g.part("charging_handle").box(
      -0.033,
      -0.0155,
      0.049,
      0.062,
      0.07,
      0.09,
      STEEL,
    );
    return g.finish({
      grip_r: [0, -0.034, -0.058],
      grip_l: [0, 0.006, 0.3],
      muzzle: [0, 0.058, 0.61],
      aim: [0, 0.094, -0.027],
      rail_top: [0, 0.076, 0.02],
    });
  },
  proc_kar98k() {
    const g = builder();
    g.part("buttstock")
      .prism(
        [
          [-0.098, 0.036],
          [-0.098, -0.034],
          [-0.16, -0.042],
          [-0.362, -0.081],
          [-0.362, 0.026],
          [-0.2, 0.036],
        ],
        -0.0195,
        0.0195,
        WALNUT,
        0.008,
      )
      .box(-0.0203, 0.0203, -0.082, 0.026, -0.375, -0.361, STEEL)
      .drum(-0.25, -0.012, 0.0095, -0.0202, 0.0202, STEEL, 8, 0)
      // The stock's belly runs into the grip.
      .prism(
        [
          [-0.05, 0.004],
          [-0.069, -0.056],
          [-0.12, -0.042],
          [-0.2, -0.046],
          [-0.2, 0.004],
        ],
        -0.0155,
        0.0155,
        WALNUT,
        0.005,
      );
    wrist(g, WALNUT);
    g.part("lower_receiver").prism(
      [
        [-0.1, 0.036],
        [-0.06, 0.042],
        [0.14, 0.042],
        [0.14, 0],
        [-0.045, 0],
        [-0.1, -0.034],
      ],
      -0.02,
      0.02,
      WALNUT,
      0.007,
    );
    g.part("upper_receiver").turn(
      [
        [-0.085, 0.01],
        [-0.07, 0.0155],
        [0.12, 0.0155],
        [0.145, 0.011],
      ],
      0.054,
      METAL,
    );
    // Bolt handle: turned down on the right, with a round knob.
    g.part("charging_handle")
      .prism(
        [
          [-0.05, 0.046],
          [-0.036, 0.046],
          [-0.036, 0.058],
          [-0.05, 0.058],
        ],
        -0.042,
        -0.01,
        STEEL,
      )
      .drum(-0.043, 0.034, 0.0125, -0.053, -0.035, STEEL, 8, 0.004);
    g.part("handguard").prism(
      [
        [0.14, 0.044],
        [0.548, 0.044],
        [0.56, 0.036],
        [0.56, 0.026],
        [0.14, 0],
      ],
      -0.019,
      0.019,
      WALNUT,
      0.007,
    );
    g.part("gas_tube").prism(
      [
        [0.19, 0.043],
        [0.42, 0.043],
        [0.42, 0.064],
        [0.205, 0.068],
        [0.19, 0.06],
      ],
      -0.0155,
      0.0155,
      WALNUT,
      0.006,
    );
    g.part("barrel")
      .tube(0.13, 0.68, 0.054, 0.0078, DARK)
      .box(-0.0205, 0.0205, 0.016, 0.068, 0.418, 0.44, STEEL, 0.006)
      .box(-0.0205, 0.0205, 0.02, 0.0655, 0.545, 0.565, STEEL, 0.006)
      .muzzle(0.67, 0.7, 0.054, 0.0095, DARK);
    g.front(0.68, 0.052, 0.084);
    g.part("rear_sight").prism(
      [
        [0.15, 0.06],
        [0.225, 0.06],
        [0.225, 0.069],
        [0.17, 0.077],
        [0.15, 0.072],
      ],
      -0.0085,
      0.0085,
      DARK,
    );
    g.part("magazine").box(-0.0135, 0.0135, -0.014, 0.002, 0.04, 0.1, DARK, 0);
    g.trigger(METAL, 0.04);
    return g.finish({
      grip_r: [0, -0.034, -0.058],
      grip_l: [0, 0.005, 0.33],
      muzzle: [0, 0.054, 0.7],
      aim: [0, 0.084, 0.2],
      rail_top: [0, 0.069, 0.04],
    });
  },
  proc_thompson() {
    const g = builder();
    g.part("upper_receiver")
      .prism(
        [
          [-0.08, 0.028],
          [0.2, 0.028],
          [0.2, 0.072],
          [0.19, 0.08],
          [-0.05, 0.08],
          [-0.08, 0.064],
        ],
        -0.02,
        0.02,
        METAL,
        0.006,
      )
      .mark(
        [
          [0.055, 0.052],
          [0.12, 0.052],
          [0.12, 0.07],
          [0.055, 0.07],
        ],
        0.02,
        STEEL,
        -1,
      );
    g.part("lower_receiver")
      .prism(
        [
          [-0.07, 0.03],
          [0.172, 0.03],
          [0.172, 0.002],
          [0.12, -0.006],
          [0.05, 0],
          [-0.07, 0],
        ],
        -0.0165,
        0.0165,
        METAL,
      )
      .mark(
        [
          [-0.01, 0.01],
          [0.012, 0.01],
          [0.012, 0.017],
          [-0.01, 0.017],
        ],
        0.0165,
        STEEL,
      );
    g.part("buttstock")
      .prism(
        [
          [-0.078, 0.05],
          [-0.078, 0.006],
          [-0.12, -0.002],
          [-0.307, -0.062],
          [-0.307, 0.036],
          [-0.2, 0.042],
        ],
        -0.0175,
        0.0175,
        WOOD,
        0.007,
      )
      .box(-0.0183, 0.0183, -0.064, 0.036, -0.32, -0.306, STEEL);
    grip(g, WOOD);
    g.part("handguard").prism(
      [
        [0.2, 0.036],
        [0.355, 0.036],
        [0.36, 0.028],
        [0.36, 0.002],
        [0.34, -0.008],
        [0.22, -0.008],
        [0.2, 0.002],
      ],
      -0.021,
      0.021,
      WOOD,
      0.0085,
    );
    // Cooling rings and a stepped compensator: the gun's signature.
    g.part("barrel").tube(0.19, 0.43, 0.055, 0.0095, DARK);
    for (let i = 0; i < 4; i++)
      g.tube(0.215 + i * 0.026, 0.228 + i * 0.026, 0.055, 0.0165, METAL);
    g.box(-0.012, 0.012, 0.03, 0.05, 0.2, 0.352, METAL);
    g.muzzle(0.415, 0.46, 0.055, 0.0145, STEEL);
    g.front(0.438, 0.064, 0.095, DARK, 0);
    g.rear(-0.066, -0.042, 0.066, 0.095);
    g.part("magazine")
      .prism(
        [
          [0.13, 0.002],
          [0.165, 0.002],
          [0.165, -0.19],
          [0.13, -0.19],
        ],
        -0.0115,
        0.0115,
        DARK,
      )
      .mark(
        [
          [0.143, -0.02],
          [0.152, -0.02],
          [0.152, -0.17],
          [0.143, -0.17],
        ],
        0.0115,
        METAL.map((n) => n * 1.3),
      );
    g.trigger(METAL);
    g.part("charging_handle").box(
      -0.034,
      -0.019,
      0.055,
      0.07,
      0.06,
      0.08,
      STEEL,
    );
    return g.finish({
      grip_r: [0, -0.05, -0.04],
      grip_l: [0, -0.01, 0.28],
      muzzle: [0, 0.055, 0.46],
      aim: [0, 0.095, -0.054],
      rail_top: [0, 0.08, 0],
    });
  },
  proc_mp40() {
    const g = builder();
    g.part("upper_receiver")
      .turn(
        [
          [-0.108, 0.013],
          [-0.098, 0.0185],
          [0.2, 0.0185],
          [0.225, 0.013],
        ],
        0.055,
        METAL,
      )
      .mark(
        [
          [0.06, 0.05],
          [0.12, 0.05],
          [0.12, 0.06],
          [0.06, 0.06],
        ],
        0.0175,
        STEEL,
        -1,
      );
    g.part("lower_receiver").prism(
      [
        [-0.09, 0.044],
        [0.19, 0.044],
        [0.19, 0.018],
        [0.06, 0],
        [-0.075, 0],
        [-0.09, 0.012],
      ],
      -0.0165,
      0.0165,
      BAKELITE.map((n) => n * 0.78),
      0.006,
    );
    g.part("mag_housing").prism(
      [
        [0.188, 0.05],
        [0.236, 0.05],
        [0.238, -0.04],
        [0.188, -0.04],
      ],
      -0.0145,
      0.0145,
      METAL,
    );
    // The fore-end the support hand holds, and the resting bar under the barrel.
    g.part("handguard").prism(
      [
        [0.236, 0.042],
        [0.33, 0.042],
        [0.33, 0.022],
        [0.32, 0.012],
        [0.236, 0.012],
      ],
      -0.0165,
      0.0165,
      BAKELITE,
      0.006,
    );
    g.part("barrel")
      .tube(0.215, 0.47, 0.055, 0.0085, DARK)
      .prism(
        [
          [0.33, 0.024],
          [0.418, 0.024],
          [0.43, 0.032],
          [0.43, 0.05],
          [0.33, 0.05],
        ],
        -0.0045,
        0.0045,
        DARK,
      )
      .muzzle(0.462, 0.49, 0.055, 0.0125, STEEL);
    g.front(0.45, 0.054, 0.09, DARK, 0);
    g.hood(0.45, 0.09);
    g.rear(0.02, 0.044, 0.066, 0.09);
    g.part("magazine")
      .prism(
        [
          [0.197, -0.036],
          [0.229, -0.036],
          [0.229, -0.22],
          [0.197, -0.22],
        ],
        -0.0105,
        0.0105,
        DARK,
      )
      .mark(
        [
          [0.209, -0.05],
          [0.217, -0.05],
          [0.217, -0.2],
          [0.209, -0.2],
        ],
        0.0105,
        METAL.map((n) => n * 1.3),
      );
    grip(g, BAKELITE, 0, 0.095);
    g.trigger(METAL);
    // Folding stock, shown open: two struts and the butt plate.
    g.part("buttstock")
      .pair((s) =>
        g.prism(
          [
            [-0.08, 0.036],
            [-0.08, 0.02],
            [-0.332, 0.004],
            [-0.332, 0.018],
          ],
          s * 0.0085,
          s * 0.0155,
          METAL,
        ),
      )
      .prism(
        [
          [-0.33, 0.052],
          [-0.33, -0.05],
          [-0.342, -0.05],
          [-0.346, 0.0],
          [-0.342, 0.052],
        ],
        -0.0165,
        0.0165,
        STEEL,
      );
    g.part("charging_handle").box(
      0.0165,
      0.034,
      0.049,
      0.061,
      0.1,
      0.118,
      STEEL,
    );
    return g.finish({
      grip_r: [0, -0.048, -0.04],
      grip_l: [0, 0, 0.28],
      muzzle: [0, 0.055, 0.49],
      aim: [0, 0.09, 0.03],
      rail_top: [0, 0.073, 0],
    });
  },
  proc_mg42() {
    const g = builder();
    g.part("upper_receiver").prism(
      [
        [-0.08, 0.018],
        [0.2, 0.018],
        [0.2, 0.086],
        [-0.055, 0.086],
        [-0.08, 0.07],
      ],
      -0.0225,
      0.0225,
      METAL,
      0.006,
    );
    g.part("feed_cover").prism(
      [
        [-0.02, 0.084],
        [0.16, 0.084],
        [0.16, 0.094],
        [0.145, 0.1],
        [0.0, 0.1],
        [-0.02, 0.092],
      ],
      -0.0235,
      0.0235,
      METAL,
      0.006,
    );
    g.part("lower_receiver").box(-0.0165, 0.0165, 0, 0.021, -0.07, 0.06, METAL);
    // Barrel shroud with its long cooling slots.
    g.part("handguard")
      .box(-0.0205, 0.0205, 0.03, 0.08, 0.198, 0.62, METAL, 0.0095)
      .vents(0.232, 0.076, 5, 0.046, 0.064, 0.042, 0.0205);
    g.part("barrel").turn(
      [
        [0.615, 0.0125],
        [0.65, 0.0125],
        [0.69, 0.0205],
        [0.7, 0.0205],
      ],
      0.055,
      STEEL,
      8,
      0,
      [STEEL, SLOT],
    );
    g.part("bipod").pair((s) =>
      g.prism(
        [
          [0.36, 0.006],
          [0.348, 0.016],
          [0.592, 0.034],
          [0.604, 0.024],
        ],
        s * 0.0085,
        s * 0.0165,
        DARK,
      ),
    );
    // Fishtail stock.
    g.part("buttstock").prism(
      [
        [-0.078, 0.07],
        [-0.078, 0.026],
        [-0.17, 0.014],
        [-0.24, 0.002],
        [-0.3, -0.038],
        [-0.33, -0.04],
        [-0.33, 0.07],
        [-0.29, 0.07],
        [-0.21, 0.056],
      ],
      -0.018,
      0.018,
      WOOD,
      0.0065,
    );
    grip(g, WOOD, 0, 0.09);
    // Fifty-round belt drum on the left of the feed.
    g.part("magazine")
      .drum(0.09, 0.012, 0.062, 0.022, 0.092, OLIVE, 10, 0.009)
      .drum(0.09, 0.012, 0.018, 0.09, 0.0935, AMBER, 8, 0);
    g.front(0.6, 0.076, 0.116);
    g.rear(0.14, 0.172, 0.094, 0.116);
    g.trigger(METAL);
    g.part("charging_handle").box(-0.042, -0.021, 0.04, 0.055, 0, 0.03, STEEL);
    return g.finish({
      grip_r: [0, -0.045, -0.04],
      grip_l: [0, 0.022, 0.33],
      muzzle: [0, 0.055, 0.7],
      aim: [0, 0.116, 0.155],
      rail_top: [0, 0.1, 0.03],
    });
  },
  // ---------------------------------------------------------------- Optics
  // Open reflex window: the HUD draws the dot, so nothing may cross the glass.
  att_red_dot_t2() {
    const g = builder();
    g.part("riser_mount")
      .prism(
        [
          [-0.028, 0],
          [0.028, 0],
          [0.022, 0.0155],
          [-0.022, 0.0155],
        ],
        -0.0135,
        0.0135,
        DARK,
      )
      .box(-0.0185, -0.012, 0.004, 0.013, -0.008, 0.008, AMBER);
    g.part("optic_housing")
      .pair((s) =>
        g.prism(
          [
            [-0.013, 0.013],
            [0.02, 0.013],
            [0.013, 0.0495],
            [-0.009, 0.0495],
          ],
          s * 0.0145,
          s * 0.0185,
          METAL,
        ),
      )
      .box(-0.0185, 0.0185, 0.0475, 0.052, -0.011, 0.015, METAL)
      .box(-0.0185, 0.0185, 0.012, 0.0165, -0.013, 0.02, METAL);
    return g.finish({ aim: [0, 0.031, 0] });
  },
  att_acog_scope() {
    const g = builder();
    g.part("base_mount").prism(
      [
        [-0.033, 0],
        [0.033, 0],
        [0.026, 0.018],
        [-0.026, 0.018],
      ],
      -0.0135,
      0.0135,
      DARK,
    );
    g.part("scope_tube")
      .turn(
        [
          [-0.058, 0.0155],
          [-0.05, 0.0185],
          [-0.03, 0.0185],
          [-0.018, 0.015],
          [0.016, 0.015],
          [0.03, 0.0215],
          [0.056, 0.0215],
          [0.065, 0.018],
        ],
        0.034,
        METAL,
        8,
        0,
        [GLASS, GLASS],
      )
      .box(-0.0075, 0.0075, 0.045, 0.0555, -0.01, 0.01, DARK)
      .box(-0.004, 0.004, 0.0545, 0.0575, 0.022, 0.054, AMBER);
    return g.finish({ aim: [0, 0.032, -0.024] });
  },
  att_lpvo_scope() {
    const g = builder();
    g.part("cantilever_mount")
      .box(-0.013, 0.013, 0, 0.01, -0.042, 0.042, DARK)
      .pair((s) =>
        g.box(
          -0.0165,
          0.0165,
          0.008,
          0.05,
          s * 0.03 - 0.006,
          s * 0.03 + 0.006,
          DARK,
        ),
      );
    g.part("scope_body")
      .turn(
        [
          [-0.082, 0.0165],
          [-0.074, 0.019],
          [-0.052, 0.019],
          [-0.042, 0.0135],
          [0.044, 0.0135],
          [0.066, 0.021],
          [0.096, 0.021],
          [0.102, 0.0175],
        ],
        0.0315,
        METAL,
        8,
        0,
        [GLASS, GLASS],
      )
      .box(-0.0085, 0.0085, 0.043, 0.0555, -0.0095, 0.0095, METAL)
      .box(-0.028, -0.012, 0.023, 0.04, -0.0095, 0.0095, METAL)
      .turn(
        [
          [-0.05, 0.0165],
          [-0.044, 0.0165],
        ],
        0.0315,
        AMBER,
      );
    return g.finish({ aim: [0, 0.0315, -0.042] });
  },
  // A long plain scope on two rings, for the Kar98k and the SVD.
  proc_scope() {
    const g = builder();
    g.part("scope_body")
      .turn(
        [
          [-0.145, 0.0155],
          [-0.138, 0.0175],
          [-0.112, 0.0175],
          [-0.1, 0.0125],
          [0.1, 0.0125],
          [0.122, 0.0195],
          [0.158, 0.0195],
          [0.165, 0.0165],
        ],
        0.034,
        METAL,
        8,
        0,
        [GLASS, GLASS],
      )
      .box(-0.0085, 0.0085, 0.044, 0.06, -0.01, 0.012, DARK)
      .box(-0.03, -0.011, 0.026, 0.042, -0.01, 0.012, DARK);
    g.part("scope_mount").pair((s) =>
      g.box(
        -0.0145,
        0.0145,
        0,
        0.044,
        s * 0.065 - 0.0105,
        s * 0.065 + 0.0105,
        STEEL,
      ),
    );
    return g.finish({ aim: [0, 0.034, -0.15] });
  },
};

const built = new Map();
// The built model for a name.
export function procModel(name) {
  if (!built.has(name)) built.set(name, GUNS[name]());
  return built.get(name);
}
