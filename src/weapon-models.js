// Weapon meshes as packed position/normal/colour vertices: the gun models (see
// a2b-guns.js), the reflex dot, the muzzle flash and, in gameplay, the hands. Named part ranges
// let the reload animation move components without rebuilding topology.
import { characterStyle } from "./model-style.js";
import { buildHands, shapeHelpers } from "./viewmodel-hands.js";
import { A2B_GUNS, emitA2B, describe, a2bShapes } from "./a2b-guns.js";

const FINISH_TINT = { sand: [0.49, 0.4, 0.27], olive: [0.28, 0.33, 0.22] };

export function weaponMesh(
  index,
  finish = "graphite",
  optic = "iron",
  firing = false,
  hands = false,
  classId = ["assault", "engineer", "assault", "recon", "support"][index],
  team = 0,
  // Aimed-down-sights variant: leaves out the stock behind the sights.
  aimed = false,
) {
  const out = [],
    parts = [];
  // Record contiguous float ranges belonging to independently movable components.
  const part = (name, fn) => {
    const start = out.length;
    fn();
    parts.push({ name, start, end: out.length });
  };
  // Compute a flat-shaded face normal and emit three interleaved vertices.
  function tri(a, b, c, col) {
    const u = b.map((v, i) => v - a[i]),
      v = c.map((n, i) => n - a[i]);
    const n = [
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    ];
    const l = Math.hypot(...n) || 1;
    for (const p of [a, b, c]) out.push(...p, ...n.map((x) => x / l), ...col);
  }
  // Extrude a side silhouette (z,y) across a width.
  function profile(points, width, col, cx = 0) {
    for (const side of [-1, 1]) {
      const ps = points.map(([z, y]) => [cx + (side * width) / 2, y, z]);
      for (let i = 1; i < ps.length - 1; i++)
        side > 0
          ? tri(ps[0], ps[i], ps[i + 1], col)
          : tri(ps[0], ps[i + 1], ps[i], col);
    }
    for (let i = 0; i < points.length; i++) {
      const a = points[i],
        b = points[(i + 1) % points.length];
      const p = [cx - width / 2, a[1], a[0]],
        q = [cx + width / 2, a[1], a[0]],
        r = [cx + width / 2, b[1], b[0]],
        s = [cx - width / 2, b[1], b[0]];
      tri(p, q, r, col);
      tri(p, r, s, col);
    }
  }
  const gun = A2B_GUNS[index],
    tint = FINISH_TINT[finish];
  const info = emitA2B(index, optic, tint && { tint }, tri, part, aimed, hands);
  // The reflex sight's dot is drawn by the HUD at the point of aim (see Hud.frame): a real dot
  // is collimated, so it sits on the target rather than on the glass.
  // A brief muzzle flash on the firing variant, at the barrel tip.
  if (firing) {
    const [, y, tip] = info.muzzle;
    // A layered flash: a wide orange bloom, a long forward jet, and a white-hot core, with
    // the short vertical vents a flash hider throws.
    const jet = (length, half, width, color, back = 0.01) =>
      profile(
        [
          [tip + back, y],
          [tip - length * 0.28, y + half],
          [tip - length, y],
          [tip - length * 0.28, y - half],
        ],
        width,
        color,
      );
    jet(0.2, 0.062, 0.11, [1, 0.5, 0.12]);
    jet(0.36, 0.026, 0.035, [1, 0.74, 0.28]);
    jet(0.13, 0.03, 0.045, [1, 0.96, 0.78]);
    profile(
      [
        [tip - 0.015, y + 0.11],
        [tip - 0.05, y],
        [tip - 0.015, y - 0.11],
        [tip + 0.01, y],
      ],
      0.014,
      [1, 0.66, 0.2],
    );
  }
  // Hands appear only in gameplay meshes; armory previews show the weapon by itself.
  // The support hand's magazine grip is kept as a same-topology alternate for reloads.
  let sink = out,
    supportAlt = null;
  if (hands)
    ({ supportAlt } = buildHands(
      (a, na, b, nb, c, nc, col) =>
        sink.push(
          ...a,
          ...na,
          ...col,
          ...b,
          ...nb,
          ...col,
          ...c,
          ...nc,
          ...col,
        ),
      part,
      {
        kind: gun.kind,
        outfit: characterStyle(classId),
        team,
        shapes: a2bShapes(index, shapeHelpers),
        key: gun.model,
        aimed,
      },
      (fn) => {
        const kept = sink;
        sink = [];
        fn();
        const captured = sink;
        sink = kept;
        return captured;
      },
    ));
  const result = new Float32Array(out);
  result.parts = parts;
  if (info.coverPivot) result.coverPivot = info.coverPivot;
  if (supportAlt) result.supportAlt = new Float32Array(supportAlt);
  return result;
}

// Draw the same mesh into a 2D canvas for a lightweight static armory preview, with a small
// depth-buffered rasterizer (twice the canvas resolution, averaged down) instead of a second
// WebGL context.
export function previewWeapon(canvas, index, finish, optic) {
  const ctx = canvas.getContext("2d"),
    mesh = weaponMesh(index, finish, optic);
  const w = canvas.width,
    h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  // A three-quarter side view, scaled so the longest rifle fits the canvas and a short gun is
  // never drawn larger than the original fixed scale.
  const flat = (i) => [
    -mesh[i + 2] + mesh[i] * 0.36,
    -mesh[i + 1] + mesh[i] * 0.2,
  ];
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity;
  for (let i = 0; i < mesh.length; i += 9) {
    const [x, y] = flat(i);
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  const scale = Math.min(
      w * 0.64,
      (w * 0.92) / (x1 - x0),
      (h * 0.88) / (y1 - y0),
    ),
    ox = w / 2 - ((x0 + x1) / 2) * scale,
    oy = h / 2 - ((y0 + y1) / 2) * scale;
  const S = 2,
    W = w * S,
    depth = new Float32Array(W * h * S).fill(-Infinity),
    shade = new Float32Array(W * h * S * 3);
  for (let i = 0; i < mesh.length; i += 27) {
    // Depth runs along the direction the slanted projection above looks down.
    const [a, b, c] = [i, i + 9, i + 18].map((k) => {
      const [x, y] = flat(k);
      return [
        (ox + x * scale) * S,
        (oy + y * scale) * S,
        mesh[k] + mesh[k + 1] * 0.2 + mesh[k + 2] * 0.36,
      ];
    });
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-9) continue;
    const light =
      0.64 +
      0.36 *
        Math.max(0, mesh[i + 3] * 0.5 + mesh[i + 4] * 0.8 + mesh[i + 5] * 0.3);
    const top = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))),
      bottom = Math.min(h * S - 1, Math.ceil(Math.max(a[1], b[1], c[1]))),
      left = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))),
      right = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    for (let py = top; py <= bottom; py++)
      for (let px = left; px <= right; px++) {
        const x = px + 0.5,
          y = py + 0.5,
          u = ((b[0] - x) * (c[1] - y) - (b[1] - y) * (c[0] - x)) / area,
          v = ((c[0] - x) * (a[1] - y) - (c[1] - y) * (a[0] - x)) / area;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const d = u * a[2] + v * b[2] + (1 - u - v) * c[2],
          at = py * W + px;
        if (d <= depth[at]) continue;
        depth[at] = d;
        for (let k = 0; k < 3; k++) shade[at * 3 + k] = mesh[i + 6 + k] * light;
      }
  }
  const image = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const sum = [0, 0, 0];
      let hit = 0;
      for (let q = 0; q < S * S; q++) {
        const at = (y * S + Math.floor(q / S)) * W + x * S + (q % S);
        if (depth[at] === -Infinity) continue;
        hit++;
        for (let k = 0; k < 3; k++) sum[k] += shade[at * 3 + k];
      }
      if (!hit) continue;
      const o = (y * w + x) * 4;
      for (let k = 0; k < 3; k++) image.data[o + k] = (sum[k] / hit) * 255;
      image.data[o + 3] = (hit / (S * S)) * 255;
    }
  ctx.putImageData(image, 0, 0);
}

// Height of the sight line above the viewmodel origin, for aiming down sights.
export const weaponSight = (index, optic) => describe(index, optic).sightHeight;
// The sight point itself (height, sideways offset and depth), for aiming down sights.
export const weaponAim = (index, optic) => {
  const { aim } = describe(index, optic);
  return { height: aim[1], x: aim[0], z: aim[2] };
};
