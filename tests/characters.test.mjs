// The instance buffers are finite, so each soldier keeps to a budget; the menu finds the gun by
// its signature box.
import test from "node:test";
import assert from "node:assert/strict";
import { drawCharacter } from "../src/characters.js";
import { DISTANT, SHAPES } from "../src/shapes.js";
import { WEAPONS, hitboxes } from "../src/weapons.js";
import {
  elbowAt,
  holdPose,
  withinReach,
  FOREARM,
  UPPER_ARM,
} from "../src/character-hold.js";

function draw(classId, weapon, blockGun, pose = {}) {
  const parts = [];
  drawCharacter(
    (x, y, z, w, h, d, color, angle = 0, pitch = 0, shape = "box") =>
      parts.push({ n: [x, y, z, w, h, d, ...color, angle, pitch], shape }),
    {
      id: 0,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      team: 0,
      classId,
      weapon,
      shield: 1,
      ...pose,
    },
    0.4,
    true,
    blockGun,
  );
  return parts;
}
const isGun = ({ n }) => n[3] === 0.13 && n[4] === 0.13 && n[5] === 0.65;

for (const classId of ["assault", "engineer", "recon", "support"])
  test(`${classId}: known shapes, within the instance and triangle budget`, () => {
    for (const weapon of WEAPONS.keys())
      for (const pose of [
        {},
        { aim: true, pitch: 1.2 },
        { moving: true, sprinting: true },
        { crouched: true },
        { crouched: true, sliding: true, moving: true },
        { airborne: true },
        { reload: 1, reloadTime: 2.4, flash: 0.05, kick: 0.07 },
      ]) {
        const parts = draw(classId, weapon, true, pose),
          used = {};
        let triangles = 0;
        for (const { n, shape } of parts) {
          assert.ok(SHAPES[shape], `unknown shape ${shape}`);
          assert.ok(n.every(Number.isFinite));
          used[shape] = (used[shape] || 0) + 1;
          triangles += SHAPES[shape].length / 18;
        }
        assert.ok(parts.length <= 100, `${parts.length} instances`);
        // Up close; from afar the DISTANT shapes stand in.
        assert.ok(triangles <= 9500, `${triangles} triangles`);
        // Ten soldiers must fit in half of a shape's buffer.
        assert.ok(Math.max(...Object.values(used)) <= 50);
        const afar = parts.reduce(
          (sum, { shape }) => sum + SHAPES[DISTANT[shape] || shape].length / 18,
          0,
        );
        assert.ok(afar <= 5000, `${afar} triangles from afar`);
        assert.equal(parts.filter(isGun).length, 0);
      }
    assert.equal(draw(classId, 0, false).filter(isGun).length, 1);
  });

test("the headgear stays on the head hitbox in every stance", () => {
  // The team band is the one tube this shallow.
  for (const pose of [
    {},
    { aim: true },
    { pitch: 1.4, aim: true },
    { pitch: -1.4 },
    { crouched: true, aim: true },
    { moving: true },
    { moving: true, sprinting: true },
  ])
    for (const classId of ["assault", "engineer", "recon", "support"]) {
      const head = hitboxes({ x: 0, y: 0, z: 0, ...pose })[1],
        parts = draw(classId, 0, true, pose),
        drums = parts.filter(({ shape }) => shape === "tube"),
        band = drums.find(({ n }) => n[4] >= 0.036 && n[4] <= 0.04);
      assert.ok(Math.abs(band.n[0] - head.x) < 0.04);
      assert.ok(Math.abs(band.n[1] - head.y) < head.h / 2);
      assert.ok(Math.abs(band.n[2] - head.z) < 0.1);
    }
});

test("fields other players' clients never see are optional", () => {
  const full = { flash: 0.05, reload: 1, reloadTime: 2, aim: true };
  assert.equal(
    draw("assault", 0, true, full).length,
    draw("assault", 0, true, { ...full, kick: 0.05, vy: -3 }).length,
  );
  for (const { n } of draw("recon", 2, true, { reload: 0.8 }))
    assert.ok(n.every(Number.isFinite));
});

test("arms keep their bone lengths and hands stay in reach", () => {
  const shoulder = [0.2, 1.4, 0],
    wrist = [0.1, 1.35, -0.4],
    elbow = elbowAt(shoulder, wrist, [0.5, -1, 0]),
    span = (p, q) => Math.hypot(...p.map((v, i) => v - q[i]));
  assert.ok(Math.abs(span(shoulder, elbow) - UPPER_ARM) < 1e-9);
  assert.ok(Math.abs(span(elbow, wrist) - FOREARM) < 1e-9);
  assert.ok(elbow[1] < wrist[1]);
  const near = withinReach([0, 1.4, -0.9], [0, 0, 1], shoulder, 0.55);
  assert.ok(Math.abs(span(near, shoulder) - 0.55) < 1e-9);
  assert.ok(near[2] < 0);
});

test("a reload takes the support hand to the belt and back", () => {
  const at = (left) =>
    holdPose({ id: 0, weapon: 0, reload: left, reloadTime: 2 }, 0, false).hand;
  assert.ok(at(1.999) < 0.01);
  assert.equal(at(1.2), 2);
  assert.ok(at(0.001) < 0.01);
});
