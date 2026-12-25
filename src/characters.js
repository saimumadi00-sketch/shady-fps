// Soldiers at human proportions (1.8 m, hips at half height, a head about one seventh of the
// figure), built from the smooth instanced shapes. Each class has its own build and
// silhouette; the team is shown by coloured shoulders and sleeves, a band around the headgear,
// and panels on the chest and back.
import { TEAM_COLORS } from "./world.js";
import { characterStyle } from "./model-style.js";
import { CROUCH_SIT, legPose, steadyGait } from "./character-gait.js";
import {
  elbowAt,
  holdPose,
  holdsPistol,
  withinReach,
  FOREARM,
  UPPER_ARM,
} from "./character-hold.js";
import { gunBlocks } from "./a2b-guns.js";
const SKINS = [
  [0.8, 0.6, 0.47],
  [0.5, 0.33, 0.25],
  [0.88, 0.71, 0.58],
  [0.66, 0.46, 0.34],
];
const INK = [0.07, 0.075, 0.08],
  EYE = [0.78, 0.76, 0.72],
  LENS = [0.2, 0.3, 0.36],
  BRASS = [0.72, 0.52, 0.2],
  QUARTER = Math.PI / 2,
  SIDES = [-1, 1];
// Height of the upper body from the hips to the top of the headgear, and of the head's middle.
const UPPER = 0.9,
  HEAD = 0.75;
const PLAIN_HOLDS = { grip: [0, -0.1, 0.15], support: [0, -0.05, -0.17] };
const dark = (c, k = 0.72) => [c[0] * k, c[1] * k, c[2] * k];
const mixAt = (p, q, t) => [
  p[0] + (q[0] - p[0]) * t,
  p[1] + (q[1] - p[1]) * t,
  p[2] + (q[2] - p[2]) * t,
];
// `blockGun` builds the carried rifle from a few boxes (in matches); without it a single
// signature box is emitted, which the lobby replaces with its detailed weapon mesh. `gait` comes
// from a GaitTracker; without one a moving soldier steps on the spot.
export function drawCharacter(
  add,
  a,
  time,
  shadows,
  blockGun = false,
  gait = steadyGait(a, time),
) {
  const team = TEAM_COLORS[a.team],
    skin = SKINS[a.id % SKINS.length],
    style = characterStyle(a.classId, a.id),
    { shoulder: span, chest, limb: girth, stance, spread } = style.build;
  const c = Math.cos(a.yaw),
    s = Math.sin(a.yaw);
  const part = (x, y, z, w, h, d, tint, twist = 0, pitch = 0, shape = "pad") =>
    add(
      a.x + c * x - s * z,
      a.y + y,
      a.z + s * x + c * z,
      w,
      h,
      d,
      tint,
      -a.yaw + twist,
      pitch,
      shape,
    );
  // Life at rest: a slow breath through the chest, and weight easing from foot to foot. On the
  // move the shoulders work against the stride. All of it stays within a centimetre or so.
  const calm = !a.moving && !a.airborne && !a.sliding,
    breath = Math.sin(time * 1.7 + a.id * 1.3) * (calm ? 0.004 : 0.002),
    sway = calm && !a.crouched ? Math.sin(time * 0.6 + a.id * 2.1) * 0.008 : 0,
    stride =
      Math.cos(gait.cycle * Math.PI * 2) *
      gait.amount *
      (0.014 + 0.03 * gait.run);
  // The upper body hinges at the hips: upright when standing, a little forward on the move,
  // well forward in a crouch, which is what brings the head down to crouch height.
  const legs = SIDES.map((side) => legPose(a, gait, side, { stance, spread })),
    hipY = legs[0].hip[1],
    hipZ = a.crouched ? CROUCH_SIT : 0,
    // Into the run, and slightly back when backing away.
    lean = a.crouched
      ? 0.4
      : gait.amount * (0.03 + 0.08 * gait.run) * Math.cos(gait.heading),
    cl = Math.cos(lean),
    sl = Math.sin(lean);
  // A point in upper-body space (x right, u up from the hips, z back) placed in the body.
  const at = (x, u, z) => [
    x + sway,
    hipY + u * cl + z * sl,
    hipZ + z * cl - u * sl,
  ];
  // `tilt` pitches a part within the upper body; Math.PI turns a taper wide side up.
  const up = (x, u, z, w, h, d, tint, shape, tilt = 0) => {
    const q = at(x, u, z);
    part(q[0], q[1], q[2], w, h, d, tint, 0, tilt - lean, shape);
  };
  // A cylinder lying from side to side: rolls and pouches. Leaning only spins it on its axis.
  const across = (x, u, z, length, size, tint) => {
    const q = at(x, u, z);
    part(...q, size, length, size, tint, QUARTER, QUARTER, "tube");
  };
  // `limb` spans two points with +Y at `top`, so tapers narrow toward `top`.
  const limb = (top, bottom, width, depth, tint, shape, extra = 0) => {
    const vx = top[0] - bottom[0],
      vy = top[1] - bottom[1],
      vz = top[2] - bottom[2],
      flat = Math.hypot(vx, vz);
    // Limbs close to the fore-and-aft plane keep facing front instead of turning about.
    const flip = vz < 0 ? -1 : 1;
    part(
      (top[0] + bottom[0]) / 2,
      (top[1] + bottom[1]) / 2,
      (top[2] + bottom[2]) / 2,
      width,
      Math.hypot(flat, vy) + extra,
      depth,
      tint,
      Math.atan2(vx * flip, vz * flip),
      Math.atan2(flat * flip, vy),
      shape,
    );
  };
  const pants = dark(style.uniform, 0.86),
    seam = dark(style.uniform, 0.68),
    trim = dark(style.carrier, 0.74),
    heavy = style.pack === "heavy",
    boonie = style.head === "boonie";
  if (shadows)
    add(a.x, 0.0185, a.z, 0.52, 0.008, 0.42, [0.25, 0.25, 0.25], 0, 0, "tube");

  // ---- Weapon hold, worked out first because aiming also settles the head on the stock
  // In a match the carried gun is the real one, block for block (see gunBlocks). A detailed
  // weapon (operator plate) passes its own grip and handguard points via `a.holdPoints`.
  const carried = blockGun ? gunBlocks(a.weapon) : null,
    holds = a.holdPoints || carried?.holds || PLAIN_HOLDS,
    pistol = holdsPistol(holds),
    hold = holdPose(a, gait.cycle, pistol),
    aiming = a.aim && !a.sprinting && !(a.reload > 0) && !a.lowReady;

  // ---- Head: one rigid group about its own middle, so looking about never moves it off the
  // head hitbox. It stays nearly level while the body leans, follows the aim up and down, and
  // when aiming cants a little over the stock.
  const headPitch =
      -lean * 0.35 +
      Math.max(-0.35, Math.min(0.35, (a.pitch || 0) * 0.5)) -
      (aiming ? 0.05 : 0),
    cant = aiming && !pistol ? 0.13 : 0,
    ch = Math.cos(headPitch),
    sh = Math.sin(headPitch),
    skull = at(cant * 0.07, HEAD + breath * 0.5, 0);
  if (a.crouched) skull[1] -= 0.03;
  const hd = (x, u, z, w, h, d, tint, shape, tilt = 0) => {
    const v = u - HEAD;
    part(
      skull[0] + x + v * cant,
      skull[1] + v * ch - z * sh - x * cant,
      skull[2] + v * sh + z * ch,
      w,
      h,
      d,
      tint,
      0,
      headPitch + tilt,
      shape,
    );
  };
  // Ear cups: short drums on the side of the head.
  const cup = (side, size, tint) => {
    const v = 0.742 - HEAD,
      x = side * 0.1;
    part(
      skull[0] + x + v * cant,
      skull[1] + v * ch - 0.012 * sh - x * cant,
      skull[2] + v * sh + 0.012 * ch,
      size,
      0.046,
      size,
      tint,
      QUARTER,
      QUARTER,
      "tube",
    );
  };
  const face = style.scarf || skin,
    shade = dark(skin, 0.8);
  // Neck from the collar into the skull.
  limb(at(0, 0.7, 0.012), at(0, 0.55, 0.02), 0.118, 0.124, face, "tube");
  hd(0, 0.752, -0.002, 0.172, 0.232, 0.206, heavy ? face : skin, "head");
  if (style.eyewear) {
    hd(0, 0.77, -0.084, 0.184, 0.066, 0.05, INK, "pad");
    hd(0, 0.772, -0.106, 0.146, 0.04, 0.012, LENS);
    hd(0, 0.73, -0.102, 0.034, 0.045, 0.036, face, "wedge", 0.25);
    if (!heavy) hd(0, 0.688, -0.103, 0.058, 0.009, 0.014, dark(skin, 0.6));
  } else {
    // Brows over dark eyes, ears, and a wedge of a nose.
    for (const side of SIDES) {
      hd(side * 0.035, 0.791, -0.092, 0.042, 0.009, 0.018, style.hair);
      hd(side * 0.034, 0.77, -0.091, 0.029, 0.016, 0.014, EYE);
      hd(side * 0.033, 0.77, -0.097, 0.013, 0.015, 0.006, INK);
      hd(side * 0.085, 0.757, 0.012, 0.016, 0.054, 0.034, shade);
    }
    hd(0, 0.75, -0.102, 0.03, 0.052, 0.034, dark(skin, 0.92), "wedge", 0.28);
    if (!boonie) {
      // A moustache over the mouth, and a short beard along the jaw.
      hd(0, 0.714, -0.099, 0.064, 0.012, 0.016, style.hair);
      hd(0, 0.701, -0.097, 0.044, 0.008, 0.014, dark(skin, 0.6));
      hd(0, 0.668, -0.072, 0.096, 0.05, 0.068, style.hair);
    }
  }
  // ---- Headgear, with the team band around it
  if (style.head === "helmet") {
    hd(0, 0.842, 0.008, 0.226, 0.124, 0.262, style.headgear, "shell");
    hd(0, 0.752, 0.084, 0.196, 0.085, 0.07, style.headgear, "pad");
    hd(0, 0.795, 0.008, 0.238, 0.04, 0.274, team, "tube");
    if (heavy) {
      // A deep helmet: a peak in front and skirts over the ears; an armoured collar below.
      hd(0, 0.812, -0.132, 0.16, 0.045, 0.012, trim, "wedge", -1.25);
      for (const side of SIDES)
        hd(side * 0.095, 0.738, 0.022, 0.032, 0.1, 0.12, style.headgear, "pad");
      up(0, 0.6, 0.012, 0.29, 0.095, 0.25, style.carrier, "tube");
    } else {
      // Night-vision mount, counterweight pouch and a headset.
      hd(0, 0.85, -0.122, 0.052, 0.06, 0.03, INK, "pad");
      hd(0, 0.842, 0.126, 0.09, 0.05, 0.03, trim, "pad");
      for (const side of SIDES) cup(side, 0.088, INK);
    }
  } else if (style.head === "cap") {
    hd(0, 0.858, 0.01, 0.196, 0.086, 0.222, style.headgear, "shell");
    // The peak, a flat taper lying forward.
    hd(0, 0.826, -0.138, 0.156, 0.11, 0.016, style.headgear, "wedge", -QUARTER);
    hd(0, 0.765, 0.088, 0.16, 0.11, 0.044, style.hair, "pad");
    hd(0, 0.822, 0.01, 0.206, 0.036, 0.232, team, "tube");
    // Ear defenders on a band arched over the cap.
    hd(0, 0.83, 0.012, 0.228, 0.15, 0.028, INK, "shell");
    for (const side of SIDES) cup(side, 0.096, style.gloves);
  } else {
    // Boonie hat: a soft crown over a wide sloping brim.
    hd(0, 0.826, 0.006, 0.3, 0.036, 0.32, style.headgear, "shell");
    hd(0, 0.872, 0.008, 0.19, 0.056, 0.21, style.headgear, "tube");
    hd(0, 0.855, 0.008, 0.204, 0.036, 0.224, team, "tube");
    hd(0, 0.76, 0.086, 0.158, 0.11, 0.044, style.hair, "pad");
    // The scarf: pulled up over the chin and rolled at the neck.
    hd(0, 0.688, -0.008, 0.194, 0.085, 0.224, style.scarf, "tube");
    up(0, 0.615, -0.004, 0.25, 0.15, 0.25, style.scarf, "ball");
  }

  // ---- Torso: a shirt widening to the shoulders under a plate carrier or chest rig
  const swell = breath * 1.5;
  up(0, 0.36 + breath, 0, 0.42 * chest, 0.54, 0.25, style.uniform, "torso");
  // Seat, rounding over the tops of the thighs.
  up(0, -0.015, 0.002, 0.405 * chest, 0.35, 0.27, pants, "ball");
  up(0, 0.125, 0, 0.345 * chest, 0.046, 0.232, INK, "tube");
  up(0, 0.125, -0.116, 0.055, 0.04, 0.014, style.gloves);
  // Front and back plates, joined by the cummerbund and shoulder straps.
  const plate = 0.31 * chest;
  up(
    0,
    boonie ? 0.31 : 0.365,
    -0.1 - swell,
    plate,
    boonie ? 0.2 : 0.34,
    0.085,
    style.carrier,
    "pad",
  );
  up(0, 0.365, 0.1, plate, 0.34, 0.075, style.carrier, "pad");
  if (!boonie)
    up(0, 0.255, 0, 0.38 * chest, heavy ? 0.22 : 0.15, 0.235, trim, "tube");
  for (const side of SIDES)
    up(
      side * 0.112,
      0.545 + breath,
      0,
      0.062,
      0.05,
      0.21,
      style.carrier,
      "pad",
    );
  // Team panel on the chest; the one behind rides on whatever is outermost on the back.
  up(boonie ? 0.04 : 0.05, 0.45, -0.145 - swell, 0.17, 0.07, 0.018, team);
  let rear = 0.14;
  if (heavy) {
    // Two drums on the belly, a belt of ammunition slung over the shoulder, and a great pack.
    for (const side of SIDES)
      up(side * 0.085, 0.225, -0.165, 0.15, 0.165, 0.08, trim, "pad");
    limb(
      at(-0.15, 0.53, -0.145),
      at(0.13, 0.3, -0.16),
      0.03,
      0.05,
      BRASS,
      "pad",
    );
    up(0, 0.32, 0.2, 0.34, 0.4, 0.15, style.carrier, "pad");
    for (const side of SIDES)
      up(side * 0.18, 0.25, 0.19, 0.07, 0.22, 0.12, trim, "pad");
    across(0, 0.58, 0.195, 0.42, 0.125, style.roll);
    rear = 0.28;
  } else if (style.pack === "radio") {
    // Handset on the chest, tool pouches at the hips, and the radio with its aerial behind.
    up(-0.085, 0.43, -0.15, 0.075, 0.13, 0.045, INK, "pad");
    for (const x of [-0.07, 0.07])
      up(x, 0.225, -0.152, 0.12, 0.12, 0.05, trim, "pad");
    for (const side of SIDES)
      up(side * 0.175, 0.06, -0.02, 0.07, 0.15, 0.14, style.gloves, "pad");
    up(0, 0.37, 0.185, 0.27, 0.32, 0.12, trim, "pad");
    up(0.09, 0.55, 0.19, 0.034, 0.06, 0.034, INK, "tube");
    up(0.09, 0.75, 0.19, 0.013, 0.38, 0.013, INK, "tube");
    rear = 0.25;
  } else if (style.pack === "slim") {
    for (const x of [-0.1, 0, 0.1])
      up(x, 0.245, -0.158, 0.084, 0.14, 0.056, trim, "pad");
    up(0, 0.35, 0.15, 0.2, 0.33, 0.07, trim, "pad");
    up(-0.155, 0.45, 0.13, 0.05, 0.14, 0.05, INK, "pad");
    rear = 0.189;
  } else {
    // The marksman: a cartridge row, and a short cloak that hangs from the shoulders.
    up(0, 0.255, -0.15, 0.24, 0.1, 0.05, trim, "pad");
    const cloak = dark(style.scarf, 0.9);
    up(0, 0.36, 0.153, 0.42, 0.46, 0.05, cloak, "wedge", -0.08 - stride);
    // A torn hem: two points of different length.
    up(
      -0.1,
      0.1,
      0.176,
      0.2,
      0.16,
      0.036,
      cloak,
      "wedge",
      Math.PI - 0.12 - stride,
    );
    up(
      0.1,
      0.075,
      0.176,
      0.2,
      0.22,
      0.036,
      cloak,
      "wedge",
      Math.PI - 0.12 - stride,
    );
    up(0, 0.55, 0.045, 0.36, 0.1, 0.24, cloak, "wedge");
    rear = 0.182;
  }
  up(0, 0.43, rear, 0.2, 0.11, 0.018, team);

  // ---- Legs: trousers bloused into boots, cargo pocket or holster, and knee pads
  // The hips may be turned from the chest: `aft` and `right` are the legs' own axes.
  const hipTwist = -gait.turn,
    aft = [Math.sin(hipTwist), Math.cos(hipTwist)],
    right = [Math.cos(hipTwist), -Math.sin(hipTwist)];
  SIDES.forEach((side, i) => {
    const { foot } = legs[i],
      hip = [legs[i].hip[0] + sway, legs[i].hip[1], legs[i].hip[2]],
      knee = [legs[i].knee[0] + sway * 0.5, legs[i].knee[1], legs[i].knee[2]],
      heel = legs[i].ankle,
      // How far one joint is behind another, along the leg's own swing.
      behind = (p, q) => (p[0] - q[0]) * aft[0] + (p[2] - q[2]) * aft[1];
    limb(knee, hip, 0.184 * girth, 0.204 * girth, pants, "limb", 0.12);
    // The calf swells below the knee, then the cuff blouses over the boot.
    limb(heel, knee, 0.15 * girth, 0.166 * girth, pants, "limb", 0.13);
    limb(
      mixAt(heel, knee, 0.34),
      mixAt(heel, knee, 0.1),
      0.134 * girth,
      0.142 * girth,
      seam,
      "tube",
    );
    const shin = Math.atan2(behind(knee, heel), knee[1] - heel[1]),
      thigh = Math.atan2(behind(hip, knee), hip[1] - knee[1]),
      bent = (shin + thigh) / 2,
      cap = Math.cos(bent) * 0.068 * girth,
      pocket = side * 0.086 * girth;
    if (!boonie)
      part(
        knee[0] - aft[0] * cap,
        knee[1] + Math.sin(bent) * 0.066 * girth,
        knee[2] - aft[1] * cap,
        0.118 * girth,
        0.13,
        0.06,
        trim,
        hipTwist,
        bent,
        "pad",
      );
    // The sidearm rides on the right thigh, a cargo pocket on the left.
    part(
      (hip[0] + knee[0]) / 2 + right[0] * pocket,
      (hip[1] + knee[1]) / 2,
      (hip[2] + knee[2]) / 2 + right[1] * pocket,
      0.046,
      0.16,
      0.12,
      side > 0 ? INK : seam,
      hipTwist,
      thigh,
      "pad",
    );
    // The boot turns about the ankle: shaft, foot, and sole.
    const cf = Math.cos(foot),
      sf = Math.sin(foot),
      boot = (y, z, w, h, d, tint, shape, tilt = 0) =>
        part(
          heel[0] + aft[0] * (y * sf + z * cf),
          heel[1] + y * cf - z * sf,
          heel[2] + aft[1] * (y * sf + z * cf),
          w,
          h,
          d,
          tint,
          hipTwist,
          foot + tilt,
          shape,
        );
    boot(0.005, 0.01, 0.11, 0.16, 0.128, style.boots, "tube");
    boot(-0.058, -0.045, 0.112, 0.104, 0.25, style.boots, "shoe");
    boot(-0.115, -0.045, 0.12, 0.03, 0.266, INK, "shoe");
  });

  // ---- The gun
  const { twist, pitch } = hold,
    cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    ct = Math.cos(twist),
    st = Math.sin(twist);
  // Gun-frame vector (x right, y up, z toward the stock) into body space: pitch, then twist.
  const rot = (x, y, z) => {
    const y1 = y * cp - z * sp,
      z1 = y * sp + z * cp;
    return [x * ct + z1 * st, y1, -x * st + z1 * ct];
  };
  // A long gun's butt is in the shoulder; a pistol floats ahead of its pivot.
  const butt = at(hold.stock[0], hold.stock[1] + breath, hold.stock[2]),
    back = rot(0, 0, pistol ? hold.back : (carried?.back ?? 0.325)),
    center = [butt[0] - back[0], butt[1] - back[1], butt[2] - back[2]];
  const onGun = (x, y, z) => {
    const r = rot(x, y, z);
    return [center[0] + r[0], center[1] + r[1], center[2] + r[2]];
  };
  if (carried)
    for (const b of carried.blocks)
      part(
        ...onGun(b.c[0], b.c[1], b.c[2]),
        b.s[0],
        b.s[1],
        b.s[2],
        b.color,
        twist,
        pitch + (b.pitch || 0),
        b.shape || "box",
      );
  else
    // Retain this signature (size and pose) so the lobby substitutes its detailed weapon mesh.
    part(...center, 0.13, 0.13, 0.65, INK, twist, pitch);

  // ---- Hands and arms: palm behind the grip, fingers wrapped round the front, thumb over the
  // far side; the left hand cradles the handguard, or closes over the right on a pistol.
  const glove = style.gloves,
    knuckle = dark(glove, 0.8);
  const hand = (o, x, y, z, w, h, d, tint, tilt = 0, shape = "pad") => {
    const r = rot(x, y, z);
    part(
      o[0] + r[0],
      o[1] + r[1],
      o[2] + r[2],
      w,
      h,
      d,
      tint,
      twist,
      pitch + tilt,
      shape,
    );
  };
  const shoulders = SIDES.map((side) =>
    // The support shoulder is carried forward, which blades the body to the gun.
    at(
      side * span,
      0.5 + breath,
      side * (pistol ? 0 : aiming ? 0.04 : 0.025) - side * stride,
    ),
  );
  const grip = onGun(...holds.grip);
  hand(grip, 0.016, 0.002, 0.03, 0.058, 0.09, 0.05, glove, 0.2);
  for (const y of [0.014, -0.01, -0.034])
    hand(grip, 0, y, -0.03, 0.068, 0.025, 0.036, knuckle, 0.2);
  hand(grip, -0.028, 0.034, 0.008, 0.022, 0.026, 0.066, glove);
  // Trigger finger along the frame.
  hand(grip, 0.026, 0.036, -0.045, 0.018, 0.02, 0.066, knuckle);
  // The support arm keeps a bend: a locked elbow looks like a mannequin's.
  const reach = (UPPER_ARM + FOREARM) * 0.9,
    wristBack = pistol ? [-0.035, -0.035, 0.07] : [-0.03, -0.045, 0.06];
  let support = onGun(...holds.support);
  if (!pistol) {
    const arm = rot(...wristBack),
      near = withinReach(
        [support[0] + arm[0], support[1] + arm[1], support[2] + arm[2]],
        rot(0, 0, 1),
        shoulders[0],
        reach,
      );
    support = [near[0] - arm[0], near[1] - arm[1], near[2] - arm[2]];
  }
  if (hold.hand > 0) {
    // Reloading: from the gun to the magazine, then on to the belt and back.
    const [gx, gy, gz] = holds.grip,
      magazine = pistol
        ? onGun(gx, gy - 0.08, gz + 0.03)
        : onGun(gx, gy - 0.1, gz - 0.13);
    support =
      hold.hand < 1
        ? mixAt(support, magazine, hold.hand)
        : mixAt(magazine, at(-0.12, 0.2, -0.24), hold.hand - 1);
  }
  if (pistol && hold.hand === 0) {
    hand(support, -0.026, 0.012, 0.012, 0.034, 0.08, 0.07, glove, 0.2);
    for (const y of [0.026, 0.004, -0.018])
      hand(support, 0, y, -0.034, 0.08, 0.024, 0.03, knuckle, 0.2);
    hand(support, -0.026, 0.056, -0.028, 0.02, 0.022, 0.07, glove);
  } else {
    hand(support, -0.004, -0.004, 0.006, 0.074, 0.036, 0.094, glove);
    for (const z of [-0.036, -0.016, 0.004, 0.024])
      hand(support, 0.034, 0.024, z, 0.022, 0.056, 0.021, knuckle);
    hand(support, -0.036, 0.028, 0.008, 0.022, 0.052, 0.034, glove);
  }
  SIDES.forEach((side, i) => {
    const o = side > 0 ? grip : support,
      off = side > 0 ? rot(0.026, -0.022, 0.082) : rot(...wristBack),
      wrist = [o[0] + off[0], o[1] + off[1], o[2] + off[2]],
      shoulder = shoulders[i],
      elbow = elbowAt(
        shoulder,
        wrist,
        side > 0 ? [heavy ? 0.7 : 0.5, -1, 0.25] : [-0.35, -1, 0.1],
      );
    // A rounded shoulder and sleeve in the team colour, the quickest read of friend or foe.
    const bulk = Math.max(1, girth);
    limb(
      mixAt(shoulder, elbow, 0.86),
      shoulder,
      0.152 * bulk,
      0.16 * bulk,
      team,
      "limb",
      0.13,
    );
    limb(wrist, elbow, 0.13 * girth, 0.134 * girth, style.uniform, "limb", 0.1);
    limb(
      mixAt(elbow, wrist, 1.08),
      mixAt(elbow, wrist, 0.78),
      0.08,
      0.084,
      glove,
      "tube",
    );
  });
  if (a.shield > 0)
    part(
      ...at(0, UPPER + 0.14, 0),
      0.3,
      0.05,
      0.3,
      [0.85, 0.95, 0.65],
      0,
      0,
      "tube",
    );
}
