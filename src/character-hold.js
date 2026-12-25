// How a soldier holds the gun, worked out each frame from the actor's current state alone:
// where the butt sits, where the gun points, and where the elbows go.
import { WEAPONS, weaponBase } from "./weapons.js";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
  smooth = (t) => t * t * (3 - 2 * t);
// Shoulder to elbow, and elbow to wrist, for a 1.8 m figure.
export const UPPER_ARM = 0.29,
  FOREARM = 0.27;
// The butt's place in upper-body space [right, up from the hips, back], and the inward turn
// of the muzzle, per original weapon (0-4). `low` is carried ready, `aim` sighted.
const HOLDS = [
  // Rifle: carried under the arm, brought up to the shoulder pocket to aim.
  { low: [0.165, 0.375, -0.01], aim: [0.098, 0.535, -0.09], twist: 0.05 },
  // Submachine gun: tight to the chest and square on.
  { low: [0.15, 0.385, -0.02], aim: [0.085, 0.55, -0.08], twist: 0.03 },
  // Pistol: pushed out from the breastbone in both hands.
  { low: [0.03, 0.42, -0.02], aim: [0.02, 0.63, 0], twist: 0.01 },
  // Marksman rifle: muzzle carried a little further across the body.
  { low: [0.17, 0.37, 0], aim: [0.098, 0.53, -0.09], twist: 0.09 },
  // Machine gun: clamped under the arm, brought up to the shoulder only to aim.
  { low: [0.185, 0.29, 0.02], aim: [0.105, 0.52, -0.08], twist: 0.07 },
];
// How far ahead of its pivot a pistol is held, ready and aimed.
const PISTOL_REACH = [0.42, 0.5];

// A pistol is known by its hold (both hands together), so the menu need not name the weapon.
export const holdsPistol = ({ grip, support }) =>
  Math.abs(grip[2] - support[2]) < 0.08;

// Returns { stock, twist, pitch, back, hand }: `back` is a pistol's distance ahead of the pivot
// (0 for a long gun), and `hand` is where the support hand is during a reload: 0 on the gun,
// 1 at the magazine, 2 at the belt.
// `cycle` counts strides (see character-gait.js), so the gun swings with the legs.
export function holdPose(a, cycle, pistol) {
  const hold = HOLDS[pistol ? 2 : weaponBase(a.weapon)],
    aiming = a.aim && !a.sprinting && !(a.reload > 0),
    [x, u, z] = aiming ? hold.aim : hold.low,
    pose = {
      stock: [x, u, z],
      twist: hold.twist,
      pitch: clamp((a.pitch || 0) * 0.85, -0.6, 0.6),
      back: pistol ? PISTOL_REACH[aiming ? 1 : 0] : 0,
      hand: 0,
    };
  if (a.lowReady) {
    // Between rounds: muzzle down and across the body.
    pose.pitch = -0.5;
    pose.twist = pistol ? 0.12 : 0.72;
    pose.stock = pistol ? [0.03, 0.44, 0] : [0.135, 0.44, -0.095];
    if (pistol) pose.back = 0.38;
    return pose;
  }
  if (a.sprinting) {
    // Carried across the chest, swinging with the stride.
    const swing = Math.sin(cycle * Math.PI * 2);
    pose.pitch = (pistol ? -0.55 : -0.42) + swing * 0.05;
    pose.twist = (pistol ? 0.25 : 0.8) + swing * 0.07;
    pose.stock = pistol ? [0.05, 0.4, 0] : [0.16, 0.42 + swing * 0.012, -0.12];
    if (pistol) pose.back = 0.34;
  } else if (a.airborne) {
    pose.pitch -= 0.08;
  }
  if (a.reload > 0) {
    // Muzzle up and in while the left hand strips the magazine and fetches another.
    const total = a.reloadTime || WEAPONS[a.weapon]?.reload || 2,
      t = clamp(1 - a.reload / total, 0, 1),
      ease = smooth(clamp(Math.min(t / 0.12, (1 - t) / 0.14), 0, 1));
    pose.pitch += (pistol ? 0.3 : 0.24) * ease;
    pose.twist += (pistol ? 0.3 : 0.26) * ease;
    if (pistol) pose.back -= 0.1 * ease;
    const step = (from, to) => smooth(clamp((t - from) / (to - from), 0, 1));
    pose.hand =
      step(0.02, 0.14) + step(0.2, 0.36) - step(0.46, 0.64) - step(0.78, 0.96);
  }
  // Recoil: the shot's flash gives the jolt; `kick` (not sent for other players) the settling.
  const jolt = clamp((a.flash || 0) / 0.055, 0, 1) + (a.kick || 0) * 8;
  pose.stock[2] += Math.min(1.5, jolt) * 0.012;
  pose.pitch += Math.min(1.5, jolt) * (pistol ? 0.07 : 0.018);
  return pose;
}

// Two-bone arm (or leg): the elbow between a shoulder and a wrist, bent toward `pole`. A wrist
// out of reach straightens the arm.
export function elbowAt(
  shoulder,
  wrist,
  pole,
  upper = UPPER_ARM,
  fore = FOREARM,
) {
  const d = wrist.map((v, i) => v - shoulder[i]),
    span = Math.hypot(...d),
    n = d.map((v) => v / span),
    reach = clamp(span, Math.abs(upper - fore), upper + fore),
    along = (upper ** 2 - fore ** 2 + reach ** 2) / (2 * reach),
    bend = Math.sqrt(Math.max(0, upper ** 2 - along ** 2)),
    k = pole[0] * n[0] + pole[1] * n[1] + pole[2] * n[2],
    side = pole.map((v, i) => v - n[i] * k),
    length = Math.hypot(...side) || 1;
  return shoulder.map((v, i) => v + n[i] * along + (side[i] / length) * bend);
}

// Slide `point` back along the unit `axis` until it is within `reach` of `from`, so a short
// arm holds a long handguard nearer the magazine instead of stretching.
export function withinReach(point, axis, from, reach) {
  const d = point.map((v, i) => v - from[i]),
    b = d[0] * axis[0] + d[1] * axis[1] + d[2] * axis[2],
    c = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 - reach ** 2;
  if (c <= 0) return point;
  const s = -b - Math.sqrt(Math.max(0, b * b - c));
  return point.map((v, i) => v + axis[i] * s);
}
