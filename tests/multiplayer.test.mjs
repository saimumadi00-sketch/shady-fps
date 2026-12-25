import test from "node:test";
import assert from "node:assert/strict";
import {
  RoomService,
  NetworkInput,
  INPUT_LIMIT_PER_SECOND,
} from "../server/rooms.mjs";
import { WEAPONS, RECOIL_PATTERNS, recoilScale } from "../src/weapons.js";
import { createMultiplayerServer } from "../server/index.mjs";
import {
  HitRewind,
  HIT_HISTORY_LIMIT,
  MAX_HIT_REWIND_MS,
  recordSentSnapshot,
  SENT_SNAPSHOT_LIMIT,
} from "../server/hit-rewind.mjs";
import {
  MovementPrediction,
  PREDICTION_STEP,
} from "../src/network-prediction.js";
function setup(mode = "tdm") {
  let now = 0;
  const service = new RoomService({ now: () => now });
  const host = service.join({ name: "Host", team: 0, mode }, true);
  const friend = service.join({
    name: "Friend",
    team: 1,
    code: host.room.code,
    classId: "recon",
  });
  host.stream = friend.stream = { end() {} };
  service.start(host);
  host.room.game.bots.update = () => {};
  return {
    service,
    host,
    friend,
    advance: (n) => {
      for (let i = 0; i < n; i++) {
        now += 1000 / 60;
        service.tick(1 / 60);
      }
    },
    clock: (n) => (now = n),
  };
}

test("interest hides distant occluded enemies, retains roster, and caches bounded rays", () => {
  const { service, host, friend, advance } = setup();
  const game = host.room.game;
  Object.assign(host.actor, { x: 0, y: 0, z: 0 });
  Object.assign(friend.actor, { x: 120, y: 0, z: 0 });
  Object.assign(game.actors[1], { x: 120, y: 0, z: 0 });
  // A tall wall spans every head/body silhouette sample.
  game.arena.solids = [{ x: 60, y: 3, z: 0, w: 2, h: 6, d: 20 }];
  let rays = 0;
  const ray = game.arena.ray.bind(game.arena);
  game.arena.ray = (...args) => {
    rays++;
    return ray(...args);
  };
  const snapshot = service.snapshot(host);
  const hidden = snapshot.actors[friend.actor.id];
  assert.deepEqual(
    Object.keys(hidden).sort(),
    [
      "id",
      "name",
      "team",
      "classId",
      "kills",
      "deaths",
      "alive",
      "hidden",
    ].sort(),
  );
  assert.equal(hidden.hidden, true);
  assert.equal(snapshot.actors.length, game.actors.length);
  assert.ok(
    snapshot.actors
      .filter((a) => a.team === host.actor.team)
      .every((a) => !a.hidden),
  );
  assert.ok(rays <= 5 * 6);
  const firstRays = rays;
  service.snapshot(host);
  assert.equal(rays, firstRays, "same-tick snapshots reuse rays");
  // A shot away from the client must not leak the hidden shooter's muzzle.
  friend.actor.cooldown = 0;
  assert.equal(game.weapons.fire(friend.actor, Math.PI / 2, 0), true);
  const shot = game.effects.next;
  assert.equal(
    service.snapshot(host).effects.some((e) => e.seq === shot),
    false,
  );
  Object.assign(friend.actor, { x: 80 });
  advance(1);
  assert.equal(
    service.snapshot(host).actors[friend.actor.id].x,
    friend.actor.x,
    "occluded enemy inside hearing range is included",
  );
  assert.equal(
    service.snapshot(host).effects.some((e) => e.seq === shot),
    true,
  );
  Object.assign(friend.actor, { x: 120 });
  game.arena.solids = [];
  advance(1);
  assert.equal(
    service.snapshot(host).actors[friend.actor.id].x,
    friend.actor.x,
    "distant visible enemy is included",
  );
});

test("recent damage and incoming fire reveal a distant hidden enemy temporarily", () => {
  const { service, host, friend, advance } = setup();
  const game = host.room.game;
  Object.assign(host.actor, { x: 0, y: 0, z: 0, shield: 0 });
  Object.assign(friend.actor, { x: 120, y: 0, z: 0, shield: 0, cooldown: 0 });
  game.arena.ray = () => 0;
  assert.equal(service.snapshot(host).actors[friend.actor.id].hidden, true);
  assert.equal(game.damage.apply(host.actor, 1, friend.actor), true);
  assert.equal(
    service.snapshot(host).actors[friend.actor.id].hidden,
    undefined,
  );
  advance(65);
  assert.equal(service.snapshot(host).actors[friend.actor.id].hidden, true);
  assert.equal(game.weapons.fire(friend.actor, -Math.PI / 2, 0), true);
  assert.equal(
    service.snapshot(host).actors[friend.actor.id].hidden,
    undefined,
  );
});

test("hidden actors lose stale client poses and reappear without interpolation streaks", async () => {
  const { NetworkClient } = await import("../src/network.js");
  const { OfflineSimulation } = await import("../src/game.js");
  const { FootstepTracker } = await import("../src/audio.js");
  const { service, host, friend } = setup();
  const input = { clear() {} };
  const local = new OfflineSimulation(input, { play() {} }, Math.random);
  const client = new NetworkClient(local, input, {
    onState() {},
    onDisconnect() {},
  });
  const footsteps = new FootstepTracker();
  const sounds = [];
  const track = () =>
    footsteps.update(local.renderActors, local.player.id, (...args) =>
      sounds.push(args),
    );
  // Walking beside the listener: within earshot, so the server sends it.
  Object.assign(friend.actor, {
    x: host.actor.x + 1,
    y: host.actor.y,
    z: host.actor.z,
    moving: true,
  });
  const packet = service.snapshot(host);
  const enemy = packet.actors[friend.actor.id];
  const me = packet.actors[host.actor.id];
  client.apply(packet);
  const hidden = {
    ...packet,
    time: packet.time + 0.05,
    actors: packet.actors.map((a) =>
      a.id === enemy.id
        ? {
            id: a.id,
            name: a.name,
            team: a.team,
            classId: a.classId,
            kills: 0,
            deaths: 0,
            alive: true,
            hidden: true,
          }
        : a,
    ),
  };
  client.apply(hidden);
  client.renderActors(performance.now());
  assert.equal(local.actors[enemy.id].alive, false);
  assert.equal("x" in local.actors[enemy.id], false);
  assert.equal(local.renderActors[enemy.id].alive, false);
  track();
  client.apply({
    ...packet,
    time: packet.time + 0.1,
    actors: packet.actors.map((a) =>
      a.id === enemy.id ? { ...a, x: me.x + 2 } : a,
    ),
  });
  client.renderActors(performance.now());
  assert.equal(local.renderActors[enemy.id].x, me.x + 2);
  assert.equal(local.renderActors[enemy.id].hidden, undefined);
  track();
  assert.equal(
    sounds.length,
    0,
    "reappearance must not emit phantom footsteps",
  );
  local.renderActors[enemy.id].moving = true;
  local.renderActors[enemy.id].x += 2.1;
  track();
  assert.equal(sounds.length, 1, "footsteps still work after reappearance");
});

function predictionFixture() {
  const room = setup();
  const actor = { ...room.host.actor };
  const prediction = new MovementPrediction();
  const input = {
    active: true,
    keys: new Set(["KeyW"]),
    actions: new Set(),
    moveX: 0,
    moveY: 0,
  };
  const view = { yaw: actor.yaw, pitch: actor.pitch, spawnId: actor.spawnId };
  const arena = room.host.room.game.arena;
  // Keep the deterministic replay test independent of moving bodies and bot decisions.
  arena.bodies = [];
  return { ...room, actor, prediction, input, view, arena };
}

test("jitter validates options and preserves snapshot and input order", async () => {
  for (const jitterMs of [-1, NaN, Infinity, 10001])
    assert.throws(() => createMultiplayerServer({ jitterMs }), /jitterMs/);
  const app = createMultiplayerServer({ lagMs: 40, jitterMs: 40 });
  await new Promise((resolve) => app.server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const controller = new AbortController();
  try {
    const client = app.service.join({}, true);
    app.service.start(client);
    const headers = {
      Authorization: `Bearer ${client.token}`,
      "Content-Type": "application/json",
    };
    const response = await fetch(base + "/api/events", {
      headers,
      signal: controller.signal,
    });
    const reader = response.body.getReader();
    const times = [];
    const decoder = new TextDecoder();
    let buffer = "";
    app.stallSnapshots(client, 100);
    while (times.length < 6) {
      const result = await reader.read();
      assert.equal(result.done, false);
      buffer += decoder.decode(result.value, { stream: true });
      let newline;
      while ((newline = buffer.indexOf("\n")) >= 0) {
        times.push(JSON.parse(buffer.slice(0, newline)).time);
        buffer = buffer.slice(newline + 1);
      }
    }
    assert.deepEqual(
      times,
      [...times].sort((a, b) => a - b),
    );
    // Separate requests are issued in arrival order, while their simulated delays overlap.
    const applied = [];
    const input = app.service.input.bind(app.service);
    app.service.input = (c, data) => {
      applied.push(data.seq);
      return input(c, data);
    };
    const requests = [];
    for (let seq = 0; seq < 6; seq++) {
      requests.push(
        fetch(base + "/api/input", {
          method: "POST",
          headers,
          body: JSON.stringify({ seq }),
        }),
      );
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    for (const response of await Promise.all(requests))
      assert.equal(response.status, 200);
    assert.deepEqual(applied, [0, 1, 2, 3, 4, 5]);
  } finally {
    controller.abort();
    app.close();
  }
});

function rewindFixture() {
  const fixture = setup();
  const { host, friend } = fixture;
  const game = host.room.game;
  for (const actor of game.actors) {
    actor.alive = actor === host.actor || actor === friend.actor;
    actor.respawn = 999;
  }
  Object.assign(host.actor, {
    x: 0,
    y: 0,
    z: 0,
    yaw: Math.PI / 2,
    pitch: 0,
    eye: 1.58,
    shield: 0,
    cooldown: 0,
  });
  Object.assign(friend.actor, {
    x: 8,
    y: 0,
    z: 0,
    shield: 0,
    crouched: false,
  });
  game.random = () => 0;
  game.arena.ray = () => 100;
  host.room.hitRewind.history.clear();
  // Target crosses the ray at 100 ms and 500 ms in the past, but not at the 350 ms clamp.
  for (let tick = 0; tick <= 60; tick++) {
    game.time = tick / 60;
    friend.actor.z = tick <= 54 ? (54 - tick) / 10 : (tick - 54) / 10;
    if (tick === 30) friend.actor.z = 0;
    host.room.hitRewind.record(game);
    if (tick % 3 === 0) recordSentSnapshot(host, game.time);
  }
  return { ...fixture, game };
}

test("a numbered shot hits the target viewed 100 ms ago and preserves current poses", () => {
  const { service, host, friend, advance, game } = rewindFixture();
  const before = { x: friend.actor.x, y: friend.actor.y, z: friend.actor.z };
  service.input(host, {
    seq: 0,
    frames: [
      {
        seq: 0,
        fire: true,
        shotTime: game.time - 0.1 + PREDICTION_STEP,
        view: { yaw: host.actor.yaw, pitch: 0, spawnId: host.actor.spawnId },
      },
    ],
  });
  advance(1);
  assert.ok(friend.actor.hp < 100);
  for (const key of ["x", "y", "z"])
    assert.equal(friend.actor[key], before[key]);
  assert.equal(service.snapshot(host).inputAck, 0);
});

test("shot claims outside the client's sent snapshot window use current collision", () => {
  for (const numbered of [false, true]) {
    for (const times of [[0.95], [0.8, 0.85]]) {
      const { service, host, friend, advance, game } = rewindFixture();
      // At .9 the target crosses our ray, but this client either joined after
      // that snapshot or has only been sent snapshots earlier than the claim.
      const claim = 0.9;
      assert.ok(
        host.room.hitRewind.pose(game, friend.actor, host.actor, claim).z <
          1e-9,
      );
      host.sentSnapshotTimes.length = 0;
      for (const time of times) recordSentSnapshot(host, time);
      // Snapshot inspection does not count as sending a snapshot.
      service.snapshot(host);
      const frame = {
        seq: 0,
        fire: true,
        shotTime: claim,
        view: { yaw: host.actor.yaw, pitch: 0, spawnId: host.actor.spawnId },
      };
      service.input(host, numbered ? { seq: 0, frames: [frame] } : frame);
      const accepted = numbered ? host.input.frames[0] : host.input;
      assert.equal(accepted.shotTime, undefined);
      advance(1);
      assert.equal(friend.actor.hp, 100);
    }
  }
});

test("claims a round trip plus interpolation old are trusted; the stream's first time stays the floor", () => {
  const { service, host } = rewindFixture();
  // Latest sent is 1.0; at ~150 ms RTT a real client claims about .75.
  service.input(host, { seq: 0, shotTime: 0.75 });
  assert.equal(host.input.shotTime, 0.75);
  // Only 12 times are kept, but the first sent (0) still bounds the claim from below.
  assert.equal(host.sentSnapshotTimes[0], 0);
  service.input(host, { seq: 1, shotTime: -0.01 });
  assert.equal(host.input.shotTime, undefined);
});

test("sent snapshot history is bounded, per-client, and cleared at match restart", () => {
  const { service, host, friend } = setup();
  for (let i = 0; i < 100; i++) recordSentSnapshot(host, i / 20);
  assert.equal(host.sentSnapshotTimes.length, SENT_SNAPSHOT_LIMIT);
  assert.deepEqual(friend.sentSnapshotTimes, []);
  service.input(friend, { seq: 0, shotTime: 4.9 });
  assert.equal(friend.input.shotTime, undefined);
  host.room.game.match.state = "ended";
  service.start(host);
  assert.deepEqual(host.sentSnapshotTimes, []);
});

test("a 500 ms claim clamps to 350 ms and misses the old target position", () => {
  const { host, friend, game } = rewindFixture();
  assert.equal(MAX_HIT_REWIND_MS, 350);
  const clamped = host.room.hitRewind.pose(
    game,
    friend.actor,
    host.actor,
    game.time - 0.5,
  );
  // 350 ms before t=1 is tick 39, where the target is 1.5 m off the ray.
  assert.ok(Math.abs(clamped.z - 1.5) < 1e-9);
  game.weapons.fire(host.actor, host.actor.yaw, 0, 1, game.time - 0.5);
  assert.equal(friend.actor.hp, 100);
});

test("current walls still stop a rewound shot", () => {
  const { host, friend, game } = rewindFixture();
  game.arena.ray = () => 4;
  game.weapons.fire(host.actor, host.actor.yaw, 0, 1, game.time - 0.1);
  assert.equal(friend.actor.hp, 100);
});

test("dead and respawned targets cannot be hit at a previous life's position", () => {
  for (const respawn of [false, true]) {
    const { host, friend, game } = rewindFixture();
    if (respawn) friend.actor.spawnId++;
    else friend.actor.alive = false;
    game.weapons.fire(host.actor, host.actor.yaw, 0, 1, game.time - 0.1);
    assert.equal(friend.actor.hp, 100);
  }
});

test("missing, non-finite and future shot times match current collision", () => {
  for (const time of [undefined, null, NaN, Infinity, -Infinity, 2]) {
    for (const z of [0, 2]) {
      const { host, friend, game } = rewindFixture();
      friend.actor.z = z;
      game.weapons.fire(host.actor, host.actor.yaw, 0, 1, time);
      assert.equal(friend.actor.hp < 100, z === 0);
    }
  }
});

test("history interpolates collision positions, tracks stance and life, and stays bounded", () => {
  const rewind = new HitRewind();
  const shooter = { id: 0 };
  const target = {
    id: 1,
    x: 0,
    y: 0,
    z: 0,
    crouched: false,
    alive: false,
    spawnId: 1,
  };
  const game = {
    time: 0,
    actors: [target],
    humanControllers: new Map([[0, {}]]),
  };
  rewind.record(game);
  game.time = 0.1;
  target.alive = true;
  rewind.record(game);
  game.time = 0.2;
  Object.assign(target, { x: 2, y: 1, z: 4, crouched: true });
  rewind.record(game);
  game.time = 0.21;
  assert.equal(rewind.pose(game, target, shooter, 0.05), null);
  const pose = rewind.pose(game, target, shooter, 0.15);
  assert.ok(Math.abs(pose.x - 1) < 1e-9);
  assert.ok(Math.abs(pose.y - 0.5) < 1e-9);
  assert.ok(Math.abs(pose.z - 2) < 1e-9);
  assert.equal(pose.crouched, false);
  assert.equal(rewind.pose(game, target, shooter, 0.2).crouched, true);
  assert.equal(rewind.pose(game, shooter, shooter, 0.15), shooter);
  assert.equal(rewind.pose(game, target, { id: 2 }, 0.15), target);
  for (let i = 0; i < 100; i++) {
    game.time += PREDICTION_STEP;
    rewind.record(game);
  }
  assert.equal(rewind.history.get(target.id).length, HIT_HISTORY_LIMIT);
});

test("movement replay after a snapshot converges with server simulation and discards acknowledged inputs", () => {
  const { service, host, advance, actor, prediction, input, view, arena } =
    predictionFixture();
  for (let n = 0; n < 12; n++) {
    if (n === 2) input.actions.add("Space");
    prediction.update(actor, input, view, arena, PREDICTION_STEP);
  }
  const expected = { ...actor };
  service.input(host, { seq: 0, frames: prediction.unsent.splice(0) });
  assert.equal(
    service.snapshot(host).inputAck,
    -1,
    "receipt is not processing",
  );
  advance(5);
  const snapshot = service.snapshot(host);
  assert.equal(snapshot.inputAck, 4);
  Object.assign(actor, snapshot.actors[host.actor.id]);
  // An intentionally incorrect prediction is replaced by authority plus replay.
  prediction.reconcile(
    actor,
    { ...expected, x: expected.x + 0.2 },
    snapshot.inputAck,
    arena,
  );
  assert.deepEqual(
    prediction.pending.map((command) => command.seq),
    [5, 6, 7, 8, 9, 10, 11],
  );
  for (const key of ["x", "y", "z", "vy", "slideTime"])
    assert.ok(Math.abs(actor[key] - expected[key]) < 1e-9, key);
  assert.ok(Math.abs(prediction.pose(actor).x - expected.x - 0.2) < 1e-9);
  advance(7);
  for (const key of ["x", "y", "z", "vy"])
    assert.ok(Math.abs(actor[key] - host.actor[key]) < 1e-9, key);
  const previous = { ...actor };
  Object.assign(actor, service.snapshot(host).actors[host.actor.id]);
  prediction.reconcile(actor, previous, 11, arena);
  assert.equal(prediction.pending.length, 0);
});

test("large movement corrections snap and new lives or death discard prediction", () => {
  for (const change of [{ x: 100 }, { spawnId: 999 }, { alive: false }]) {
    const { actor, prediction, input, view, arena } = predictionFixture();
    prediction.update(actor, input, view, arena, PREDICTION_STEP);
    const previous = { ...actor };
    Object.assign(actor, change);
    const authority = { ...actor };
    prediction.reconcile(actor, previous, -1, arena);
    assert.equal(prediction.pending.length, 0);
    assert.equal(prediction.unsent.length, 0);
    assert.deepEqual(prediction.pose(actor), authority);
  }
});

test("sequenced movement remains validated and cannot run faster than server ticks", () => {
  const { service, host, advance, actor, prediction, input, view, arena } =
    predictionFixture();
  prediction.update(actor, input, view, arena, PREDICTION_STEP * 4);
  const frames = prediction.unsent.map((frame) => ({
    ...frame,
    dt: 100,
    moveX: Infinity,
    keys: ["KeyW", "hack"],
  }));
  service.input(host, { seq: 0, frames });
  assert.deepEqual([...host.input.frames[0].keys], ["KeyW"]);
  assert.equal(host.input.frames[0].moveX, 0);
  advance(1);
  assert.equal(service.snapshot(host).inputAck, 0);
  assert.equal(host.input.frames.length, 3);
  assert.equal(host.input.frames[0].dt, undefined);
  advance(3);
  Object.assign(host.actor, { y: 10, vy: 0 });
  advance(1);
  assert.ok(
    host.actor.y < 10,
    "missing commands cannot suspend server gravity",
  );
  assert.equal(service.snapshot(host).inputAck, 3);
});

test("overlapping requests retain reordered movement commands without replaying duplicates", () => {
  const { service, host, advance, actor, prediction, input, view, arena } =
    predictionFixture();
  prediction.update(actor, input, view, arena, PREDICTION_STEP * 4);
  const frames = prediction.unsent;
  service.input(host, { seq: 1, frames: frames.slice(2) });
  service.input(host, { seq: 0, frames: frames.slice(0, 2) });
  service.input(host, { seq: 1, frames });
  assert.deepEqual(
    host.input.frames.map((frame) => frame.seq),
    [0, 1, 2, 3],
  );
  advance(4);
  assert.equal(service.snapshot(host).inputAck, 3);
  for (const key of ["x", "y", "z"])
    assert.ok(Math.abs(actor[key] - host.actor[key]) < 1e-9, key);
});

test("pending HTTP input requests do not block local movement or subsequent sends", async () => {
  const { NetworkClient } = await import("../src/network.js");
  const { service, host } = setup();
  const { OfflineSimulation } = await import("../src/game.js");
  const input = new NetworkInput();
  input.active = true;
  const game = new OfflineSimulation(input, { play() {} });
  const client = new NetworkClient(game, input, {
    onState() {},
    onDisconnect() {},
  });
  client.token = "test";
  client.apply(service.snapshot(host));
  client.renderActors(performance.now());
  const viewedTime = client.interpolation.renderTime;
  game.arena.bodies = [];
  input.keys.add("KeyW");
  const initial = { x: game.player.x, z: game.player.z };
  const requests = [];
  const finish = [];
  client.request = (path, data) => {
    requests.push(data);
    return new Promise((resolve) => finish.push(resolve));
  };
  client.updateView(PREDICTION_STEP);
  const first = client.send();
  client.updateView(PREDICTION_STEP);
  const second = client.send();
  assert.ok(
    Math.hypot(game.player.x - initial.x, game.player.z - initial.z) > 0,
  );
  assert.equal(requests.length, 2);
  assert.equal(requests[0].frames[0].seq, 0);
  assert.equal(requests[0].frames[0].shotTime, viewedTime);
  assert.equal(requests[1].frames[0].seq, 1);
  finish.forEach((resolve) => resolve({ ok: true }));
  await Promise.all([first, second]);
});
test("rooms assign independent humans, preserve loadouts and fill remaining slots with bots", () => {
  const { host, friend, service } = setup();
  assert.equal(service.snapshot(host).playerId, 0);
  assert.equal(service.snapshot(friend).playerId, 5);
  assert.equal(friend.actor.weapon, 3);
  assert.equal(host.room.controllers.size, 2);
  assert.equal(host.room.game.actors.length, 10);
  assert.throws(() => service.start(friend), /Only the room host/);
  assert.throws(() => service.start(host), /already playing/);
  const second = service.join({ mode: "conquest" }, true);
  assert.notEqual(second.room, host.room);
  assert.equal(second.room.game.mode, "conquest");
  assert.equal(second.room.game.match.state, "menu");
});
test("rooms keep the host's TDM map and joiners learn it; unknown maps fall back", () => {
  const service = new RoomService({ now: () => 0 });
  const host = service.join({ mode: "tdm", map: "sadarghat" }, true);
  assert.equal(host.room.game.arena.name, "Sadarghat");
  // A joiner on a different map is told the room's map in the snapshot.
  const friend = service.join({ code: host.room.code, team: 1, map: "lalbagh" });
  assert.equal(friend.room, host.room);
  assert.equal(service.snapshot(friend).map, "sadarghat");
  const odd = service.join({ mode: "tdm", map: "../../etc" }, true);
  assert.equal(odd.room.game.mapId, "dhaka");
});
test("team capacity, host transfer, disconnect bot replacement and empty cleanup", () => {
  const { service, host, friend } = setup();
  for (let i = 0; i < 4; i++) service.join({ code: host.room.code, team: 0 });
  assert.throws(
    () => service.join({ code: host.room.code, team: 0 }),
    /team is full/,
  );
  service.leave(host);
  assert.equal(friend.room.host, friend.token);
  assert.equal(friend.room.controllers.has(0), false);
  for (const client of [...service.sessions.values()]) service.leave(client);
  assert.equal(service.rooms.size, 0);
  assert.equal(service.sessions.size, 0);
});
test("network controls reject malformed values, duplicate edges and client combat authority", () => {
  const input = new NetworkInput();
  input.accept({
    seq: 1,
    dx: Infinity,
    dy: NaN,
    moveX: 100,
    keys: ["KeyW", "hack"],
    actions: ["Space", "hack"],
    fire: "true",
  });
  assert.equal(input.dx, 0);
  assert.equal(input.dy, 0);
  assert.equal(input.moveX, 1);
  assert.equal(input.fire, false);
  assert.deepEqual([...input.keys], ["KeyW"]);
  assert.equal(input.consume("Space"), true);
  assert.equal(input.accept({ seq: 1, actions: ["Space"] }), false);
  assert.equal(input.consume("Space"), false);
  const { service, host, friend } = setup();
  const before = {
    x: host.actor.x,
    hp: friend.actor.hp,
    score: [...host.room.game.match.scores],
  };
  service.input(host, {
    seq: 1,
    x: 9999,
    hp: 0,
    scores: [30, 0],
    target: friend.actor.id,
  });
  assert.equal(host.actor.x, before.x);
  assert.equal(friend.actor.hp, before.hp);
  assert.deepEqual(host.room.game.match.scores, before.score);
  for (let i = 0; i < INPUT_LIMIT_PER_SECOND - 1; i++)
    service.input(host, { seq: 2 + i });
  assert.throws(() => service.input(host, { seq: 999 }), /Too many/);
});
test("both clients receive server movement, stale controls stop and classes cannot equip forbidden guns", () => {
  const { service, host, friend, advance } = setup();
  // Within earshot of the walking host, so the friend's snapshots carry its position.
  Object.assign(friend.actor, { x: host.actor.x + 3, z: host.actor.z });
  const before = host.actor.x;
  service.input(host, { seq: 1, keys: ["KeyW"], actions: ["Digit5"] });
  advance(12);
  assert.notEqual(host.actor.x, before);
  assert.equal(host.actor.weapon, 0);
  assert.equal(
    service.snapshot(friend).actors[0].x,
    service.snapshot(host).actors[0].x,
  );
  advance(15);
  const stopped = host.actor.x;
  advance(12);
  assert.equal(host.actor.x, stopped);
});
test("shared TDM shot, ammo, deaths, score and respawn are authoritative for either team", () => {
  const { service, host, friend, advance } = setup();
  const g = host.room.game;
  for (const a of g.actors)
    if (a !== host.actor && a !== friend.actor) {
      a.alive = false;
      a.respawn = 999;
    }
  Object.assign(host.actor, {
    x: -4,
    z: 0,
    y: 0,
    yaw: Math.PI / 2,
    pitch: 0,
    shield: 0,
    cooldown: 0,
    hp: 1,
  });
  Object.assign(friend.actor, {
    x: 4,
    z: 0,
    y: 0,
    yaw: -Math.PI / 2,
    pitch: 0,
    shield: 0,
    cooldown: 0,
    weapon: 3,
  });
  g.random = () => 0;
  g.arena.ray = () => 100;
  service.input(friend, { seq: 1, actions: ["fire"], fire: true });
  advance(1);
  assert.equal(host.actor.alive, false);
  assert.equal(friend.actor.ammo[3].mag, WEAPONS[3].magazine - 1);
  assert.deepEqual(service.snapshot(host).match.scores, [0, 1]);
  assert.equal(service.snapshot(host).actors[5].kills, 1);
  advance(181);
  assert.equal(host.actor.alive, true);
  assert.equal(host.actor.hp, 100);
});
test("shared conquest capture, contested sectors, tickets and victory replicate identically", () => {
  const { service, host, friend, advance } = setup("conquest");
  const g = host.room.game,
    s = g.match.sectors[0];
  for (const a of g.actors)
    if (a !== host.actor && a !== friend.actor) {
      a.alive = false;
      a.respawn = 999;
    }
  Object.assign(host.actor, { x: s.x, z: s.z, y: 0 });
  Object.assign(friend.actor, { x: s.x, z: s.z, y: 0 });
  advance(60);
  assert.equal(service.snapshot(host).match.sectors[0].contested, true);
  Object.assign(friend.actor, {
    x: g.arena.spawns[1][0].x,
    z: g.arena.spawns[1][0].z,
  });
  advance(500);
  assert.equal(s.owner, 0);
  advance(120);
  assert.ok(g.match.scores[1] < 150);
  assert.deepEqual(
    service.snapshot(host).match,
    service.snapshot(friend).match,
  );
  g.match.scores[1] = 1;
  advance(120);
  assert.equal(g.match.state, "ended");
  assert.equal(g.match.winner, 0);
  service.start(host);
  assert.deepEqual(g.match.scores, [150, 150]);
  assert.equal(s.owner, null);
  assert.equal(friend.actor.classId, "recon");
});
test("HTTP create/join, authenticated streaming, start permissions and static files work together", async () => {
  const app = createMultiplayerServer({ realtime: false });
  await new Promise((resolve) => app.server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const post = async (path, data = {}, token) => {
    const res = await fetch(base + "/api/" + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(data),
    });
    return { status: res.status, data: await res.json() };
  };
  let abort;
  try {
    const host = await post("create", { mode: "conquest", name: "Host" });
    assert.equal(host.status, 200);
    const friend = await post("join", { code: host.data.code, team: 1 });
    assert.equal(friend.status, 200);
    assert.equal((await post("start", {}, friend.data.token)).status, 400);
    assert.equal((await post("start", {}, host.data.token)).status, 200);
    assert.equal((await post("input", { seq: 1 }, "invalid")).status, 401);
    const bad = await fetch(base + "/api/create", {
      method: "POST",
      headers: {
        Origin: "https://evil.example",
        "Content-Type": "application/json",
      },
      body: "{}",
    });
    assert.equal(bad.status, 403);
    abort = new AbortController();
    const stream = await fetch(base + "/api/events", {
      headers: { Authorization: "Bearer " + friend.data.token },
      signal: abort.signal,
    });
    const reader = stream.body.getReader();
    const { value } = await reader.read();
    const state = JSON.parse(new TextDecoder().decode(value).trim());
    assert.equal(state.playerId, 5);
    assert.equal(state.match.state, "playing");
    assert.equal(state.players.length, 2);
    assert.equal((await fetch(base + "/arena.html")).status, 200);
    assert.equal((await post("leave", {}, host.data.token)).status, 200);
    assert.equal(
      app.service.sessions.get(friend.data.token).room.host,
      friend.data.token,
    );
  } finally {
    abort?.abort();
    app.close();
  }
});

test("simulated lag delays input handling and actual snapshot writes by half the RTT", async () => {
  const app = createMultiplayerServer({ lagMs: 150, realtime: false });
  await new Promise((resolve) => app.server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const client = app.service.join({}, true);
  const arrivals = new Map();
  app.server.on("request", (req) => arrivals.set(req.url, performance.now()));
  const input = app.service.input.bind(app.service);
  let handledAfter;
  app.service.input = (...args) => {
    handledAfter = performance.now() - arrivals.get("/api/input");
    return input(...args);
  };
  const abort = new AbortController();
  try {
    const response = await fetch(base + "/api/events", {
      headers: { Authorization: "Bearer " + client.token },
      signal: abort.signal,
    });
    const { value } = await response.body.getReader().read();
    assert.ok(performance.now() - arrivals.get("/api/events") >= 60);
    const snapshot = JSON.parse(new TextDecoder().decode(value).trim());
    assert.deepEqual(client.sentSnapshotTimes, [snapshot.time]);
    const result = await fetch(base + "/api/input", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + client.token,
      },
      body: JSON.stringify({ seq: 0, shotTime: snapshot.time }),
    });
    assert.equal(result.status, 200);
    assert.ok(
      handledAfter >= 60,
      `input handled after only ${handledAfter} ms`,
    );
    assert.equal(client.input.shotTime, snapshot.time);
  } finally {
    abort.abort();
    app.close();
  }
});

test("two real network clients stream the same match and pausing sends neutral input without pausing the server", async () => {
  const { NetworkClient } = await import("../src/network.js");
  const { OfflineSimulation } = await import("../src/game.js");
  const app = createMultiplayerServer();
  await new Promise((resolve) => app.server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (check) => {
    for (let i = 0; i < 120; i++) {
      if (check()) return;
      await sleep(25);
    }
    assert.ok(check(), "stream did not deliver expected state");
  };
  function client() {
    const input = new NetworkInput();
    input.active = true;
    const game = new OfflineSimulation(input, { play() {} }, Math.random, {
      mode: "conquest",
    });
    const client = new NetworkClient(game, input, {
      base,
      onState() {},
      onDisconnect() {},
    });
    return { input, game, client };
  }
  const a = client(),
    b = client();
  let timer;
  try {
    await a.client.join({ mode: "conquest", team: 0, name: "Cyan" }, true);
    await until(() => a.client.ready);
    await b.client.join(
      { code: a.client.code, team: 0, name: "Ember", classId: "recon" },
      false,
    );
    await until(() => b.client.ready);
    await a.client.request("start");
    await until(() => b.game.match.state === "playing");
    const room = app.service.rooms.get(a.client.code);
    room.game.bots.update = () => {};
    timer = setInterval(() => {
      a.client.updateView(1 / 30);
      b.client.updateView(1 / 30);
      a.client.send();
      b.client.send();
    }, 1000 / 30);
    // Teammates are always in snapshots; an enemy across the map would be hidden from a.
    const id = b.game.player.id;
    assert.notEqual(id, a.game.player.id);
    assert.equal(b.game.player.weapon, 3);
    const before = b.game.player.x;
    b.input.keys.add("KeyW");
    await until(() => Math.abs(b.game.player.x - before) > 0.3);
    b.input.keys.clear();
    await until(() => Math.abs(a.game.actors[id].x - b.game.player.x) < 0.1);
    await until(() => room.game.actors[id].cooldown === 0);
    b.input.actions.add("fire");
    b.input.fire = true;
    await until(() => b.game.player.ammo[3].mag === WEAPONS[3].magazine - 1);
    b.input.fire = false;
    assert.equal(a.game.match.scores[0], b.game.match.scores[0]);
    b.input.active = false;
    b.input.keys.add("KeyW");
    const remaining = b.game.match.remaining;
    await sleep(150);
    const stopped = room.game.actors[id].x;
    await sleep(150);
    assert.equal(room.game.actors[id].x, stopped);
    assert.ok(b.game.match.remaining < remaining - 0.1);
    assert.equal(room.game.match.state, "playing");
    room.game.match.scores = [5, 0];
    room.game.match.finish();
    await until(
      () => a.game.match.state === "ended" && b.game.match.state === "ended",
    );
    assert.deepEqual(a.game.match.scores, b.game.match.scores);
    assert.equal(b.game.match.winner, 0);
    await a.client.request("start");
    await until(() => b.game.match.state === "playing");
    assert.deepEqual(b.game.match.scores, [150, 150]);
    await a.client.leave();
    await until(() => b.client.host);
    assert.equal(room.controllers.has(0), false);
    await b.client.leave();
    assert.equal(app.service.rooms.size, 0);
  } finally {
    clearInterval(timer);
    a.client.disconnect();
    b.client.disconnect();
    app.close();
  }
});

test("abandoned reservations expire and API snapshot streams bypass the offline worker", async () => {
  let now = 0;
  const service = new RoomService({ now: () => now });
  service.join({}, true);
  now = 10001;
  service.tick(1 / 60);
  assert.equal(service.rooms.size, 0);
  const { readFile } = await import("node:fs/promises");
  const { default: vm } = await import("node:vm");
  const source = await readFile("sw.js", "utf8");
  const handlers = {};
  vm.runInNewContext(source, {
    URL,
    location: { origin: "https://game.test" },
    self: {
      registration: { scope: "https://game.test/" },
      addEventListener: (name, cb) => (handlers[name] = cb),
    },
  });
  handlers.fetch({
    request: { method: "GET", url: "https://game.test/api/events" },
    respondWith() {
      assert.fail("stream should bypass cache");
    },
  });
});

test("idle clients expire despite neutral heartbeats, transfer hosting and release capacity", () => {
  let now = 0;
  const service = new RoomService({
    now: () => now,
    maxRooms: 1,
    idleTimeoutMs: 1000,
  });
  const host = service.join({}, true);
  const friend = service.join({ code: host.room.code, team: 1 });
  let closed = 0;
  host.stream = friend.stream = {
    end() {
      closed++;
    },
  };
  now = 900;
  service.input(host, { seq: 0, keys: [], actions: [], dx: 0, dy: 0 });
  service.input(friend, { seq: 0, keys: ["KeyW"] });
  now = 1000;
  service.tick(1 / 60);
  assert.equal(service.sessions.has(host.token), false);
  assert.equal(service.sessions.has(friend.token), true);
  assert.equal(friend.room.host, friend.token);
  assert.equal(friend.room.controllers.has(host.actor.id), false);
  assert.equal(closed, 1);
  now = 1900;
  service.tick(1 / 60);
  assert.equal(service.rooms.size, 0);
  assert.equal(service.sessions.size, 0);
  assert.equal(closed, 2);
  assert.ok(service.join({}, true));
});

test("idle timeout is renewed by valid activity and host start, not stale input", () => {
  let now = 0;
  const service = new RoomService({ now: () => now, idleTimeoutMs: 1000 });
  const host = service.join({}, true);
  host.stream = { end() {} };
  now = 500;
  service.start(host);
  now = 1400;
  service.tick(1 / 60);
  assert.equal(service.sessions.size, 1);
  service.input(host, {
    seq: 1,
    view: { yaw: 0.2, pitch: 0, spawnId: host.actor.spawnId },
  });
  now = 2200;
  service.input(host, { seq: 1, keys: ["KeyW"] });
  service.tick(1 / 60);
  assert.equal(service.sessions.size, 1);
  now = 2400;
  service.tick(1 / 60);
  assert.equal(service.sessions.size, 0);
});

test("remote presentation interpolates poses and wrapped angles without changing authority", async () => {
  const { SnapshotInterpolator } =
    await import("../src/network-interpolation.js");
  const buffer = new SnapshotInterpolator({ delayMs: 100 });
  const actor = {
    id: 1,
    x: 0,
    y: 0,
    z: 0,
    eye: 1.5,
    pitch: 0,
    yaw: Math.PI - 0.1,
    alive: true,
    shield: 0,
  };
  const packet = (a, time = 1, state = "playing") => ({
    code: "ROOM",
    playerId: 0,
    time,
    match: { state },
    actors: [{ ...a }],
  });
  buffer.push(packet(actor), 0);
  const latest = { ...actor, x: 1, yaw: -Math.PI + 0.1 };
  buffer.push(packet(latest, 1.05), 50);
  const local = { ...actor, id: 0, x: 8 };
  const poses = buffer.sample([local, latest], 0, 125);
  assert.equal(buffer.renderTime, 1.025);
  assert.equal(poses[0], local);
  assert.equal(poses[1].x, 0.5);
  assert.ok(Math.abs(poses[1].yaw - Math.PI) < 1e-9);
  assert.equal(latest.x, 1);
  assert.equal(buffer.sample([latest], 0, 1000)[0].x, 1);
  assert.equal(
    buffer.sample([{ ...latest, alive: false }], 0, 125)[0].alive,
    false,
  );
  assert.equal(buffer.sample([{ ...latest, x: 20 }], 0, 125)[0].x, 20);
  assert.equal(buffer.sample([{ ...latest, shield: 2 }], 0, 125)[0].x, 1);
  buffer.push(packet({ ...latest, x: 10 }, 0), 100);
  assert.equal(buffer.sample([{ ...latest, x: 10 }], 0, 150)[0].x, 10);
  buffer.push(packet({ ...latest, x: 12 }, 0, "menu"), 150);
  assert.equal(buffer.frames.length, 1);
  for (let i = 0; i < 50; i++)
    buffer.push(packet(latest, i, "menu"), 200 + i * 50);
  assert.ok(buffer.frames.length <= 12);
  buffer.clear();
  assert.equal(buffer.renderTime, undefined);
  assert.equal(buffer.sample([local], 0, 5000)[0], local);
});

// Clients own view angles for the current life only; stale lives and bad values are ignored.
test("absolute client view angles are validated and tied to the current life", () => {
  const { service, host, advance } = setup();
  const a = host.actor;
  service.input(host, {
    seq: 1,
    view: { yaw: 1.25, pitch: 9, spawnId: a.spawnId },
  });
  advance(1);
  assert.equal(a.yaw, 1.25);
  assert.equal(a.pitch, 1.45);
  const spawnYaw = (host.room.game.spawns.spawn(a), a.yaw);
  service.input(host, {
    seq: 2,
    view: { yaw: -2, pitch: 0, spawnId: a.spawnId - 1 },
  });
  advance(1);
  assert.equal(a.yaw, spawnYaw);
  service.input(host, { seq: 3, view: { yaw: NaN, pitch: 0, spawnId: 1 } });
  assert.equal(host.input.view, null);
});

// Other players' snapshots omit private ammo and internal movement state.
test("snapshots hide other players' private state", () => {
  const { service, host, friend } = setup();
  // A walking enemy within earshot is sent, minus private state.
  Object.assign(friend.actor, { x: host.actor.x + 2, z: host.actor.z, moving: true });
  const snap = service.snapshot(host);
  const self = snap.actors[host.actor.id],
    other = snap.actors[friend.actor.id];
  assert.ok(Array.isArray(self.ammo));
  assert.equal(other.ammo, undefined);
  assert.equal(other.slideCooldown, undefined);
  assert.equal(typeof other.x, "number");
  assert.ok(Array.isArray(host.actor.ammo));
});
test("enemies behind walls are sent only within earshot of their movement or gunfire", () => {
  const { service, host, friend } = setup();
  host.room.game.arena.ray = () => 0; // Every sight line is blocked.
  const sent = (state) => {
    Object.assign(friend.actor, {
      x: host.actor.x,
      y: host.actor.y,
      z: host.actor.z,
      moving: false,
      sprinting: false,
      crouched: false,
      aim: false,
      flash: 0,
      ...state,
    });
    friend.actor.z += state.distance;
    host.room.interest.clear();
    return !service.snapshot(host).actors[friend.actor.id].hidden;
  };
  assert.equal(sent({ distance: 5 }), false, "standing still is silent");
  assert.equal(sent({ distance: 15, moving: true }), true, "walking carries 20 m");
  assert.equal(sent({ distance: 25, moving: true }), false);
  assert.equal(sent({ distance: 25, moving: true, sprinting: true }), true);
  assert.equal(sent({ distance: 15, moving: true, crouched: true }), false);
  assert.equal(sent({ distance: 60, flash: 0.05 }), true, "gunfire carries");
});// Recoil applied by the server accumulates across ticks even though the client keeps sending
// the same raw view, and it resets with each new life.
test("server recoil accumulates on top of held client aim and resets on respawn", () => {
  const { service, host, advance } = setup();
  const g = host.room.game,
    a = host.actor;
  for (const b of g.actors)
    if (b !== a) Object.assign(b, { alive: false, respawn: 999 });
  Object.assign(a, { shield: 0, cooldown: 0 });
  service.input(host, {
    seq: 1,
    view: { yaw: 0.5, pitch: 0, spawnId: a.spawnId },
    fire: true,
  });
  advance(20);
  const fired = WEAPONS[a.weapon].magazine - a.ammo[a.weapon].mag;
  assert.ok(fired >= 2);
  // Each round follows the weapon's pattern (a harder first kick, then steady climb).
  let expected = 0;
  for (let shot = 0; shot < fired; shot++)
    expected +=
      WEAPONS[a.weapon].recoil * (Math.PI / 180) * recoilScale(a.weapon, shot);
  assert.ok(Math.abs(a.recoilPitch - expected) < 1e-9);
  assert.ok(Math.abs(a.pitch - expected) < 1e-9, "raw pitch 0 + server recoil");
  assert.ok(Math.abs(a.yaw - (0.5 + a.recoilYaw)) < 1e-9);
  // Once the trigger is released the server eases back the recoverable share of the climb.
  service.input(host, {
    seq: 2,
    view: { yaw: 0.5, pitch: 0, spawnId: a.spawnId },
  });
  advance(60);
  const kept = expected * (1 - RECOIL_PATTERNS[a.weapon].recover);
  assert.ok(Math.abs(a.recoilPitch - kept) < expected * 0.03);
  assert.ok(Math.abs(a.pitch - a.recoilPitch) < 1e-9);
  // Raw aim beyond the view limit is allowed, but the combined angle is clamped.
  service.input(host, {
    seq: 3,
    view: { yaw: 0.5, pitch: -5, spawnId: a.spawnId },
  });
  advance(1);
  assert.equal(a.pitch, -1.45);
  g.spawns.spawn(a);
  assert.equal(a.recoilPitch, 0);
  assert.equal(a.recoilYaw, 0);
});
// Another player's snapshot hides recoil, and sector spawn lists never leave the server.
test("snapshots omit others' recoil and static sector spawn points", () => {
  const { service, host, friend } = setup("conquest");
  const snap = service.snapshot(host);
  assert.equal("recoilPitch" in snap.actors[friend.actor.id], false);
  assert.equal("recoilPitch" in snap.actors[host.actor.id], true);
  assert.ok(snap.match.sectors.length > 0);
  for (const s of snap.match.sectors) {
    assert.equal("spawnPoints" in s, false);
    assert.ok(Number.isFinite(s.x) && Number.isFinite(s.radius));
  }
  assert.ok(host.room.game.match.sectors[0].spawnPoints.length > 0);
});
// Player-facing room errors keep their text; internal exceptions do not leak details.
test("HTTP errors keep room messages but hide internal exception text", async () => {
  const app = createMultiplayerServer({ realtime: false });
  await new Promise((resolve) => app.server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  try {
    const missing = await fetch(base + "/api/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: "NOPE" }),
    });
    assert.equal(missing.status, 400);
    assert.match((await missing.json()).error, /Room not found/);
    const malformed = await fetch(base + "/%E0%A4%A");
    assert.equal(malformed.status, 400);
    assert.equal((await malformed.json()).error, "Request failed.");
    // A file that does not exist is a 404, not a bad request.
    for (const path of ["/no-such-file.js", "/index.html/extra"])
      assert.equal((await fetch(base + path)).status, 404, path);
    // A sandboxed page sends the opaque origin "null"; it is refused like any other foreign origin.
    const opaque = await fetch(base + "/api/create", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "null" },
      body: "{}",
    });
    assert.equal(opaque.status, 403);
  } finally {
    app.close();
  }
});
// The client sends raw aim, shows predicted recoil on top, and settles on server recoil after a burst.
test("network client keeps raw aim separate from predicted and server recoil", async () => {
  const { NetworkClient } = await import("../src/network.js");
  const { OfflineSimulation } = await import("../src/game.js");
  const { service, host } = setup();
  const local = new OfflineSimulation(
    { clear() {} },
    { play() {} },
    Math.random,
  );
  const input = {
    active: true,
    dx: 0,
    dy: 0,
    fire: false,
    firePresses: 0,
    touch: false,
    clear() {},
  };
  const client = new NetworkClient(local, input, {
    onState() {},
    onDisconnect() {},
  });
  const a = host.actor;
  Object.assign(a, { shield: 0, cooldown: 0, pitch: 0.1, yaw: 0.3 });
  client.apply(service.snapshot(host));
  const me = local.player;
  assert.equal(client.view.pitch, 0.1);
  // A predicted semi-auto shot raises the displayed pitch but not the raw view sent upstream.
  me.weapon = 2;
  client.predicted.weapon = 2;
  client.predicted.mag = 5;
  input.firePresses++;
  client.updateView(1 / 60, 1);
  const kick = WEAPONS[2].recoil * (Math.PI / 180);
  assert.equal(client.view.pitch, 0.1);
  assert.ok(Math.abs(me.pitch - (0.1 + kick)) < 1e-9);
  // After the burst, the server's recoil total replaces the prediction.
  a.recoilPitch = 2 * kick;
  a.recoilYaw = 0.01;
  a.pitch = 0.1 + 2 * kick;
  client.predicted.lastShot = -Infinity;
  client.apply(service.snapshot(host));
  assert.equal(client.predicted.recoilPitch, 2 * kick);
  assert.ok(Math.abs(me.pitch - (0.1 + 2 * kick)) < 1e-9);
  assert.ok(Math.abs(me.yaw - (client.view.yaw + 0.01)) < 1e-9);
  // A new life adopts server angles with any recoil already stripped from the raw view.
  host.room.game.spawns.spawn(a);
  a.recoilPitch = kick;
  a.pitch += kick;
  client.apply(service.snapshot(host));
  assert.ok(Math.abs(client.view.pitch + kick - a.pitch) < 1e-9);
  assert.ok(Math.abs(me.pitch - a.pitch) < 1e-9);
});
