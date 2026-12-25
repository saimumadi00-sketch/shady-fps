// First-person hands and arms. Each hand is a jointed rig (palm, four fingers, thumb) that is
// posed against simplified collision shapes of the weapon it holds:
//  - the palm is seated until it rests on the surface,
//  - the fingers close joint by joint until each segment touches, like a real grasp,
//  - the index finger and thumb are solved to targets (trigger, receiver side) by a small
//    search that also avoids sinking into the gun.
// The same rig poses the firing hand, the support hand on the handguard and the support hand
// on the magazine (used for reloads), so every pose has identical topology.
// `emit(p1, n1, p2, n2, p3, n3, color)` writes one smooth-shaded triangle; `capture(fn)`
// returns what `fn` emits as a separate array instead of adding it to the mesh.

import { TEAM_COLORS } from "./world.js";

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm = (a) => mul(a, 1 / (Math.hypot(...a) || 1));
const mix = (a, b, t) => add(a, mul(sub(b, a), t));
const reject = (v, axis) => sub(v, mul(axis, dot(v, axis)));
const DEG = Math.PI / 180;

// ---------------------------------------------------------------- weapon collision shapes
// Oriented boxes: centre, three unit axes, half sizes. Signed distance is negative inside.
const obox = (c, axes, half) => ({ c, axes, half });
const aabb = (x0, x1, y0, y1, z0, z1) =>
  obox(
    [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
    [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2],
  );
// A box along the segment a-b, `side` picks its width axis.
function slab(a, b, side, halfSide, halfDepth) {
  const axis = norm(sub(b, a)),
    s = norm(reject(side, axis));
  return obox(
    mix(a, b, 0.5),
    [axis, s, cross(axis, s)],
    [Math.hypot(...sub(b, a)) / 2, halfSide, halfDepth],
  );
}
// Written out by component: the solver calls this hundreds of thousands of times per gun.
function boxDistance({ c, axes, half }, p) {
  const x = p[0] - c[0],
    y = p[1] - c[1],
    z = p[2] - c[2];
  let outside = 0,
    inside = -Infinity;
  for (let i = 0; i < 3; i++) {
    const a = axes[i],
      q = Math.abs(x * a[0] + y * a[1] + z * a[2]) - half[i];
    if (q > 0) outside += q * q;
    if (q > inside) inside = q;
  }
  return outside > 0 ? Math.sqrt(outside) : inside;
}
const field = (boxes) => (p) => {
  let d = Infinity;
  for (const b of boxes) d = Math.min(d, boxDistance(b, p));
  return d;
};

// Distance to posed finger chains ([points, radius] each), for a hand closing over another.
const chainsField = (chains) => (p) => {
  let best = Infinity;
  for (const [pts, r] of chains)
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1],
        ab = sub(pts[i], a),
        t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / dot(ab, ab)));
      best = Math.min(best, Math.hypot(...sub(p, add(a, mul(ab, t)))) - r);
    }
  return best;
};

// Box builders for the shape sets measured from each gun (see a2bShapes in a2b-guns.js).
// A shape set: grip {top, bottom, hw, hd}, trigger, body boxes, mag {box, top, bottom, hw},
// receiverHalf, guardBottom, triggerPad, and handguard + supportZ (long guns) or magHold
// (pistols, whose magazine sits flush in the grip).
export const shapeHelpers = Object.freeze({ aabb, slab });

// ---------------------------------------------------------------------------- hand rig
// Stylised guns here are chunkier than real ones; hands are scaled up to match them.
const S = 1.32;
// Local hand space: x toward the fingers, y out of the back of the hand, z toward the thumb.
const FINGERS = [
  { z: 0.026, x: 0.086, len: [0.044, 0.026, 0.02], r: 0.0094, splay: 4 },
  { z: 0.0085, x: 0.089, len: [0.049, 0.03, 0.021], r: 0.0098, splay: 0 },
  { z: -0.0085, x: 0.085, len: [0.045, 0.028, 0.02], r: 0.0093, splay: -4 },
  { z: -0.025, x: 0.076, len: [0.035, 0.021, 0.018], r: 0.0082, splay: -9 },
].map((f) => ({
  ...f,
  z: f.z * S,
  x: f.x * S,
  len: f.len.map((l) => l * S),
  r: f.r * S,
}));
const THUMB = {
  base: [0.022 * S, -0.012 * S, 0.026 * S],
  // About 12% longer than life: the stylised grips are thicker than real ones.
  len: [0.045 * S, 0.035 * S, 0.029 * S],
  r: 0.0108 * S,
};
const PALM_HALF = 0.017 * S;

// A hand frame from its finger direction and back-of-hand direction; the thumb side follows
// from handedness (right hand: y x x, left hand: x x y).
function frame(X, Yhint, rightHand) {
  const x = norm(X),
    y = norm(reject(Yhint, x));
  return { o: [0, 0, 0], X: x, Y: y, Z: rightHand ? cross(y, x) : cross(x, y) };
}
const toWorld = (f, l) =>
  add(f.o, add(add(mul(f.X, l[0]), mul(f.Y, l[1])), mul(f.Z, l[2])));
const rotateAbout = (v, axis, a) =>
  add(
    add(mul(v, Math.cos(a)), mul(cross(axis, v), Math.sin(a))),
    mul(axis, dot(axis, v) * (1 - Math.cos(a))),
  );
// Place a frame so the middle finger's knuckle lands on `anchor`.
function anchorFrame(f, anchor) {
  return {
    ...f,
    o: sub(anchor, add(mul(f.X, FINGERS[1].x), mul(f.Z, FINGERS[1].z))),
  };
}

// Joint positions of one finger for flexion angles [mcp, pip, dip] (radians). Positive splay
// turns the finger toward the thumb side.
function fingerChain(f, finger, angles, splayExtra = 0) {
  const towardThumb = Math.sign(dot(f.Z, cross(f.Y, f.X))) || 1;
  const d0 = rotateAbout(
    f.X,
    f.Y,
    (finger.splay * DEG + splayExtra) * towardThumb,
  );
  const palmar = mul(f.Y, -1);
  const pts = [toWorld(f, [finger.x, 0, finger.z])];
  let sum = 0;
  for (let i = 0; i < 3; i++) {
    sum += angles[i];
    const d = add(mul(d0, Math.cos(sum)), mul(palmar, Math.sin(sum)));
    pts.push(add(pts[i], mul(d, finger.len[i])));
  }
  return pts;
}
// Thumb: metacarpal direction from abduction (toward the thumb side) and opposition (toward
// the palm), then two flexing joints curling toward the palm centre. `twist` turns the
// flexion plane about the metacarpal, so a thumb that has crossed over the top of a grip can
// lie forward along its far side instead of only curling down into the palm.
function thumbChain(f, [abd, opp, f1, f2, twist = 0]) {
  const m = norm(
    add(
      add(
        mul(f.X, Math.cos(abd) * Math.cos(opp)),
        mul(f.Z, Math.sin(abd) * Math.cos(opp)),
      ),
      mul(f.Y, -Math.sin(opp)),
    ),
  );
  const curl = rotateAbout(
    norm(reject(add(mul(f.Y, -0.6), mul(f.Z, -0.8)), m)),
    m,
    twist,
  );
  const pts = [toWorld(f, THUMB.base)];
  let sum = 0;
  [0, f1, f2].forEach((a, i) => {
    sum += a;
    const d = add(mul(m, Math.cos(sum)), mul(curl, Math.sin(sum)));
    pts.push(add(pts[i], mul(d, THUMB.len[i])));
  });
  return pts;
}
// Sample points along a chain with the finger radius at each (tapering to the tip).
function samples(pts, r) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++)
    for (const t of [0.35, 0.7, 1]) {
      const taper = 1 - 0.2 * ((i + t) / (pts.length - 1));
      out.push([mix(pts[i], pts[i + 1], t), r * taper]);
    }
  return out;
}
// How far a chain sinks into the gun (0 when clear).
const penetration = (sdf, pts, r) =>
  samples(pts, r).reduce(
    (s, [p, rr]) => s + Math.max(0, rr * 0.92 - sdf(p)),
    0,
  );

// Close a finger like a grasp: all three joints curl together. When a segment makes contact,
// it and every joint behind it lock, while the joints beyond keep curling around the surface.
// A segment only counts as making contact when it moves deeper into the gun, so a fingertip
// that starts inside something (such as an ammo box in front of the grip) can curl back out.
function closeFinger(sdf, f, finger, limits = [88, 100, 72]) {
  const a = [0, 0, 0],
    rate = [1, 1.15, 0.85],
    locked = [false, false, false],
    step = 1.5 * DEG;
  const clearance = (pts) =>
    [0, 1, 2].map((k) =>
      samples(pts.slice(k, k + 2), finger.r).reduce(
        (m, [p, rr]) => Math.min(m, sdf(p) - rr * 1.02),
        Infinity,
      ),
    );
  let prev = clearance(fingerChain(f, finger, a));
  for (let n = 0; n < 200 && locked.includes(false); n++) {
    const before = a.slice();
    for (let j = 0; j < 3; j++)
      if (!locked[j]) {
        a[j] = Math.min(limits[j] * DEG, a[j] + step * rate[j]);
        if (a[j] >= limits[j] * DEG) locked[j] = true;
      }
    const now = clearance(fingerChain(f, finger, a));
    // The most proximal segment that has newly hit something decides what locks.
    const hit = [0, 1, 2].find((k) => now[k] < 0 && now[k] < prev[k] - 1e-9);
    if (hit !== undefined) {
      for (let j = 0; j <= hit; j++) {
        a[j] = before[j];
        locked[j] = true;
      }
      prev = clearance(fingerChain(f, finger, a));
    } else prev = now;
  }
  return a;
}
// Wrap a finger around what it holds: search all three joints together so the middle and
// distal segments lie on the surface without sinking in. Closing joint by joint alone stalls
// as soon as the fingertip touches, leaving a loose loop in front of a grip; this keeps the
// knuckle closing too. Contact counts on the `held` part only, so a finger does not settle for
// a magazine ahead of the grip; the whole gun (`sdf`) is avoided. Falls back to the plain grasp when nothing is within reach.
function wrapFinger(sdf, held, f, finger) {
  const clear = (pts) =>
    [0, 1, 2].map((k) =>
      samples(pts.slice(k, k + 2), finger.r).reduce(
        (m, [p, rr]) => Math.min(m, held(p) - rr),
        Infinity,
      ),
    );
  const chain = (v) =>
    fingerChain(
      f,
      finger,
      v.map((a) => a * DEG),
    );
  const cost = (v) => {
    const pts = chain(v),
      c = clear(pts);
    return (
      Math.abs(c[2]) +
      // The pad itself on the surface, not just the segment grazing it near the joint.
      3 * Math.abs(held(pts[3]) - finger.r * 0.85) +
      0.4 * Math.abs(c[1]) +
      0.4 * Math.max(0, c[0]) +
      8 * penetration(sdf, pts, finger.r) +
      // Mild preference for the distal joint following the middle one, as real fingers do.
      0.00005 * Math.abs(v[2] - 0.7 * v[1])
    );
  };
  // Tight wraps (knuckle closed, finger lying along the surface) sit far from the coarse
  // grid's seeds, so offer them explicitly.
  const best = solve(
    cost,
    [
      [0, 88],
      [0, 105],
      [0, 88],
    ],
    [
      [86, 5, 15],
      [80, 20, 25],
      [70, 40, 35],
      [55, 60, 45],
      // Knuckle half closed, middle joint sharply bent: a long finger hooking a corner.
      [38, 87, 26],
      [30, 95, 40],
    ],
  );
  if (Math.abs(clear(chain(best))[2]) < 0.004) return best.map((a) => a * DEG);
  return closeFinger(sdf, f, finger);
}
// Joint search (degrees): a coarse seed grid, then a pattern search that shrinks its step.
// A few hundred evaluations per chain keeps first-time mesh builds fast.
function solve(cost, ranges, extraSeeds = []) {
  const clampTo = (v, i) => Math.max(ranges[i][0], Math.min(ranges[i][1], v));
  let best = null,
    bestCost = Infinity;
  // Fingers have three joints and can afford a finer grid than the thumb's five.
  const grid =
    ranges.length > 3 ? [0.2, 0.5, 0.8] : [0.05, 0.25, 0.5, 0.75, 0.95];
  const seeds = ranges.map(([lo, hi]) => grid.map((t) => lo + (hi - lo) * t));
  const cur = [];
  const walk = (i) => {
    if (i === seeds.length) {
      const c = cost(cur);
      if (c < bestCost) {
        bestCost = c;
        best = cur.slice();
      }
      return;
    }
    for (const v of seeds[i]) {
      cur[i] = v;
      walk(i + 1);
    }
  };
  walk(0);
  // Callers may know roughly where a good pose lies (such as a thumb wrapped over the top
  // of a grip), which the coarse grid can miss entirely.
  for (const seed of extraSeeds) {
    const c = cost(seed);
    if (c < bestCost) {
      bestCost = c;
      best = seed.slice();
    }
  }
  for (let step = 12; step >= 0.5; step /= 2) {
    let improved = true;
    while (improved) {
      improved = false;
      for (let i = 0; i < ranges.length; i++)
        for (const dir of [-1, 1]) {
          const trial = best.slice();
          trial[i] = clampTo(trial[i] + dir * step, i);
          const c = cost(trial);
          if (c < bestCost - 1e-7) {
            bestCost = c;
            best = trial;
            improved = true;
          }
        }
    }
  }
  return best;
}
// Slide the hand along the back-of-hand axis until the palm rests on the part it holds
// (`held`), with every knuckle clear of the whole gun (`sdf`).
function seat(held, sdf, f) {
  const gap = (s) => {
    const g = { ...f, o: add(f.o, mul(f.Y, s)) };
    let d = Infinity;
    for (const x of [0.02, 0.045, 0.07])
      for (const z of [-0.025, 0, 0.022])
        d = Math.min(d, held(toWorld(g, [x * S, -PALM_HALF, z * S])));
    for (const fi of FINGERS)
      d = Math.min(d, sdf(toWorld(g, [fi.x, 0, fi.z])) - fi.r * 1.02);
    return d - 0.0015;
  };
  let lo = -0.08,
    hi = 0.12;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (gap(mid) < 0) lo = mid;
    else hi = mid;
  }
  return { ...f, o: add(f.o, mul(f.Y, hi)) };
}
// `thumbClears` is what the thumb rests on and avoids, when that is not the whole gun.
// A posed hand: seated frame, finger joint chains and the thumb chain. Searches weigh sinking
// into the gun heavily, so a target the finger cannot reach cleanly is approached, not forced.
function poseHand(
  sdf,
  f,
  { held, index, thumb, thumbSeeds = [], thumbClears = sdf },
) {
  f = seat(held || sdf, sdf, f);
  // A thumb target may depend on where the seated hand ended up.
  if (typeof thumb === "function") thumb = thumb(toWorld(f, THUMB.base));
  const fingers = FINGERS.map((finger, i) => {
    if (i === 0 && index) {
      const chain = ([s, p, q]) =>
        fingerChain(f, finger, [p * DEG, q * DEG, q * 0.65 * DEG], s * DEG);
      const best = solve(
        (v) => {
          const pts = chain(v);
          return (
            2 * Math.hypot(...sub(pts[3], index)) +
            1.5 * Math.abs(sdf(pts[3]) - finger.r * 0.85) +
            3 * penetration(sdf, pts, finger.r)
          );
        },
        [
          [-30, 30],
          [-10, 85],
          [0, 105],
        ],
        // Reaching up into the guard: nearly straight, half bent and well bent.
        [
          [24, 10, 25],
          [24, 30, 45],
          [24, -5, 60],
          [10, 25, 60],
          [10, -5, 90],
        ],
      );
      return { finger, pts: chain(best) };
    }
    return {
      finger,
      pts: fingerChain(f, finger, wrapFinger(sdf, held || sdf, f, finger)),
    };
  });
  const chain = (v) =>
    thumbChain(
      f,
      v.map((a) => a * DEG),
    );
  const best = solve(
    (v) => {
      const pts = chain(v);
      return (
        Math.hypot(...sub(pts[3], thumb)) +
        1.5 * Math.abs(thumbClears(pts[3]) - THUMB.r * 0.85) +
        3 * penetration(thumbClears, pts.slice(1), THUMB.r) +
        // Keep the knuckles near the gun too, so the thumb lies along it instead of
        // arching away in a loop on its way to the target.
        0.6 *
          (Math.max(0, thumbClears(pts[1]) - THUMB.r * 1.2) +
            Math.max(0, thumbClears(pts[2]) - THUMB.r * 1.1))
      );
    },
    [
      [-20, 115],
      [-40, 80],
      [0, 60],
      [0, 75],
      [-90, 90],
    ],
    thumbSeeds,
  );
  const thumbPts = chain(best);
  return {
    f,
    fingers,
    thumb: thumbPts,
    thumbMiss: Math.hypot(...sub(thumbPts[3], thumb)),
  };
}

// Body boxes are whole slices of the gun, so one that includes the trigger guard also fills the
// guard's opening. Raise such a box to the top of the trigger, or flatten a guard to its lower
// bar, so the index finger can reach inside.
function openGuard({ body, trigger, mag }) {
  const top = trigger.c[1] + trigger.half[1],
    front = trigger.c[2] - trigger.half[2] - 0.016,
    back = trigger.c[2] + trigger.half[2] + 0.03;
  return body.map((b) => {
    const { c, axes, half } = b;
    if (b === mag.box || b === trigger) return b;
    if (axes[1][1] !== 1) {
      // The grip's slab, which on a sloping stock wrist starts over the trigger: trim its top
      // until a finger fits in front of the blade.
      const pad = [0, trigger.c[1], trigger.c[2] - trigger.half[2] - 0.012];
      let cut = b;
      while (boxDistance(cut, pad) < 0.015 && cut.half[0] > 0.04)
        cut = obox(add(cut.c, mul(axes[0], 0.003)), axes, [
          cut.half[0] - 0.003,
          half[1],
          half[2],
        ]);
      return cut;
    }
    const floor = c[1] - half[1],
      roof = c[1] + half[1];
    if (floor >= top || c[2] - half[2] > back || c[2] + half[2] < front)
      return b;
    const [lo, hi] = roof > top + 0.01 ? [top, roof] : [floor, floor + 0.012];
    return obox([c[0], (lo + hi) / 2, c[2]], axes, [
      half[0],
      (hi - lo) / 2,
      half[2],
    ]);
  });
}

// Every hand pose for one weapon: firing grip, support grip, support on the magazine.
export function solveHands(kind, shapes) {
  const pistol = kind === "pistol",
    lmg = kind === "lmg";
  const sdf = field(openGuard(shapes));
  const { grip } = shapes;
  const down = norm(sub(grip.bottom, grip.top)),
    right = [1, 0, 0],
    front = norm(cross(right, down)); // perpendicular to the grip, pointing forward
  const along = (t) => mix(grip.top, grip.bottom, t);
  const gripField = field([
    slab(grip.top, grip.bottom, right, grip.hw, grip.hd),
  ]);
  const magField = field([shapes.mag.box]);
  // Middle finger sits just under the trigger guard; the index pad rests on the trigger.
  const { guardBottom, trigger, receiverHalf: frameHalf } = shapes;
  // The index pad rests on the front of the trigger blade, through the guard from the right.
  const triggerPad = [
    0.004,
    trigger.c[1] - trigger.half[1] * 0.1,
    trigger.c[2] - trigger.half[2] - FINGERS[0].r * 0.75,
  ];
  const gripTop = grip.top[1];

  // Firing hand (right): back of the hand faces right, fingers point forward around the
  // front strap, index on the trigger, thumb over the backstrap onto the receiver's left.
  // `depth` places the knuckles along the grip's side, from its middle (0) to the front strap (1).
  const aim = norm(add(front, mul(down, -0.2)));
  aim[1] = Math.max(aim[1], -0.15);
  const fire = (depth) => {
    const forward = mul(front, grip.hd * depth),
      tMiddle =
        (guardBottom - 0.016 - forward[1] - gripTop) /
        (grip.bottom[1] - gripTop);
    return poseHand(
      sdf,
      anchorFrame(
        // Fingers point a little above square to the grip, and close to level on a steeply
        // raked one, which carries the index finger up into the trigger guard.
        frame(aim, right, true),
        add(add(along(tMiddle), mul(right, grip.hw)), forward),
      ),
      {
        held: gripField,
        index: triggerPad,
        thumb: pistol
          ? [-frameHalf - THUMB.r * 0.85, gripTop - 0.035, grip.top[2] + 0.01]
          : [-grip.hw - THUMB.r * 0.85, gripTop - 0.025, grip.top[2] + 0.01],
        // Across the top of the backstrap, then forward along the far side.
        thumbSeeds: [
          [107, 62, 17, 72, -78],
          [105, 73, 17, 72, -89],
        ],
      },
    );
  };
  // Knuckles as far forward as they go, so the palm fills the grip and the fingers wrap it,
  // but back far enough that the index finger has room to bend onto the trigger.
  let firing,
    miss = Infinity;
  for (const depth of [1.1, 0.95, 0.8, 0.65, 0.5, 0.3]) {
    const pose = fire(depth),
      off = Math.hypot(...sub(pose.fingers[0].pts[3], triggerPad));
    if (off < miss - 0.002) {
      firing = pose;
      miss = off;
    }
    if (miss < 0.008) break;
  }

  let support, magHold;
  if (pistol) {
    // The support hand wraps over the firing hand: its fingers close on the firing fingers
    // around the front strap, its palm fills the side of the grip they leave open.
    const over = chainsField([
      ...firing.fingers.map(({ finger, pts }) => [pts, finger.r]),
      [firing.thumb.slice(1), THUMB.r],
    ]);
    const wrapped = (p) => Math.min(gripField(p), over(p));
    support = poseHand(
      (p) => Math.min(sdf(p), over(p)),
      anchorFrame(
        frame(front, add(mul(right, -1), mul(front, -0.3)), false),
        add(
          add(
            along(
              (guardBottom - 0.017 - gripTop) / (grip.bottom[1] - gripTop) +
                0.17,
            ),
            mul(right, -(grip.hw + PALM_HALF)),
          ),
          mul(front, grip.hd * 0.9),
        ),
      ),
      // Thumb forward along the frame, just under the firing thumb, within its reach.
      {
        held: wrapped,
        thumb: (base) => [
          -frameHalf - THUMB.r * 0.85,
          gripTop - 0.055,
          base[2] - 0.12,
        ],
      },
    );
    // Reload: the magazine sits flush, so the hand cups the base of the grip around it.
    magHold = poseHand(
      sdf,
      anchorFrame(
        frame([0, 0, -1], [-1, 0, 0.3], false),
        shapes.magHold.anchor,
      ),
      {
        held: field([
          shapes.mag.box,
          slab(grip.top, grip.bottom, right, grip.hw, grip.hd),
        ]),
        thumb: shapes.magHold.thumb,
      },
    );
  } else {
    const hg = shapes.handguard,
      z0 = shapes.supportZ;
    // Rolled up the right side and yawed forward: the palm carries the gun, the fingers climb
    // the far side and the back of the wrist lines up with a forearm from the lower left.
    const roll = 25 * DEG,
      yaw = 25 * DEG;
    const cup = (held, hw, bottom, z, thumb) =>
      poseHand(
        sdf,
        anchorFrame(
          frame(
            [
              Math.cos(roll) * Math.cos(yaw),
              Math.sin(roll) * Math.cos(yaw),
              -Math.sin(yaw),
            ],
            [Math.sin(roll), -Math.cos(roll), 0],
            false,
          ),
          [hw * 0.6, bottom, z],
        ),
        { held, thumb },
      );
    // The thumb runs straight forward from its base along the lower left side (so it does not
    // read as a raised thumb from behind), kept on the handguard even when it is short.
    support = cup(field([hg.box]), hg.hw, hg.bottom, z0, (base) => [
      -hg.hw - THUMB.r * 0.85,
      hg.bottom + 0.03,
      Math.max(base[2] - 0.125, hg.front + 0.012),
    ]);
    // Reload: palm on the left face of the magazine, fingers around its front. A rifle fed by
    // clips has only a flush floorplate there, which the hand cups from below instead.
    const magAxis = norm(sub(shapes.mag.bottom, shapes.mag.top)),
      magFront = norm(cross(right, magAxis)),
      magHalfW = shapes.mag.hw;
    const flush = shapes.mag.top[1] - shapes.mag.bottom[1] < 0.05;
    magHold = flush
      ? cup(
          magField,
          magHalfW,
          Math.min(shapes.mag.top[1], shapes.mag.bottom[1]) - 0.012,
          (shapes.mag.top[2] + shapes.mag.bottom[2]) / 2,
          (base) => [-magHalfW - THUMB.r, base[1] + 0.02, base[2] - 0.1],
        )
      : poseHand(
          sdf,
          anchorFrame(
            frame(magFront, add([-1, 0, 0], mul(magFront, -0.3)), false),
            add(
              add(mix(shapes.mag.top, shapes.mag.bottom, lmg ? 0.45 : 0.42), [
                -magHalfW,
                0,
                0,
              ]),
              mul(magFront, lmg ? 0.02 : 0.025),
            ),
          ),
          {
            held: magField,
            thumbClears: magField,
            // Round the back of an ammunition box; along the near face of a magazine.
            thumb: (base) =>
              lmg
                ? add(mix(shapes.mag.top, shapes.mag.bottom, 0.3), [
                    -magHalfW * 0.4,
                    0,
                    0.05,
                  ])
                : [
                    -magHalfW - THUMB.r * 0.85,
                    ...add(
                      base,
                      add(mul(magAxis, -0.1), mul(magFront, 0.02)),
                    ).slice(1),
                  ],
          },
        );
  }
  return { shapes, sdf, firing, support, magHold };
}

// ------------------------------------------------------------------------------ meshing
// Cross-sections as [back, side] pairs on a unit half-size, listed around the outline. Every
// part is a hard-edged loft through these, so each edge below is one flat colour plane.
const FINGER_RING = [
  [1, 0.5],
  [1, -0.5],
  [0.1, -1],
  [-0.9, -0.6],
  [-0.9, 0.6],
  [0.1, 1],
];
const ARM_RING = [
  [1, 0.42],
  [1, -0.42],
  [0.42, -1],
  [-0.42, -1],
  [-1, -0.42],
  [-1, 0.42],
  [-0.42, 1],
  [0.42, 1],
];
export function buildHands(emit, part, opts, capture) {
  const { kind, outfit } = opts;
  const pistol = kind === "pistol";
  // The same kit as the third-person soldier (characters.js), tuned for the eye: guns are
  // near black, so gloves are lifted to a clear mid tone and only pads and straps stay dark.
  const luma = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11,
    shade = (c, k) => c.map((v) => v * k);
  // Close to the eye and without the world shader's weathering, the uniform needs muting.
  const cloth = outfit.uniform || outfit.cloth,
    grey = luma(cloth),
    sleeve = cloth.map((c) => (c * 0.55 + grey * 0.45) * 0.85),
    hem = shade(sleeve, 0.72),
    raw = outfit.gloves || [0.47, 0.39, 0.27],
    tone = luma(raw),
    // Muted toward a warm grey, then brought to a tone that reads against the gun.
    glove = raw.map(
      (c, i) =>
        ((c * 0.5 + tone * [1.12, 1, 0.78][i] * 0.5) / tone) *
        Math.min(0.58, Math.max(0.52, tone * 1.25)),
    ),
    gloveAlt = shade(glove, 0.86),
    palm = shade(glove, 0.62),
    pad = [0.2, 0.2, 0.19],
    strap = [0.1, 0.105, 0.115],
    team = TEAM_COLORS[opts.team] || TEAM_COLORS[0],
    skin = [0.8, 0.6, 0.47];

  // One flat triangle, its normal turned away from `inside`.
  function face(a, b, c, inside, color) {
    let n = norm(cross(sub(b, a), sub(c, a)));
    if (dot(n, sub(a, inside)) < 0) n = mul(n, -1);
    emit(a, n, b, n, c, n, color);
  }
  const centre = (pts) =>
    mul(
      pts.reduce((s, p) => add(s, p)),
      1 / pts.length,
    );
  // Skin a list of rings with equal point counts, closing both ends. `colorAt(side, segment)`
  // colours each facet, so palms, backs and bands are planes rather than extra geometry.
  function loft(rings, colorAt) {
    const mids = rings.map(centre),
      n = rings[0].length;
    for (let s = 0; s < rings.length - 1; s++) {
      const inside = mix(mids[s], mids[s + 1], 0.5);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n,
          a = rings[s][i],
          b = rings[s][j],
          c = rings[s + 1][j],
          d = rings[s + 1][i],
          color = colorAt(i, s);
        face(a, b, c, inside, color);
        face(a, c, d, inside, color);
      }
    }
    for (const [ring, other, s] of [
      [rings[0], mids[1], 0],
      [rings.at(-1), mids.at(-2), rings.length - 2],
    ])
      for (let i = 1; i < n - 1; i++)
        face(ring[0], ring[i], ring[i + 1], other, colorAt(0, s));
  }
  const ringAt = (c, up, side, ru, rs, shape) =>
    shape.map(([u, v]) => add(c, add(mul(up, u * ru), mul(side, v * rs))));

  // A finger through its joints. Each bend gets a ring either side of the joint, which
  // leaves a flat knuckle facet across it; `radii` is per joint and `up` the back direction.
  function digit(pts, radii, up, color, tip) {
    const dirs = [0, 1, 2].map((i) => norm(sub(pts[i + 1], pts[i])));
    let u = norm(reject(up, dirs[0]));
    const rings = [];
    const ring = (c, d, r) =>
      rings.push(ringAt(c, u, cross(d, u), r, r, FINGER_RING));
    ring(add(pts[0], mul(dirs[0], -radii[0] * 0.5)), dirs[0], radii[0]);
    for (let i = 1; i < 3; i++) {
      const r = radii[i],
        axis = cross(dirs[i - 1], dirs[i]),
        s = Math.hypot(...axis);
      ring(add(pts[i], mul(dirs[i - 1], -r * 0.45)), dirs[i - 1], r);
      // Carry the back of the finger round the bend.
      if (s > 1e-6)
        u = rotateAbout(
          u,
          mul(axis, 1 / s),
          Math.atan2(s, dot(dirs[i - 1], dirs[i])),
        );
      ring(add(pts[i], mul(dirs[i], r * 0.45)), dirs[i], r);
    }
    ring(add(pts[3], mul(dirs[2], -radii[3] * 0.1)), dirs[2], radii[3]);
    ring(add(pts[3], mul(dirs[2], radii[3] * 0.75)), dirs[2], radii[3] * 0.55);
    loft(rings, (side, s) => (s >= 4 ? tip : side === 3 ? palm : color));
  }

  // Palm outline at four stations from the wrist to the knuckles, in the hand's own frame:
  // [x, half width toward the thumb, half width toward the little finger, back, palm].
  const PALM = [
    [-0.014, 0.025, 0.026, 0.016, -0.014],
    [0.018, 0.035, 0.036, 0.02, -0.019],
    [0.054, 0.038, 0.039, 0.02, -0.018],
    [0.086, 0.036, 0.034, 0.013, -0.012],
  ];
  // `trigger` marks the firing hand: its index fingertip is cut off, showing skin.
  function hand(pose, trigger = false) {
    const { f } = pose;
    const L = (x, y, z) => toWorld(f, [x * S, y * S, z * S]);
    loft(
      PALM.map(([x, zt, zl, yb, yp], i) => {
        // The knuckle line slants back toward the little finger.
        const at = (y, z) => L(x + (i === 3 ? Math.min(0, z) * 0.26 : 0), y, z);
        return [
          at(yb, zt * 0.55),
          at(yb, -zl * 0.55),
          at(yb * 0.35, -zl),
          at(yp * 0.5, -zl),
          at(yp, -zl * 0.65),
          at(yp, zt * 0.65),
          at(yp * 0.5, zt),
          at(yb * 0.35, zt),
        ];
      }),
      (side) => (side >= 3 && side <= 5 ? palm : side === 0 ? glove : gloveAlt),
    );
    pose.fingers.forEach(({ finger: fi, pts }, i) => {
      digit(
        pts,
        [0.96, 0.94, 0.86, 0.76].map((k) => k * fi.r),
        f.Y,
        i % 2 ? gloveAlt : glove,
        trigger && i === 0 ? skin : i % 2 ? gloveAlt : glove,
      );
      // Hard knuckle cap over the base of each finger.
      const d = norm(sub(pts[1], pts[0])),
        u = norm(reject(f.Y, d)),
        side = cross(d, u),
        cap = (x, h, w) => {
          const c = add(pts[0], mul(d, x * S));
          return [
            add(add(c, mul(u, h * S)), mul(side, w * fi.r)),
            add(add(c, mul(u, h * S)), mul(side, -w * fi.r)),
            add(add(c, mul(u, 0.002 * S)), mul(side, -0.85 * fi.r)),
            add(add(c, mul(u, 0.002 * S)), mul(side, 0.85 * fi.r)),
          ];
        };
      loft(
        [
          cap(-0.015, 0.012, 0.5),
          cap(-0.002, 0.0165, 0.6),
          cap(0.013, 0.011, 0.5),
        ],
        () => pad,
      );
    });
    // Thumb: its thick base is the thenar pad, joined to the index side by a web of glove.
    digit(
      pose.thumb,
      [1.5, 1.22, 1.02, 0.88].map((k) => k * THUMB.r),
      add(mul(f.Y, 0.6), mul(f.Z, 0.8)),
      glove,
      glove,
    );
    const [t0, t1, t2] = pose.thumb,
      thick = (p, axis, k) => [
        add(p, mul(axis, k * S)),
        add(p, mul(axis, -k * S)),
      ],
      sheet = (p, q, axis, k = 0.012, j = k) => [
        ...thick(p, axis, k),
        ...thick(q, axis, j).reverse(),
      ];
    loft(
      [
        sheet(t0, L(0.02, 0, 0.02), f.Y),
        sheet(mix(t0, t1, 0.85), L(0.062, 0, 0.03), f.Y, 0.008, 0.01),
      ],
      () => gloveAlt,
    );
    // Over a pistol grip the thumb crosses behind the backstrap: fill in the web below it.
    if (trigger)
      loft(
        [
          sheet(t0, L(0.005, -0.008, 0), f.X, 0.008),
          sheet(t1, L(0.022, -0.016, -0.006), f.X, 0.008),
          sheet(mix(t1, t2, 0.8), L(0.04, -0.018, 0.004), f.X, 0.006),
        ],
        () => gloveAlt,
      );
  }

  // Glove cuff and strap, rolled sleeve hem, then a tapering forearm to the elbow and an
  // upper arm to the shoulder, all below the frame at rest.
  function arm(wrist, mid, elbow, shoulder, up) {
    const dir = norm(sub(mid, wrist));
    const tube = (stations, colors) => {
      let u = norm(reject(up, dir));
      loft(
        stations.map(([c, ru, rs = ru], i) => {
          const a = stations[Math.max(0, i - 1)][0],
            b = stations[Math.min(stations.length - 1, i + 1)][0],
            d = norm(sub(b, a));
          u = norm(reject(u, d));
          return ringAt(c, u, cross(d, u), ru, rs, ARM_RING);
        }),
        (side, s) => colors[s],
      );
    };
    const at = (d) => add(wrist, mul(dir, d));
    tube(
      [
        [at(-0.014), 0.021, 0.034],
        [at(0.014), 0.025, 0.035],
        [at(0.03), 0.028, 0.037],
        [at(0.058), 0.034, 0.042],
      ],
      [glove, strap, gloveAlt],
    );
    tube(
      [
        [at(0.048), 0.037, 0.045],
        [at(0.07), 0.039, 0.047],
        [mid, 0.043, 0.049],
        [elbow, 0.056, 0.058],
        [mix(elbow, shoulder, 0.25), 0.058],
        [shoulder, 0.066],
      ],
      [hem, sleeve, sleeve, sleeve, team],
    );
  }

  const { firing, support, magHold } = cachedPoses(opts.key, () =>
    solveHands(kind, opts.shapes),
  );
  // Forearms run straight from the wrist to a low elbow; only the cuff bends with the hand.
  const forearm = (pose, elbow, shoulder) => {
    const wrist = pose.f.o,
      line = norm(sub(elbow, wrist)),
      out = norm(add(mul(line, 0.9), mul(pose.f.X, -0.4)));
    arm(wrist, add(wrist, mul(out, 0.13)), elbow, shoulder, pose.f.Y);
  };
  part("grip", () => {
    hand(firing, true);
    // The firing forearm drops steeply from the wrist toward a low elbow.
    forearm(firing, [0.25, -0.52, 0.4], [0.3, -0.72, 0.8]);
  });
  const z0 = opts.shapes.supportZ;
  // The hand comes first and the arm after it, in a part of its own: the reload turns the hand
  // as one rigid piece and lets the arm trail from its wrist.
  const supportArm = (pose, elbow, shoulder, armPart = (name, fn) => fn()) => {
    hand(pose);
    armPart("forearm", () => forearm(pose, elbow, shoulder));
  };
  // The support elbow hangs below and left of the gun, so the forearm rises to the hand from
  // the lower left instead of crossing the view from the chest.
  part("support", () =>
    pistol
      ? supportArm(support, [-0.13, -0.5, 0.44], [-0.2, -0.76, 0.8], part)
      : supportArm(
          support,
          [-0.13, -0.5, z0 + 0.36],
          [-0.24, -0.8, 0.86],
          part,
        ),
  );
  return {
    supportAlt: capture(() =>
      pistol
        ? supportArm(magHold, [-0.26, -0.56, 0.42], [-0.32, -0.72, 0.8])
        : supportArm(magHold, [-0.3, -0.46, 0.3], [-0.4, -0.62, 0.86]),
    ),
  };
}
// Poses depend only on the weapon, not on finish, optic or class: solve once per weapon.
const POSES = new Map();
function cachedPoses(key, solve) {
  if (!POSES.has(key)) POSES.set(key, solve());
  return POSES.get(key);
}
