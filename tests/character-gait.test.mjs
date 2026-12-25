import test from "node:test";
import assert from "node:assert/strict";
import {
  GaitTracker,
  HIP_STANDING,
  legPose,
  steadyGait,
  LEG_BONE,
} from "../src/character-gait.js";

const span = (p, q) => Math.hypot(...p.map((v, i) => v - q[i]));
// The lowest point of the boot's sole, and the toe's place, in the body's frame.
const sole = ({ ankle, foot }) =>
  Math.min(
    ...[-0.178, 0.088].map(
      (z) => ankle[1] - 0.13 * Math.cos(foot) - z * Math.sin(foot),
    ),
  );

test("legs keep their length, bend forward and never pass through the floor", () => {
  for (const crouched of [false, true])
    for (const sprinting of [false, true]) {
      const actor = { id: 0, moving: true, crouched, sprinting };
      for (let t = 0; t < 2; t += 0.02)
        for (const side of [-1, 1]) {
          const pose = legPose(actor, steadyGait(actor, t), side);
          assert.ok(Math.abs(span(pose.hip, pose.knee) - LEG_BONE) < 1e-9);
          assert.ok(Math.abs(span(pose.knee, pose.ankle) - LEG_BONE) < 1e-9);
          assert.ok(sole(pose) > -1e-9);
          assert.ok(pose.knee[2] < (pose.hip[2] + pose.ankle[2]) / 2);
        }
      assert.deepEqual(actor, { id: 0, moving: true, crouched, sprinting });
    }
});

// Walk an actor in one direction relative to its aim and watch each planted ankle on the ground.
for (const [name, speed, state] of [
  ["walk", 4.5, {}],
  ["bot walk", 3.6, {}],
  ["sprint", 7, { sprinting: true }],
  ["crouch", 2.2, { crouched: true }],
])
  test(`${name}: planted feet do not skate, whichever way the soldier moves`, () => {
    for (const heading of state.sprinting
      ? [0]
      : [0, 0.8, 1.57, -1.57, 2.4, 3.1]) {
      const yaw = 0.7,
        a = { id: 3, x: 0, z: 0, yaw, alive: true, moving: true, ...state },
        tracker = new GaitTracker(),
        dt = 1 / 60,
        last = {};
      let planted = 0;
      for (let i = 0; i < 240; i++) {
        a.x += Math.sin(yaw + heading) * speed * dt;
        a.z -= Math.cos(yaw + heading) * speed * dt;
        tracker.update([a], dt);
        if (i < 60) continue;
        for (const side of [-1, 1]) {
          const { ankle, foot, lift } = legPose(a, tracker.get(3), side),
            c = Math.cos(yaw),
            s = Math.sin(yaw),
            down = lift === 0 && Math.abs(foot) < 1e-3,
            now = [
              a.x + c * ankle[0] - s * ankle[2],
              a.z + s * ankle[0] + c * ankle[2],
            ];
          if (down && last[side]) {
            planted++;
            assert.ok(
              span(now, last[side]) < 0.004,
              `${heading}: ${span(now, last[side])}`,
            );
          }
          last[side] = down ? now : null;
        }
      }
      assert.ok(planted > 10, `${planted} planted frames`);
    }
  });

test("a soldier who stops settles, and one pushing on a wall does not step", () => {
  const a = { id: 1, x: 0, z: 0, yaw: 0, alive: true, moving: true },
    tracker = new GaitTracker();
  for (let i = 0; i < 60; i++) {
    a.z -= 0.075;
    tracker.update([a], 1 / 60);
  }
  assert.equal(tracker.get(1).amount, 1);
  for (let i = 0; i < 60; i++) tracker.update([a], 1 / 60);
  assert.ok(tracker.get(1).amount < 0.01);
  assert.ok(
    Math.abs(legPose(a, tracker.get(1), 1).hip[1] - HIP_STANDING) < 0.01,
  );
  // Respawning, being hidden online and dying all start afresh.
  for (const [x, alive] of [
    [50, true],
    [Infinity, true],
    [50, true],
    [50, false],
  ]) {
    Object.assign(a, { x, alive });
    tracker.update([a], 1 / 60);
    assert.equal(tracker.get(1).amount, 0);
    assert.ok(Number.isFinite(tracker.get(1).cycle));
  }
});

test("idle and sliding feet stay planted without cycling", () => {
  for (const actor of [
    { id: 1, moving: false },
    { id: 1, moving: true, sliding: true, crouched: true },
  ]) {
    const at = (t) => legPose(actor, steadyGait(actor, t), 1);
    assert.deepEqual(at(0).ankle, at(0.02).ankle);
    assert.equal(at(1).lift, 0);
  }
});
