// Two-bone legs driven by the ground a soldier actually covers: a planted foot stays where it
// landed while the body passes over it, and the other swings through.
import { elbowAt } from "./character-hold.js";
import { STRIDE } from "./audio.js";

// Thigh and shin length, sized for a 1.8 m figure whose hips sit at half its height.
export const LEG_BONE = 0.41;
// Hip height standing and crouched; the upper body is built upward from here.
export const HIP_STANDING = 0.9,
  HIP_CROUCHED = 0.36;
// Crouching sits the hips back, so the forward-leaning head stays over the feet (and inside
// the head hitbox, which is centred on the actor).
export const CROUCH_SIT = 0.22;
const TURN = Math.PI * 2,
  // How far ahead of and behind the hips a foot stays planted.
  REACH = 0.36,
  // Hips turn this far toward a strafe; past it the feet step sideways.
  HIP_TURN = 1.05,
  clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
  smooth = (t) => t * t * (3 - 2 * t),
  wrap = (v) => Math.atan2(Math.sin(v), Math.cos(v));

// Metres per full stride (two steps), equal to the spacing of the footstep sounds.
const strideOf = (a, speed) =>
  (a.crouched ? STRIDE.crouch : a.sprinting ? STRIDE.sprint : STRIDE.walk) *
  clamp(speed / 2.5, 0.5, 1);

// A gait is { cycle, amount, run, heading, turn, stride }: `cycle` counts strides, `amount` fades
// 0 (standing) to 1 (stepping) and `run` is 0 at a walk and 1 at a sprint. The rest are radians to
// the right of where the soldier faces: `heading` is the direction of travel, `axis` the line the
// feet step along (the same, or its opposite when backing away) and `turn` the hips' yaw.
// This one steps on the spot by the clock, for a figure with no travel to follow.
export function steadyGait(a, time) {
  return {
    cycle: (time * (a.sprinting ? 12 : 9)) / TURN + a.id * 0.11,
    amount: a.moving && !a.sliding ? 1 : 0,
    run: a.sprinting ? 1 : 0.4,
    heading: 0,
    axis: 0,
    turn: 0,
    stride: a.crouched
      ? STRIDE.crouch
      : a.sprinting
        ? STRIDE.sprint
        : STRIDE.walk,
  };
}

// Follows each actor's drawn position, so it works alike for bots, friends and any frame rate.
export class GaitTracker {
  constructor() {
    this.states = new Map();
  }
  update(actors, dt) {
    for (const a of actors) {
      let s = this.states.get(a.id);
      const dx = a.x - (s?.x ?? a.x),
        dz = a.z - (s?.z ?? a.z),
        moved = Math.hypot(dx, dz);
      // A jump of metres is a respawn or a correction. Hidden actors sit at Infinity.
      if (!s || !a.alive || !(moved < 3)) {
        this.states.set(a.id, {
          x: a.x,
          z: a.z,
          vx: 0,
          vz: 0,
          back: false,
          gait: { ...steadyGait(a, 0), amount: 0, run: 0 },
        });
        continue;
      }
      s.x = a.x;
      s.z = a.z;
      if (!(dt > 0)) continue;
      // Positions advance in fixed ticks, so velocity is smoothed over a few frames.
      const g = s.gait,
        ease = 1 - Math.exp(-dt / 0.07);
      s.vx += (dx / dt - s.vx) * ease;
      s.vz += (dz / dt - s.vz) * ease;
      const speed = Math.hypot(s.vx, s.vz);
      g.amount = a.sliding || a.airborne ? 0 : clamp(speed / 1.2, 0, 1);
      g.run = clamp((speed - 2.5) / 4.5, 0, 1);
      if (speed > 0.3) {
        const c = Math.cos(a.yaw),
          n = Math.sin(a.yaw);
        g.heading = Math.atan2(s.vx * c + s.vz * n, s.vx * n - s.vz * c);
        // Moving backwards plays the stride in reverse. The gap between the two limits stops a
        // sideways strafe from flickering between them.
        s.back = Math.abs(g.heading) > (s.back ? 1.4 : 1.9);
      }
      g.axis = s.back ? wrap(g.heading + Math.PI) : g.heading;
      const want = g.amount * clamp(g.axis, -HIP_TURN, HIP_TURN);
      g.turn += (want - g.turn) * (1 - Math.exp(-dt / 0.1));
      g.stride = strideOf(a, speed);
      if (g.amount) g.cycle += ((s.back ? -1 : 1) * moved) / g.stride;
    }
  }
  get(id) {
    return this.states.get(id)?.gait;
  }
}

// How high the ankle must be for a boot pitched by `foot` to rest on the ground: on its toe with
// the heel up, or on its heel with the toes up. The sole is 0.13 m below the ankle.
const ankleOver = (foot) =>
  0.13 * Math.cos(foot) +
  Math.max(-0.178 * Math.sin(foot), 0.088 * Math.sin(foot), 0);

// Hip, knee and ankle as [right, up, back] in the body's frame; `foot` is the boot's pitch,
// positive with the toes up, and `lift` its clearance.
export function legPose(
  actor,
  gait,
  side,
  { stance = 0.07, spread = 0.1 } = {},
) {
  const { amount, run, turn } = gait,
    left = side < 0,
    c = Math.cos(turn),
    s = Math.sin(turn),
    cycle = gait.cycle + (left ? 0 : 0.5),
    u = cycle - Math.floor(cycle),
    // The share of a stride a foot is planted: over half at a creep, a quarter at a sprint.
    planted = clamp((2 * REACH) / gait.stride, 0.25, 0.6),
    reach = (planted * gait.stride) / 2;
  let along,
    lift = 0,
    foot;
  const push = 0.4 + 0.4 * run;
  if (u < planted) {
    // Heel down, roll flat, then up onto the toe, moving back exactly as fast as the ground.
    const t = u / planted;
    along = reach * (1 - 2 * t);
    foot =
      t < 0.25
        ? 0.22 * (1 - t * 4)
        : -push * smooth(clamp((t - 0.55) / 0.45, 0, 1));
  } else {
    // The heel kicks up behind, then the knee drives forward and the toes come up to land.
    const t = (u - planted) / (1 - planted);
    along = -reach * Math.cos(Math.PI * t);
    lift =
      (actor.crouched ? 0.07 : 0.09 + 0.25 * run) *
      Math.sin(Math.PI * t ** 0.8);
    foot =
      -push * (1 - smooth(clamp(t / 0.8, 0, 1))) -
      0.5 * run * Math.sin(Math.PI * Math.min(1, t * 1.6)) +
      0.22 * smooth(clamp((t - 0.6) / 0.4, 0, 1));
  }
  // Both feet share the hips: lower on the move, dipping as weight lands and rising in between.
  const both = gait.cycle * 2,
    sink = actor.crouched ? 0 : 0.04 + 0.01 * run,
    bob = (0.006 + 0.022 * run) * Math.cos(TURN * (both - planted)),
    hipY =
      (actor.crouched ? HIP_CROUCHED : HIP_STANDING) - amount * (sink + bob),
    hipZ = actor.crouched ? CROUCH_SIT : 0,
    hip = [side * 0.088 * c, hipY, hipZ + side * 0.088 * s];
  foot *= amount;
  lift *= amount;
  // With the heel up the boot pivots on its toe, which carries the ankle forward.
  const roll =
    foot < 0 ? 0.178 * (1 - Math.cos(foot)) - 0.13 * Math.sin(foot) : 0;
  // Feet land nearer the middle line at speed, and follow the hips' turn.
  const track = side * spread * (1 - 0.35 * run * amount),
    step = along * amount + roll,
    ankle = [
      track * c + Math.sin(gait.axis) * step,
      ankleOver(foot) + lift,
      track * s - Math.cos(gait.axis) * step + side * stance * (1 - amount),
    ];
  if (actor.sliding) {
    // A hook slide: left leg out in front on its heel, right leg folded under.
    ankle[2] = left ? -0.34 : 0.28;
    ankle[1] = left ? 0.13 : 0.21;
    foot = left ? 0.4 : -0.7;
  } else if (actor.airborne) {
    // Knees drawn up, one foot trailing.
    ankle[1] = left ? 0.3 : 0.24;
    ankle[2] = left ? -0.02 : 0.2;
    foot = left ? -0.15 : -0.6;
  } else if (actor.crouched && amount < 1) {
    // Down on the right knee, easing out of it as the first step is taken.
    const kneel = 1 - amount;
    ankle[2] += ((left ? -0.06 : 0.3) - side * stance) * kneel;
    if (!left) ankle[1] += 0.08 * kneel;
    foot += (left ? 0 : -0.7) * kneel;
  }
  // At full stretch the foot leaves the ground rather than the leg growing.
  const longest = LEG_BONE * 2 - 0.004,
    flat = Math.hypot(ankle[0] - hip[0], ankle[2] - hip[2]);
  ankle[1] = Math.max(
    ankle[1],
    hipY - Math.sqrt(Math.max(0, longest ** 2 - flat ** 2)),
  );
  // Standing at ease the knees are almost straight.
  const bone =
      actor.crouched || actor.airborne ? LEG_BONE : 0.396 + 0.014 * amount,
    knee = elbowAt(hip, ankle, [s, 0, -c], bone, bone);
  return { hip, knee, ankle, lift, foot };
}
