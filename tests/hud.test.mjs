// The minimap must never show an enemy the player could not see; notices read as sentences.
import test from "node:test";
import assert from "node:assert/strict";
import { inSight, Minimap } from "../src/minimap.js";
import { noticeText } from "../src/hud.js";

const open = { visible: () => true },
  walled = { visible: () => false },
  eye = { x: 0, y: 0, z: 0, eye: 1.58, yaw: 0, pitch: 0 },
  view = { fov: 83, zoom: 1, aspect: 16 / 9 };

test("an enemy counts as seen only inside the view and with a clear line", () => {
  assert.equal(inSight(open, eye, { x: 0, y: 0, z: -10 }, view), true);
  assert.equal(inSight(walled, eye, { x: 0, y: 0, z: -10 }, view), false);
  assert.equal(inSight(open, eye, { x: 0, y: 0, z: 10 }, view), false);
  assert.equal(inSight(open, eye, { x: 30, y: 0, z: -10 }, view), false);
  // Yaw turns clockwise from north, so facing east shows what is east.
  const east = { ...eye, yaw: Math.PI / 2 };
  assert.equal(inSight(open, east, { x: 10, y: 0, z: 0 }, view), true);
  assert.equal(inSight(open, east, { x: 0, y: 0, z: -10 }, view), false);
  // Looking at the floor, or through a scope, narrows what is on screen.
  assert.equal(
    inSight(open, { ...eye, pitch: -1.3 }, { x: 0, y: 0, z: -10 }, view),
    false,
  );
  const wide = { x: 6, y: 0, z: -10 };
  assert.equal(inSight(open, eye, wide, view), true);
  assert.equal(inSight(open, eye, wide, { ...view, zoom: 3.5 }), false);
});

test("the map draws no unseen enemy, and marks a shot where it was fired", () => {
  const map = new Minimap({
    getContext: () => new Proxy({}, { get: () => () => {} }),
    width: 100,
    height: 100,
  });
  const enemy = {
      id: 5,
      team: 1,
      x: 0,
      y: 0,
      z: -10,
      yaw: 0,
      alive: true,
      flash: 0,
    },
    me = { ...eye, id: 0, team: 0, alive: true },
    game = {
      arena: walled,
      match: {},
      player: me,
      actors: [me, enemy],
      time: 0,
    };
  map.arena = walled;
  map.scale = 1;
  const diamonds = () => {
    const drawn = [];
    map.shape = (points, x, y, size, angle, fill) =>
      points.length === 4 && points[1][0] === 1 && drawn.push([x, y, fill]);
    map.draw(game, view);
    map.draw(game, view);
    return drawn;
  };
  assert.equal(diamonds().length, 0);
  enemy.flash = 0.05;
  map.draw(game, view);
  enemy.flash = 0;
  enemy.x = 20;
  // The mark stays where the shot was heard; it does not follow the enemy.
  assert.ok(diamonds().every(([x]) => x === 50));
  game.time = 1.1;
  assert.equal(diamonds().length, 0);
  game.arena = map.arena = open;
  enemy.x = 0;
  assert.ok(diamonds().length > 0);
  enemy.hidden = true;
  assert.equal(diamonds().length, 0);
});

test("simulation notices become plain sentences with the real name", () => {
  const events = [{ victim: "McReed" }];
  assert.equal(noticeText("ELIMINATED MCREED", events), "Eliminated McReed");
  assert.equal(noticeText("HEADSHOT · MCREED", events), "Headshot · McReed");
  assert.equal(noticeText("DEPLOYED AT B"), "Deployed at B");
  assert.equal(noticeText("RESUPPLIED"), "Resupplied");
});
