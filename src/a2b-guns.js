// The gun models (see proc-guns.js) placed in the viewmodel frame, plus everything the rest of
// the game needs to hold and aim them: the collision shapes the hands are posed against, the
// sight line used for aiming down sights, and the muzzle position.
//
// Model space: metres, +Y up, +Z toward the muzzle. Viewmodel space: +Y up, -Z toward the
// muzzle. Every gun is scaled by A2B_SCALE (the same "chunkier than life" factor as the hand
// rig) and moved so its firing-grip socket sits at one fixed place, which keeps the firing arm
// and the hip framing where they were tuned. (The A2B names date from the Project A2B pack
// whose proportions the first five guns keep.)
import { procModel, QUANTUM } from "./proc-guns.js";

export const A2B_SCALE = 1.32;
// Per weapon index: model, hand kind, and the built-in optic (the marksman rifle's scope).
export const A2B_GUNS = Object.freeze([
  { model: "carbine_m4", kind: "rifle" },
  { model: "smg_mp5", kind: "smg" },
  { model: "demo_pistol", kind: "pistol" },
  { model: "br_scar_h", kind: "dmr", optic: "att_lpvo_scope" },
  { model: "lmg_m60", kind: "lmg" },
  // `optics: false` keeps period guns on their own sights.
  { model: "proc_ak74", kind: "rifle" },
  { model: "proc_stg44", kind: "rifle", optics: false },
  { model: "proc_garand", kind: "rifle", optics: false },
  { model: "proc_thompson", kind: "smg", optics: false },
  { model: "proc_mp40", kind: "smg", optics: false },
  { model: "proc_ump45", kind: "smg" },
  { model: "proc_kar98k", kind: "dmr", optic: "proc_scope", optics: false },
  { model: "proc_svd", kind: "dmr", optic: "proc_scope", optics: false },
  { model: "proc_mg42", kind: "lmg", optics: false },
  { model: "proc_m249", kind: "lmg" },
]);
const OPTICS = { reflex: "att_red_dot_t2", scope: "att_acog_scope" };
// Firing-grip socket targets: the palm centre on the procedural rifle and pistol grips.
const GRIP_AT = { rifle: [0, -0.105, 0.131], pistol: [0, -0.045, 0.106] };
// Model parts that the reload animation moves, by the names it animates.
const ROLES = {
  magazine: "magazine",
  slide: "slide",
  charging_handle: "bolt",
  feed_cover: "cover",
};
// Body parts whose neutral planes take the cosmetic finish; see `finished`.
const FURNITURE =
  /^(handguard|buttstock|stock|pistol_grip|upper_receiver|lower_receiver|receiver|frame|feed_cover)$/;

// A plane's colour under a cosmetic finish: the blue-grey planes take the tint, keeping their
// relative shading. Warm materials, paler steel and the near-black slots stay as they are.
function finished(c, tint) {
  const lum = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  if (c[2] < c[0] * 1.25 || lum < 0.1) return c;
  const s = Math.min(1.5, lum / 0.36);
  return tint.map((n) => Math.min(1, n * s));
}

// Model metres to viewmodel units for one gun.
function placer(gun) {
  const { sockets } = procModel(gun.model),
    g = sockets.grip_r,
    at = GRIP_AT[gun.kind === "pistol" ? "pistol" : "rifle"],
    k = A2B_SCALE;
  return ([x, y, z]) => [
    -(x - g[0]) * k + at[0],
    (y - g[1]) * k + at[1],
    -(z - g[2]) * k + at[2],
  ];
}
const vertex = (m, i) => [
  m.pos[i * 3] * QUANTUM,
  m.pos[i * 3 + 1] * QUANTUM,
  m.pos[i * 3 + 2] * QUANTUM,
];

// How far behind the firing grip a held long gun is drawn, in viewmodel units.
const STOCK_IN_VIEW = 0.2;
// How far behind the sight an aimed gun is closed off: inside EYE_RELIEF less the near plane.
const SECTION_BEHIND_SIGHT = 0.115;
// Emit the part of a solid ahead of the plane z = \`limit\`, and a flat cap over the cut.
function sever(faces, limit, tri) {
  const rim = [];
  for (const [a, b, c, color] of faces) {
    const kept = [];
    for (const [p, q] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      if (p[2] <= limit) kept.push(p);
      if (p[2] <= limit === q[2] <= limit) continue;
      const f = (limit - p[2]) / (q[2] - p[2]),
        at = p.map((n, k) => n + (q[k] - n) * f);
      kept.push(at);
      rim.push([at, color]);
    }
    for (let i = 1; i < kept.length - 1; i++)
      tri(kept[0], kept[i], kept[i + 1], color);
  }
  // Each cut face left one edge of the rim, and a solid's section is convex, so a fan from its
  // middle covers it. The cap takes the darkest of the solid's planes.
  if (rim.length < 6) return;
  const middle = [0, 1, 2].map(
      (k) => rim.reduce((n, [p]) => n + p[k], 0) / rim.length,
    ),
    dark = rim
      .map(([, c]) => c)
      .reduce((a, b) => (a[1] + a[2] < b[1] + b[2] ? a : b));
  for (let i = 0; i < rim.length; i += 2) {
    let a = rim[i][0],
      b = rim[i + 1][0];
    const turn =
      (a[0] - middle[0]) * (b[1] - middle[1]) -
      (a[1] - middle[1]) * (b[0] - middle[0]);
    if (turn < 0) [a, b] = [b, a];
    tri(middle, a, b, dark);
  }
}
// The optic fitted for a cosmetic choice, or null for iron sights. Pistols take none.
function opticFor(index, optic) {
  const gun = A2B_GUNS[index];
  if (gun.optic) return gun.optic;
  if (gun.kind === "pistol" || gun.optics === false) return null;
  return OPTICS[optic] || null;
}

// Emit a gun's triangles through `tri(a, b, c, colour)`, with animated components wrapped in
// `part(name, fn)` so they occupy contiguous ranges. Returns metadata for posing and effects.
// `aimed` drops every solid entirely behind the rear sight: aiming down sights puts the eye
// just above the stock of these slim guns, where it would fill the bottom of the view.
// `held` (first person) also drops the butt of the stock, which would otherwise reach back
// past the camera and fill the corner of the view.
export function emitA2B(
  index,
  optic,
  finish,
  tri,
  part,
  aimed = false,
  held = false,
) {
  const gun = A2B_GUNS[index],
    place = placer(gun),
    m = procModel(gun.model),
    mount = opticFor(index, optic);
  const tint = finish && finish.tint,
    cut = Math.min(
      aimed ? describe(index, optic).aim[2] + 0.02 : Infinity,
      held && gun.kind !== "pistol"
        ? GRIP_AT.rifle[2] + STOCK_IN_VIEW
        : Infinity,
    );
  // Where the sight sits far forward the receiver runs on past the eye: close it off just
  // ahead of the near plane, which would otherwise slice it open.
  const section = aimed
    ? describe(index, optic).aim[2] + SECTION_BEHIND_SIGHT
    : Infinity;
  const emitPart = (model, p, offset = [0, 0, 0]) => {
    for (const { t0, tn } of model.solids) {
      if (t0 < p.t0 || t0 >= p.t0 + p.tn) continue;
      const faces = [];
      let front = Infinity,
        back = -Infinity;
      for (let t = t0; t < t0 + tn; t++) {
        const v = [0, 1, 2].map((j) =>
          place(
            vertex(model, model.idx[t * 3 + j]).map((n, i) => n + offset[i]),
          ),
        );
        front = Math.min(front, v[0][2], v[1][2], v[2][2]);
        back = Math.max(back, v[0][2], v[1][2], v[2][2]);
        let c = [0, 1, 2].map((j) => model.col[t * 3 + j] / 255);
        if (tint && FURNITURE.test(p.name)) c = finished(c, tint);
        faces.push([...v, c]);
      }
      if (front > cut) continue;
      if (back > section) sever(faces, section, tri);
      else for (const face of faces) tri(...face);
    }
  };
  // The optic rides the top rail; on the LMG that rail is on the feed cover, so it opens with it.
  const emitOptic = () => {
    if (!mount) return;
    const o = procModel(mount);
    for (const p of o.parts) emitPart(o, p, m.sockets.rail_top);
  };
  const roles = new Map();
  for (const p of m.parts) {
    if (mount && p.name === "rear_sight") continue;
    const role = ROLES[p.name];
    if (role && !roles.has(role)) roles.set(role, p);
    else emitPart(m, p);
  }
  const cover = roles.get("cover");
  if (!cover) emitOptic();
  for (const [role, p] of roles)
    part(role, () => {
      emitPart(m, p);
      if (role === "cover") emitOptic();
    });
  return describe(index, optic);
}

// Sight line, muzzle and feed-cover hinge in viewmodel units, for one weapon and optic.
export function describe(index, optic) {
  const gun = A2B_GUNS[index],
    place = placer(gun),
    m = procModel(gun.model),
    mount = opticFor(index, optic);
  const aim = mount
    ? place(
        procModel(mount).sockets.aim.map((n, i) => n + m.sockets.rail_top[i]),
      )
    : place(m.sockets.aim);
  const result = {
    aim,
    sightHeight: aim[1],
    muzzle: place(m.sockets.muzzle),
    coverPivot: null,
  };
  const cover = m.parts.find((p) => ROLES[p.name] === "cover");
  if (cover) {
    const b = bounds(m, [cover], place);
    // Hinged at its front edge (the more negative z), along the top.
    result.coverPivot = [b.max[1], b.min[2]];
  }
  return result;
}

function bounds(m, parts, place, keep = () => true) {
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (const p of parts)
    for (let i = p.v0; i < p.v0 + p.vn; i++) {
      const raw = vertex(m, i);
      if (!keep(raw)) continue;
      const v = place(raw);
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], v[k]);
        max[k] = Math.max(max[k], v[k]);
      }
    }
  return { min, max };
}
const points = (m, parts, place, keep = () => true) => {
  const out = [];
  for (const p of parts)
    for (let i = p.v0; i < p.v0 + p.vn; i++) {
      const raw = vertex(m, i);
      if (keep(raw)) out.push(place(raw));
    }
  return out;
};
// Long axis of a cloud in the y-z plane (grips and magazines lean back), from its top end to
// its bottom end, with half its depth across that axis and half its width.
function column(pts) {
  const n = pts.length,
    my = pts.reduce((s, p) => s + p[1], 0) / n,
    mz = pts.reduce((s, p) => s + p[2], 0) / n;
  let yy = 0,
    zz = 0,
    yz = 0;
  for (const p of pts) {
    yy += (p[1] - my) ** 2;
    zz += (p[2] - mz) ** 2;
    yz += (p[1] - my) * (p[2] - mz);
  }
  const angle = 0.5 * Math.atan2(2 * yz, yy - zz);
  let d = [Math.cos(angle), Math.sin(angle)];
  // Point downward; a level column (a flush rifle magazine) points to the rear.
  if (d[0] > 1e-6 || (d[0] > -1e-6 && d[1] < 0)) d = [-d[0], -d[1]];
  const e = [-d[1], d[0]];
  let t0 = Infinity,
    t1 = -Infinity,
    across = 0,
    hw = 0;
  for (const p of pts) {
    const y = p[1] - my,
      z = p[2] - mz,
      t = y * d[0] + z * d[1];
    t0 = Math.min(t0, t);
    t1 = Math.max(t1, t);
    across = Math.max(across, Math.abs(y * e[0] + z * e[1]));
    hw = Math.max(hw, Math.abs(p[0]));
  }
  const at = (t) => [0, my + d[0] * t, mz + d[1] * t];
  return { top: at(t0), bottom: at(t1), hw, hd: across, length: t1 - t0 };
}

// Boxes along a part, one per 6 cm of length, so a long receiver with a tall rear section
// does not wrap the slim handguard in empty space the fingers would have to stop on.
function slices(m, p, place) {
  const all = bounds(m, [p], place),
    n = Math.max(1, Math.round((all.max[2] - all.min[2]) / 0.06)),
    step = (all.max[2] - all.min[2]) / n,
    boxes = [];
  // Work from the part's triangles, not just its vertices: a long flat-sided part has
  // vertices only at its ends, and its surface still passes through every slice between.
  const tris = [];
  for (let t = p.t0; t < p.t0 + p.tn; t++)
    tris.push([0, 1, 2].map((k) => place(vertex(m, m.idx[t * 3 + k]))));
  for (let i = 0; i < n; i++) {
    const z0 = all.min[2] + i * step,
      z1 = z0 + step;
    const b = {
      min: [Infinity, Infinity, z0],
      max: [-Infinity, -Infinity, z1],
    };
    const take = (v) => {
      for (const a of [0, 1]) {
        b.min[a] = Math.min(b.min[a], v[a]);
        b.max[a] = Math.max(b.max[a], v[a]);
      }
    };
    for (const tri of tris)
      for (let k = 0; k < 3; k++) {
        const u = tri[k],
          v = tri[(k + 1) % 3];
        if (u[2] >= z0 - 1e-6 && u[2] <= z1 + 1e-6) take(u);
        // Where this edge crosses either face of the slice.
        for (const z of [z0, z1]) {
          if ((u[2] - z) * (v[2] - z) >= 0) continue;
          const f = (z - u[2]) / (v[2] - u[2]);
          take([u[0] + (v[0] - u[0]) * f, u[1] + (v[1] - u[1]) * f]);
        }
      }
    if (b.min[0] <= b.max[0]) boxes.push(b);
  }
  return boxes;
}

// Where the support hand holds a long gun: the handguard part, or (on the SCAR, which has none)
// the receiver around the support socket.
function handguardBounds(m, place) {
  const own = m.parts.filter((p) => p.name === "handguard");
  if (own.length) return bounds(m, own, place);
  const [, y, z] = m.sockets.grip_l;
  return bounds(
    m,
    m.parts.filter((p) => p.name === "upper_receiver"),
    place,
    (v) => Math.abs(v[2] - z) < 0.1 && v[1] < y + 0.05,
  );
}

// Collision shapes for the hand solver (see shapeHelpers in viewmodel-hands.js), measured
// from the model. `helpers` supplies that module's box builders.
export function a2bShapes(index, { aabb, slab }) {
  const gun = A2B_GUNS[index],
    place = placer(gun),
    m = procModel(gun.model),
    s = m.sockets,
    pistol = gun.kind === "pistol";
  const named = (re) => m.parts.filter((p) => re.test(p.name));
  const box = (b, pad = 0) =>
    aabb(
      b.min[0] - pad,
      b.max[0] + pad,
      b.min[1] - pad,
      b.max[1] + pad,
      b.min[2] - pad,
      b.max[2] + pad,
    );
  const triggerParts = named(/^trigger$/),
    tb = bounds(m, triggerParts, place),
    trigger = aabb(-0.006, 0.006, tb.min[1], tb.max[1], tb.min[2], tb.max[2]);
  // Raw-space trigger extent, to find the grip behind it and the guard beneath it.
  const rawTrigger = { min: Infinity, max: -Infinity, low: Infinity };
  for (const p of triggerParts)
    for (let i = p.v0; i < p.v0 + p.vn; i++) {
      const v = vertex(m, i);
      rawTrigger.min = Math.min(rawTrigger.min, v[2]);
      rawTrigger.max = Math.max(rawTrigger.max, v[2]);
      rawTrigger.low = Math.min(rawTrigger.low, v[1]);
    }
  // Grip: the pistol-grip part, or on a pistol the frame below the slide and behind the trigger.
  const gripPts = pistol
    ? points(
        m,
        named(/^frame$/),
        place,
        (v) => v[1] < s.grip_r[1] + 0.004 && v[2] < rawTrigger.min - 0.004,
      )
    : points(
        m,
        named(/^pistol_grip$/),
        place,
        // Only behind the trigger: the grip part can include the trigger housing.
        (v) => v[1] < rawTrigger.low + 0.03 && v[2] < rawTrigger.min + 0.002,
      );
  const g = column(gripPts),
    grip = { top: g.top, bottom: g.bottom, hw: g.hw, hd: g.hd };
  // Trigger guard: the lowest body point under the trigger.
  const guardPts = points(
    m,
    m.parts.filter((p) => !/^(trigger|magazine)$/.test(p.name)),
    place,
    (v) =>
      v[2] > rawTrigger.min &&
      v[2] < rawTrigger.max &&
      v[1] < rawTrigger.low &&
      Math.abs(v[0]) < 0.02,
  );
  const guardBottom = guardPts.length
    ? Math.min(...guardPts.map((p) => p[1]))
    : tb.min[1] - 0.02;
  const guard = [
    aabb(
      -0.012,
      0.012,
      guardBottom,
      guardBottom + 0.012,
      tb.min[2] - 0.016,
      tb.max[2] + 0.03,
    ),
    aabb(
      -0.012,
      0.012,
      guardBottom,
      tb.max[1],
      tb.min[2] - 0.016,
      tb.min[2] - 0.004,
    ),
  ];
  const receiver = bounds(m, named(/receiver|^frame$/), place),
    receiverHalf = Math.max(
      Math.abs(receiver.min[0]),
      Math.abs(receiver.max[0]),
    );
  // Magazine: a leaning slab for box magazines, a plain box for the LMG's ammo can.
  const magParts = named(/^magazine$/),
    mb = bounds(m, magParts, place),
    mc = column(points(m, magParts, place)),
    magBox =
      gun.kind === "lmg"
        ? box(mb)
        : slab(mc.top, mc.bottom, [1, 0, 0], mc.hw, mc.hd);
  const mag = { box: magBox, top: mc.top, bottom: mc.bottom, hw: mc.hw };
  // A can or drum is as long as it is tall, so it has no long axis to find: it hangs upright.
  if (gun.kind === "lmg") {
    const z = (mb.min[2] + mb.max[2]) / 2;
    mag.top = [0, mb.max[1], z];
    mag.bottom = [0, mb.min[1], z];
  }
  const body = [
    ...m.parts
      .filter(
        (p) =>
          !/^(pistol_grip|magazine|trigger|fire_selector|front_sight|rear_sight|slide_stop|mag_release|charging_handle|barrel|stock|buttstock|buffer_tube)$/.test(
            p.name,
          ),
      )
      .flatMap((p) => slices(m, p, place).map((b) => box(b))),
    slab(grip.top, grip.bottom, [1, 0, 0], grip.hw, grip.hd),
    magBox,
    ...guard,
    trigger,
  ];
  const triggerPad = [
    0,
    tb.min[1] + (tb.max[1] - tb.min[1]) * 0.25,
    (tb.min[2] + tb.max[2]) / 2 + 0.008,
  ];
  const shapes = {
    grip,
    receiverHalf,
    trigger,
    body,
    mag,
    guardBottom,
    triggerPad,
  };
  // A pistol magazine sits flush, so the reload hand cups the base of the grip instead.
  if (pistol)
    shapes.magHold = {
      anchor: [-mc.hw, grip.bottom[1] - 0.015, grip.bottom[2] - 0.01],
      thumb: [0, grip.bottom[1] - 0.07, grip.bottom[2] + 0.02],
    };
  if (!pistol) {
    const hgBounds = handguardBounds(m, place);
    const hw = Math.max(Math.abs(hgBounds.min[0]), Math.abs(hgBounds.max[0]));
    shapes.handguard = {
      box: box(hgBounds),
      hw,
      top: hgBounds.max[1],
      bottom: hgBounds.min[1],
      front: hgBounds.min[2],
    };
    shapes.supportZ = place(s.grip_l)[2];
  }
  return shapes;
}

// A gun reduced to a dozen boxes and cylinders, for soldiers seen in a match (the renderer
// draws characters as instanced shapes). Coordinates are in the character's gun frame: x right,
// y up, z toward the stock, origin at the middle of the gun, at THIRD_PERSON_SCALE. A block's
// optional `shape` names one of shapes.js and `pitch` turns it about x (radians).
// Also returns where the hands go and how far the butt sits behind the origin.
const THIRD_PERSON_SCALE = 0.8,
  MAX_BLOCKS = 14,
  blocks = new Map();
export function gunBlocks(index) {
  if (blocks.has(index)) return blocks.get(index);
  const gun = A2B_GUNS[index] || A2B_GUNS[0],
    place = placer(gun),
    m = procModel(gun.model),
    pistol = gun.kind === "pistol";
  const raw = [];
  const add = (model, offset) => {
    for (const { part, block } of model.solids) {
      if (!block || /^trigger/.test(part)) continue;
      // Model space to viewmodel space turns the shape half round, so its lean stays the same
      // sign: positive tips the top toward the stock.
      raw.push({
        ...block,
        c: place(block.c.map((n, i) => n + (offset ? offset[i] : 0))),
        s: block.s.map((n) => n * A2B_SCALE),
      });
    }
  };
  add(m);
  if (gun.optic) add(procModel(gun.optic), m.sockets.rail_top);
  const { min, max } = bounds(m, m.parts, place);
  const centre = min.map((v, k) => (v + max[k]) / 2),
    S = THIRD_PERSON_SCALE,
    local = (p) => p.map((v, k) => (v - centre[k]) * S);
  const list = raw
    .filter((b) => Math.max(...b.s) * S > 0.035)
    .map(({ c, s, lean, shape, color }) => ({
      c: local(c),
      // Never thinner than 2 cm, so sights and rods do not vanish at range.
      s: s.map((v) => Math.max(0.02, v * S)),
      color,
      shape,
      pitch: lean,
    }))
    // The largest from the side win: that is the view a gun is recognised in.
    .sort((a, b) => b.s[1] * b.s[2] - a.s[1] * a.s[2])
    .slice(0, MAX_BLOCKS);
  let grip, support;
  if (pistol) {
    // The frame runs the length of the gun; its `grip_l` socket is mid-grip.
    grip = local(place(m.sockets.grip_l));
    support = [grip[0], grip[1] - 0.03, grip[2] - 0.02];
  } else {
    const b = bounds(
      m,
      m.parts.filter((p) => p.name === "pistol_grip"),
      place,
    );
    grip = local(b.min.map((v, k) => (v + b.max[k]) / 2));
    support = local([
      0,
      handguardBounds(m, place).min[1] - 0.02,
      place(m.sockets.grip_l)[2],
    ]);
  }
  const result = {
    blocks: list,
    holds: { grip, support },
    // A long gun's butt is in the shoulder; a pistol is held out at arm's length.
    back: pistol ? 0.42 : (max[2] - centre[2]) * S,
  };
  blocks.set(index, result);
  return result;
}
