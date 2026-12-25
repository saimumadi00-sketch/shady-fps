// Every Team Deathmatch map must be fair, navigable by bots and actually playable.
import test from "node:test";
import assert from "node:assert/strict";
import { OfflineSimulation } from "../src/game.js";
import { RETURN_LIMIT, TDM_RULES } from "../src/match.js";
import { Arena, NavigationSystem } from "../src/world.js";
import { isDetail } from "../src/renderer.js";
import { SHAPES } from "../src/shapes.js";
import { TDM_MAPS, tdmMap, tdmOverview } from "../src/maps/tdm-maps.js";

const near = (a, b) => Math.abs(a - b) < 1e-6;

test("map registry falls back to Yard 07 and every id is unique", () => {
  assert.equal(tdmMap("nope").id, "yard");
  assert.equal(new Set(TDM_MAPS.map((m) => m.id)).size, TDM_MAPS.length);
  assert.ok(TDM_MAPS.length >= 4);
  assert.equal(new Arena("conquest", "railcut").mapId, "outpost");
});

for (const map of TDM_MAPS)
  test(`${map.name}: fair, enclosed, navigable spawns`, () => {
    const arena = new Arena("tdm", map.id);
    assert.equal(arena.name, map.name);
    // Five clear spawns per team, mirrored across the centre.
    assert.deepEqual(
      arena.spawns.map((s) => s.length),
      [5, 5],
    );
    for (const team of arena.spawns)
      for (const p of team) {
        assert.equal(arena.blocked(p.x, p.z, 0.6), false, JSON.stringify(p));
        assert.ok(
          Math.abs(p.x) < map.bounds.w / 2 && Math.abs(p.z) < map.bounds.d / 2,
        );
      }
    for (const p of arena.spawns[0])
      assert.ok(
        arena.spawns[1].some((q) => near(q.x, -p.x) && near(q.z, -p.z)),
      );
    // Point symmetry: every solid on the playable floor has a twin at (-x, -z).
    for (const b of arena.solids.filter((b) => !arena.outside(b)))
      assert.ok(
        arena.solids.some(
          (o) =>
            near(o.x, -b.x) &&
            near(o.z, -b.z) &&
            near(o.y, b.y) &&
            near(o.w, b.w) &&
            near(o.d, b.d) &&
            near(o.h, b.h),
        ),
        "unmirrored solid " + JSON.stringify(b),
      );
    // No way out: points just beyond the playable floor are walled off.
    for (const [x, z] of [
      [map.bounds.w / 2 + 0.4, 0],
      [-map.bounds.w / 2 - 0.4, 0],
      [0, map.bounds.d / 2 + 0.4],
      [0, -map.bounds.d / 2 - 0.4],
    ])
      assert.ok(arena.blocked(x, z, 0.1), `edge ${x},${z}`);
    // Bots can walk from every spawn to every enemy spawn without stepping through walls.
    const nav = new NavigationSystem(arena);
    assert.ok(nav.nodes.length > 80);
    for (const a of arena.spawns[0])
      for (const b of arena.spawns[1]) {
        const path = nav.path(a, b);
        assert.ok(path.length > 5, `${map.id} path ${a.z} -> ${b.z}`);
        for (let i = 1; i < path.length; i++) {
          const p = path[i - 1],
            q = path[i];
          assert.equal(
            arena.blocked((p.x + q.x) / 2, (p.z + q.z) / 2, 0.3),
            false,
          );
        }
      }
    // The overview draws the cover but not the perimeter.
    const svg = tdmOverview(arena, "mapOverview");
    assert.match(svg, /^<svg id="mapOverview"/);
    assert.ok((svg.match(/<rect/g) || []).length > 6);
  });

for (const map of TDM_MAPS)
  test(`${map.name}: a bot-only match produces fights on both sides`, () => {
    let seed = 7;
    const game = new OfflineSimulation(
      { keys: new Set(), actions: new Set(), consume: () => false, clear() {} },
      { play() {} },
      () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296,
      { map: map.id, humanControllers: new Map() },
    );
    assert.equal(game.mapId, map.id);
    game.start("hard");
    for (let i = 0; i < 120 * 60 && game.match.state === "playing"; i++)
      game.update(1 / 60);
    const kills = [0, 1].map((t) =>
      game.actors.filter((a) => a.team === t).reduce((n, a) => n + a.kills, 0),
    );
    assert.ok(kills[0] > 0 && kills[1] > 0, `${map.id} kills ${kills}`);
    for (const a of game.actors) {
      assert.ok(Number.isFinite(a.x) && Number.isFinite(a.z));
      assert.ok(
        Math.abs(a.x) < map.bounds.w / 2 && Math.abs(a.z) < map.bounds.d / 2,
      );
    }
  });

// Bot routes must not favour a side: on a point-symmetric map, the route between two mirrored
// endpoints is the mirror image of the original. A fixed neighbour order once bent the two
// teams' routes differently and gave Quarry's east spawn about 70% of bot-only wins.
for (const map of TDM_MAPS)
  test(`${map.name}: bot routes are mirror images for both teams`, () => {
    const arena = new Arena("tdm", map.id),
      nav = new NavigationSystem(arena),
      flip = (p) => ({ x: -p.x || 0, z: -p.z || 0 });
    const ends = [...arena.spawns[0], ...arena.spawns[1]];
    for (let i = 0; i < nav.nodes.length; i += 7) ends.push(nav.nodes[i]);
    for (const a of ends)
      for (const b of ends) {
        const route = nav.path(a, b),
          mirrored = nav.path(flip(a), flip(b));
        assert.deepEqual(
          mirrored.map(({ x, z }) => [x, z]),
          route.map((p) => [-p.x || 0, -p.z || 0]),
          `${map.id} ${a.x},${a.z} -> ${b.x},${b.z}`,
        );
      }
  });

// Sadarghat's river edge is open: out over the parapet, then back in or lose a life.
test("leaving the map starts a countdown that kills, and returning stops it", () => {
  const input = {
      keys: new Set(["KeyW"]),
      actions: new Set(),
      dx: 0,
      dy: 0,
      moveX: 0,
      moveY: 0,
      consume(k) {
        return this.actions.delete(k);
      },
      clear() {},
    },
    game = new OfflineSimulation(input, { play() {} }, Math.random, {
      map: "sadarghat",
    }),
    me = game.player,
    run = (seconds, each) => {
      for (let i = 0; i < seconds * 60; i++) {
        // Only this player matters here: keep everyone else out of it.
        for (const a of game.actors)
          if (a !== me)
            Object.assign(a, { x: 0, z: -18, alive: false, respawn: 9 });
        each?.();
        game.update(1 / 60);
      }
    };
  game.start("easy");
  // Walking stops at the parapet; a round passes over it.
  Object.assign(me, { x: -10, z: 17, yaw: Math.PI });
  run(2);
  assert.ok(me.z < 19 && me.outside === 0);
  assert.ok(game.arena.ray([-10, 1.5, 17], [0, 0, 1]) > 5);
  // A jump clears it, and the launches keep the shallows small.
  run(1.5, () => input.actions.add("Space"));
  assert.ok(me.z > 19.6 && me.z < 22.5 && me.outside > 0, `z ${me.z}`);
  assert.ok(me.y < 0.9);
  // Back over the parapet in time: the count is wiped.
  me.yaw = 0;
  run(2, () => input.actions.add("Space"));
  assert.ok(me.alive && me.z < 19 && me.outside === 0, `z ${me.z}`);
  // Stay out and it costs a life, with no kill for the enemy.
  Object.assign(me, { x: -10, z: 21, y: 0, yaw: Math.PI });
  run(RETURN_LIMIT - 0.1);
  assert.equal(me.alive, true);
  run(0.2);
  assert.equal(me.alive, false);
  assert.equal(me.deaths, 1);
  assert.deepEqual(game.match.scores, [0, 0]);
  run(TDM_RULES.respawn + 0.1);
  assert.ok(me.alive && me.outside === 0 && !game.arena.outside(me));
  // Nobody can wade off sideways or between the boats.
  for (const [x, z] of [
    [-28, 21.5],
    [28, 21.5],
    [0.2, 26.2],
  ])
    assert.ok(game.arena.blocked(x, z, 0.36, -0.6), `${x},${z}`);
});

// The Low preset may thin out decoration, but never anything that stops a player or a bullet.
for (const map of TDM_MAPS.filter((m) => m.look))
  test(`low detail keeps ${map.name} light and all its cover`, () => {
    const { boxes, solids, look, bounds } = new Arena("tdm", map.id),
      arena = { boxes, solids, look, bounds },
      triangles = (list) =>
        list
          .filter((b) => !b.hidden)
          .reduce((n, b) => n + SHAPES[b.shape || "box"].length / 18, 0),
      main = boxes.filter((b) => !isDetail(arena, b));
    // Old Dhaka is the densest: Low must shed over 30% of it, and no other map may cost more.
    assert.ok(triangles(main) < 37500, `${triangles(main)} triangles`);
    if (map.id === "dhaka") assert.ok(triangles(main) < triangles(boxes) * 0.7);
    assert.ok(solids.every((b) => main.includes(b)));
  });

test("low detail leaves the older maps alone", () => {
  const yard = new Arena("tdm", "yard");
  assert.ok(!yard.boxes.some((b) => isDetail(yard, b)));
  // The lobby draws older maps as a bare scene of boxes under a sky.
  assert.equal(isDetail({ look: {} }, yard.boxes[0]), false);
});
