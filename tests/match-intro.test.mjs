// The opening must find room for the convoy on every map, stay out of walls, and hold the match.
import test from "node:test";
import assert from "node:assert/strict";
import { OfflineSimulation } from "../src/game.js";
import { MatchIntro, INTRO_SECONDS } from "../src/match-intro.js";
import { TDM_MAPS } from "../src/maps/tdm-maps.js";
import { RoomService } from "../server/rooms.mjs";

const idle = {
  keys: new Set(),
  actions: new Set(),
  consume: () => false,
  clear() {},
};
const start = (options) => {
  const game = new OfflineSimulation(idle, { play() {} }, Math.random, options);
  game.start("normal");
  return game;
};

for (const options of [
  ...TDM_MAPS.map((m) => ({ map: m.id })),
  { mode: "conquest" },
])
  test(`${options.map || "outpost"}: both squads arrive, line up and hand over`, () => {
    const game = start(options),
      intro = new MatchIntro(game.arena),
      lines = {};
    assert.ok(intro.stages[0] && intro.stages[1]);
    for (let left = INTRO_SECONDS; left > 0; left -= 1 / 60) {
      const { shot, team, camera, actors, boxes } = intro.frame(game, left, 83);
      for (const v of [camera.x, camera.y, camera.z, camera.yaw, camera.pitch])
        assert.ok(Number.isFinite(v));
      assert.equal(
        game.arena.blocked(camera.x, camera.z, 0.1, camera.y, 0.1),
        false,
        `camera in a wall during ${shot}`,
      );
      if (team === undefined) continue;
      assert.ok(boxes.length > 50);
      for (const a of actors)
        assert.equal(game.arena.blocked(a.x, a.z, 0.2, a.y, 1.7), false);
      lines[shot] = actors;
    }
    for (const [shot, team] of [
      ["own", 0],
      ["enemy", 1],
    ]) {
      assert.equal(lines[shot].length, 5);
      for (const a of lines[shot]) {
        assert.equal(a.team, team);
        assert.ok(a.y === 0 && !a.moving);
      }
    }
    // The last frame is the first-person view, so play starts without a cut.
    const { camera } = intro.frame(game, 1e-9, 83),
      me = game.player;
    assert.ok(
      Math.hypot(camera.x - me.x, camera.y - me.y - me.eye, camera.z - me.z) <
        0.01,
    );
    assert.ok(Math.abs(camera.fov - 83) < 0.01 && camera.yaw === me.yaw);
  });

test("the clock and the fighters wait for the opening", () => {
  const game = start({ map: "dhaka" }),
    at = () => game.actors.map((a) => [a.x, a.z]),
    before = at();
  game.match.intro = 2;
  for (let i = 0; i < 119; i++) game.update(1 / 60);
  assert.deepEqual(at(), before);
  assert.equal(game.match.remaining, game.match.rules.duration);
  for (let i = 0; i < 60; i++) game.update(1 / 60);
  assert.equal(game.match.intro, 0);
  assert.notDeepEqual(at(), before);
  assert.ok(game.match.remaining < game.match.rules.duration);
});

test("rooms share one opening through their snapshots", () => {
  const service = new RoomService({ introSeconds: 1 }),
    host = service.join({ mode: "tdm" }, true);
  service.start(host);
  assert.equal(service.snapshot(host).match.intro, 1);
  for (let i = 0; i < 61; i++) service.tick(1 / 60);
  assert.equal(service.snapshot(host).match.intro, 0);
});
