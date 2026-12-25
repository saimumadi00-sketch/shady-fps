import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { createMultiplayerServer } from "../server/index.mjs";
import { direction, rayBox } from "../src/math.js";
import { hitboxes } from "../src/weapons.js";

// Uses the existing dist/ client and the current server; never builds assets.
const failures = [];
for (const jitterMs of [0, 40]) {
  const app = createMultiplayerServer({ lagMs: 150, jitterMs });
  let browser;
  const errors = [];
  try {
    await new Promise((resolve) => app.server.listen(0, "127.0.0.1", resolve));
    const base = `http://127.0.0.1:${app.server.address().port}`;
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
      args: [
        "--disable-background-timer-throttling",
        "--disable-renderer-backgrounding",
      ],
    });
    const contexts = await Promise.all(
      [0, 1].map(() =>
        browser.newContext({
          viewport: { width: 640, height: 360 },
        }),
      ),
    );
    for (const context of contexts)
      await context.addInitScript(() => {
        localStorage.setItem(
          "crosscurrent-settings",
          JSON.stringify({
            quality: "low",
            autoQuality: false,
            sound: false,
          }),
        );
      });
    const [host, friend] = await Promise.all(contexts.map((c) => c.newPage()));
    for (const page of [host, friend])
      page.on("pageerror", (error) => errors.push(error.message));
    await host.goto(base + "/arena.html?online=1&mode=tdm&map=lalbagh&debug=1");
    await host.waitForFunction(() => !!window.__arena);
    await host.click("#createRoom");
    await host.waitForFunction(() => __arena.network?.ready);
    const code = await host.inputValue("#roomCode");
    await friend.goto(
      base + `/arena.html?online=1&mode=tdm&map=lalbagh&room=${code}&debug=1`,
    );
    await friend.waitForFunction(() => !!window.__arena);
    await friend.selectOption("#roomTeam", "1");
    await friend.click("#joinRoom");
    await friend.waitForFunction(() => __arena.network?.ready);
    await host.click("#startRoom");
    for (const page of [host, friend]) {
      await page.waitForFunction(
        () => !document.querySelector("#play").disabled,
      );
      await page.click("#play");
      await page.evaluate(() => {
        __arena.quality.scale = 0.25;
        // Skip the scenery: software drawing of a whole map delays inputs past the server's
        // 350 ms rewind limit, and this test is about the network.
        __arena.renderer.staticBatches = [];
      });
    }
    const room = app.service.rooms.get(code),
      game = room.game;
    game.bots.update = () => {};
    game.random = () => 0; // Eliminate spread; exercise the real collision and rewind paths.
    for (const actor of game.actors)
      if (!room.controllers.has(actor.id))
        Object.assign(actor, { alive: false, respawn: 9999 });
    const shooter = game.actors[0],
      target = game.actors[5];
    const position = (actor, z) =>
      Object.assign(actor, {
        x: -24,
        z,
        y: 0,
        yaw: 0,
        pitch: 0,
        shield: 0,
        alive: true,
        hp: 100,
        respawn: 0,
        cooldown: 0,
        vy: 0,
      });
    position(shooter, 0);
    position(target, 4);
    // New lives make the clients adopt the test facing and discard old prediction.
    shooter.spawnId++;
    target.spawnId++;
    for (const page of [host, friend]) {
      await page.waitForFunction(
        (z) => {
          const game = __arena.game;
          return (
            Math.abs(game.player.z - z) < 0.05 &&
            Math.abs((game.renderPlayer?.z ?? 0) - z) < 0.05 &&
            Math.abs((game.renderPlayer?.x ?? 0) - game.player.x) < 0.05
          );
        },
        page === host ? 0 : 4,
      );
      await page.evaluate(() => {
        __arena.input.active = true;
      });
    }
    // Let shader compilation and both clients' spawn reconciliation settle.
    await host.waitForTimeout(1500);
    // The same process drives the test server: initial shader/model compilation
    // can stall it past its catch-up cap. Discard setup's neutral commands before
    // measuring either action; movement and fire below use the normal queues.
    for (const client of room.clients.values()) client.input.frames.length = 0;
    for (const page of [host, friend])
      await page.waitForFunction(
        () => __arena.network.movement.pending.length < 20,
        null,
        { timeout: 5000 },
      );
    await host.bringToFront();
    await host.evaluate(() => {
      const movement = __arena.network.movement;
      window.predictionSnaps = 0;
      window.maxSnapshotGap = 0;
      let received = performance.now();
      const apply = __arena.network.apply.bind(__arena.network);
      __arena.network.apply = (packet) => {
        const now = performance.now();
        window.maxSnapshotGap = Math.max(window.maxSnapshotGap, now - received);
        received = now;
        return apply(packet);
      };
      const reconcile = movement.reconcile.bind(movement);
      const clear = movement.clear.bind(movement);
      let reconciliation;
      movement.reconcile = (actor, previous, ack, arena, reset) => {
        reconciliation =
          !reset && actor.alive && previous.spawnId === actor.spawnId
            ? { actor, previous }
            : null;
        try {
          return reconcile(actor, previous, ack, arena, reset);
        } finally {
          reconciliation = null;
        }
      };
      movement.clear = () => {
        if (reconciliation) {
          const { actor, previous } = reconciliation;
          if (
            Math.hypot(
              actor.x - previous.x,
              actor.y - previous.y,
              actor.z - previous.z,
            ) > 3
          )
            window.predictionSnaps++;
        }
        return clear();
      };
    });
    await host.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
    await host.evaluate(() => {
      window.lagMovement = new Promise((resolve) => {
        window.addEventListener(
          "keydown",
          () => {
            const before = {
              ...(__arena.game.renderPlayer || __arena.game.player),
            };
            const start = performance.now();
            let frames = 0;
            const sample = () => {
              frames++;
              const pose = __arena.game.renderPlayer || __arena.game.player;
              const distance = Math.hypot(pose.x - before.x, pose.z - before.z);
              if (distance > 0.001 || frames === 2)
                resolve({ frames, distance, ms: performance.now() - start });
              else requestAnimationFrame(sample);
            };
            requestAnimationFrame(sample);
          },
          { once: true },
        );
      });
    });
    await host.keyboard.down("w");
    const movement = await host.evaluate(() => window.lagMovement);
    // Keep walking in the clear lane across a single downstream stall and recovery.
    if (jitterMs)
      app.stallSnapshots(
        [...room.clients.values()].find((c) => c.actor === shooter),
        300,
      );
    await host.waitForTimeout(650);
    await host.keyboard.up("w");
    await host.waitForTimeout(600);
    assert.equal(
      await host.evaluate(() => window.predictionSnaps),
      0,
      "open-space walking must not take the >3 m prediction correction path",
    );
    if (jitterMs)
      assert.ok(
        await host.evaluate(() => window.maxSnapshotGap >= 280),
        "snapshot stall must create a roughly 300 ms delivery gap",
      );
    assert.ok(
      movement.distance > 0.001,
      `no rendered movement in two frames: ${JSON.stringify(movement)}`,
    );
    assert.ok(
      movement.ms < 150,
      `movement waited a round trip: ${JSON.stringify(movement)}`,
    );

    // Strafe across Lalbagh's open west lawn using the second player's input transport.
    await friend.evaluate(() => {
      __arena.input.active = true;
      __arena.input.aim = true;
      __arena.input.keys.add("KeyC");
      __arena.input.keys.add("KeyD");
    });
    // A slow software-drawn page can queue inputs past the server's 350 ms rewind limit, so
    // fire once the queue is back to what the simulated round trip accounts for.
    await host.waitForFunction(() => {
      const actor = __arena.game.renderActors?.find((a) => a.id === 5);
      return actor?.x > -23.2 && __arena.network.movement.pending.length < 18;
    });
    await host.bringToFront();
    const shots = [];
    const fire = game.weapons.fire.bind(game.weapons);
    game.weapons.fire = (actor, yaw, pitch, accuracy, shotTime) => {
      const hp = target.hp;
      const pose = room.hitRewind.pose(game, target, actor, shotTime);
      const liveHit = hitboxes(target).some((box) =>
        Number.isFinite(
          rayBox(
            [actor.x, actor.y + actor.eye, actor.z],
            direction(yaw, pitch),
            box,
          ),
        ),
      );
      const result = fire(actor, yaw, pitch, accuracy, shotTime);
      if (actor === shooter && result)
        shots.push({
          shotTime,
          damage: hp - target.hp,
          time: game.time,
          yaw,
          pitch,
          shooter: { x: actor.x, y: actor.y, z: actor.z, eye: actor.eye },
          targetX: target.x,
          rewindX: pose?.x,
          targetZ: target.z,
          rewindZ: pose?.z,
          liveHit,
        });
      return result;
    };
    const aim = await host.evaluate(() => {
      const { game, network, input } = __arena;
      const target = game.renderActors.find((a) => a.id === 5);
      const me = game.renderPlayer || game.player;
      const dx = target.x - me.x,
        dz = target.z - me.z;
      network.view.yaw = Math.atan2(dx, -dz);
      network.view.pitch = Math.atan2(
        target.y + (target.crouched ? 0.65 : 1.15) - (me.y + me.eye),
        Math.hypot(dx, dz),
      );
      input.active = true;
      input.actions.add("fire");
      input.firePresses++;
      input.fire = true;
      // A fast display may need two render frames to produce one fixed input tick.
      // Release as soon as that numbered command exists, so exactly one shot is sent.
      const release = () => {
        if (network.movement.pending.some((command) => command.fire))
          input.fire = false;
        else requestAnimationFrame(release);
      };
      requestAnimationFrame(release);
      return {
        renderTime: network.interpolation.renderTime,
        targetX: target.x,
        targetZ: target.z,
        time: game.time,
        fps: __arena.quality.fps,
        pending: network.movement.pending.length,
        unsent: network.movement.unsent.length,
        hidden: document.hidden,
      };
    });
    for (let i = 0; i < 80 && !shots.length; i++) await host.waitForTimeout(25);
    await friend.evaluate(() => __arena.input.keys.clear());
    assert.equal(
      shots.length,
      1,
      `expected one shot aimed at ${JSON.stringify(aim)}`,
    );
    assert.ok(
      Number.isFinite(shots[0].shotTime),
      `render-time claim rejected: ${JSON.stringify({ aim, shots })}`,
    );
    assert.ok(
      shots[0].damage > 0,
      `shot at rendered strafing target missed: ${JSON.stringify({ aim, shots })}`,
    );
    assert.equal(shots[0].liveHit, false, "fixture must miss without rewind");
    await host.waitForFunction(
      () => __arena.game.player.hitUntil > __arena.game.time,
    );
    assert.deepEqual(errors, []);
    console.log(
      `Lag browser: 150 ms RTT + ${jitterMs} ms jitter${jitterMs ? " + 300 ms snapshot stall" : ""}; rendered movement in ${movement.frames} frame(s), ${movement.ms.toFixed(1)} ms; no prediction snaps; rendered-target shot hit (${shots[0].damage} damage).`,
    );
  } catch (error) {
    console.error(
      `Lag pass (${jitterMs} ms jitter) failed; page errors: ${JSON.stringify(errors)}`,
    );
    failures.push(error);
  } finally {
    await browser?.close();
    app.close();
  }
}
if (failures.length)
  throw new AggregateError(failures, "Lag browser passes failed");
