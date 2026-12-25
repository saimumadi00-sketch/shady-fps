// Team Deathmatch respawns: beside the nearest teammate, never the same spot, never into a fight.
import test from "node:test";
import assert from "node:assert/strict";
import { OfflineSimulation } from "../src/game.js";
import { ENEMY_SPAWN_CLEARANCE } from "../src/match.js";
import { TDM_MAPS } from "../src/maps/tdm-maps.js";
import { distance } from "../src/math.js";

const start = (options) => {
  let seed = 7;
  const game = new OfflineSimulation(
    { keys: new Set(), actions: new Set(), consume: () => false, clear() {} },
    { play() {} },
    () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32,
    options,
  );
  game.start("normal");
  return game;
};
const fall = (game, a) => {
  Object.assign(a, { alive: false, respawn: 0 });
  game.spawns.respawn(a);
};

for (const { id } of TDM_MAPS)
  test(`${id}: respawns are random spots beside the nearest teammate`, () => {
    const game = start({ map: id }),
      me = game.player,
      mates = game.actors.filter((a) => a.team === 0 && a !== me),
      enemies = game.actors.filter((a) => a.team === 1),
      spots = new Set();
    let beside = 0;
    // One teammate and one enemy, each at a base point the other cannot see.
    for (const a of [...mates.slice(1), ...enemies.slice(1)]) a.alive = false;
    const [m, e] = game.arena.spawns[0]
      .flatMap((p) => game.arena.spawns[1].map((q) => [p, q]))
      .map((pair) => pair.map((p) => ({ ...p, y: 0 })))
      .find(([p, q]) => !game.arena.visible(q, p));
    Object.assign(mates[0], m);
    Object.assign(enemies[0], e);
    for (let i = 0; i < 30; i++) {
      Object.assign(me, { x: mates[0].x, z: mates[0].z });
      fall(game, me);
      assert.ok(me.alive && !game.arena.outside(me));
      // Now and then every try is in view, and the base is the fallback.
      if (distance(me, mates[0]) > 8.01) continue;
      beside++;
      assert.ok(!game.arena.blocked(me.x, me.z));
      for (const e of enemies.slice(0, 1)) {
        assert.ok(distance(me, e) >= ENEMY_SPAWN_CLEARANCE);
        assert.ok(!game.arena.visible(e, me));
      }
      assert.equal(me.yaw, mates[0].yaw);
      spots.add(`${me.x.toFixed(1)},${me.z.toFixed(1)}`);
    }
    assert.ok(beside >= 25, `${beside} of 30 beside the teammate`);
    assert.ok(spots.size > 20, `${spots.size} different spots`);
  });

test("the closest teammate to where you fell is chosen", () => {
  const game = start({ map: "sadarghat" }),
    me = game.player,
    [near, far] = game.actors.filter((a) => a.team === 0 && a !== me);
  for (const a of game.actors) a.alive = a === near || a === far;
  Object.assign(near, { ...game.arena.spawns[1][0] });
  Object.assign(far, { ...game.arena.spawns[0][0] });
  Object.assign(me, { x: near.x, z: near.z });
  fall(game, me);
  assert.ok(distance(me, near) <= 8.01);
});

for (const { id } of TDM_MAPS)
  test(`${id}: with no teammate left, respawns are still random`, () => {
    const game = start({ map: id }),
      spots = new Set();
    for (const a of game.actors) if (a.team === 0) a.alive = false;
    for (let i = 0; i < 30; i++) {
      fall(game, game.player);
      assert.ok(Number.isFinite(game.player.yaw));
      assert.ok(!game.arena.blocked(game.player.x, game.player.z));
      spots.add(`${game.player.x.toFixed(1)},${game.player.z.toFixed(1)}`);
    }
    assert.ok(spots.size > 20, `${spots.size} different spots`);
  });

test("with no safe teammate, or in Conquest, players return to base", () => {
  const atBase = (game) =>
    game.arena.spawns[0].some((p) => distance(p, game.player) < 8.01);
  const alone = start({ map: "sadarghat" });
  for (const a of alone.actors) if (a.team === 0) a.alive = false;
  fall(alone, alone.player);
  assert.ok(atBase(alone));
  const overrun = start({ map: "sadarghat" }),
    mates = overrun.actors.filter((a) => a.team === 0 && a.id);
  for (const m of mates) Object.assign(m, { ...overrun.arena.spawns[1][0] });
  fall(overrun, overrun.player);
  assert.ok(atBase(overrun));
  const conquest = start({ mode: "conquest" });
  fall(conquest, conquest.player);
  assert.ok(atBase(conquest));
});
