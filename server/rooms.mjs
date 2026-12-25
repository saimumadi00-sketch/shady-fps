// Private rooms own the simulation. Clients can submit controls, never combat results.
import { randomBytes } from "node:crypto";
import { OfflineSimulation } from "../src/game.js";
import { PlayerController } from "../src/player.js";
import { HitRewind, trustedShotTime } from "./hit-rewind.mjs";
import { MAX_HEARING, stepRange } from "../src/audio.js";
import { direction } from "../src/math.js";
// Six rays per enemy at most (30 for the current five-enemy roster).
export const INTEREST_RAYS_PER_ENEMY = 6;
const RECENT_THREAT_SECONDS = 1;
function perceivable(arena, eye, target) {
  const dx = target.x - eye.x,
    dz = target.z - eye.z;
  const length = Math.hypot(dx, dz) || 1;
  const origin = [eye.x, eye.y + eye.eye, eye.z];
  // Widen the sampled silhouette slightly so a shoulder peeking a corner arrives early.
  for (const height of [target.eye, target.crouched ? 0.5 : 0.9])
    for (const side of [0, -0.4, 0.4]) {
      const v = [
        dx + (dz / length) * side,
        target.y + height - origin[1],
        dz - (dx / length) * side,
      ];
      const distance = Math.hypot(...v);
      if (
        !distance ||
        arena.ray(
          origin,
          v.map((n) => n / distance),
          distance,
        ) >=
          distance - 0.1
      )
        return true;
    }
  return false;
}
import {
  SIDEARM,
  CLASS_IDS,
  loadout,
  normalizeClass,
} from "../src/loadouts.js";
const KEYS = new Set([
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "ShiftLeft",
  "ShiftRight",
  "KeyC",
  "ControlLeft",
  "ControlRight",
]);
const ACTIONS = new Set([
  "Space",
  "KeyR",
  "fire",
  "switch",
  "Digit1",
  "Digit2",
]);
// The client sends input every 33 ms; allow bursts after stalls but reject floods.
export const INPUT_LIMIT_PER_SECOND = 60;
// Internal simulation fields that other players' clients never need.
const PRIVATE_FIELDS = [
  "ammo",
  "slideX",
  "slideZ",
  "slideTime",
  "slideCooldown",
  "crouchHeld",
  "ignoreCrouch",
  "lastDamage",
  "networkNotice",
  "noticeUntil",
  "hitUntil",
  "hitKind",
  "hurtUntil",
  "kick",
  "vy",
  "spawnSector",
  "recoilPitch",
  "recoilYaw",
  "recoilShot",
  "recoilRest",
  "recoverPitch",
  "recoverYaw",
  "viewPitch",
  "bloom",
  "bloomRest",
  "sprintOut",
  "wantsFire",
  "suppression",
  "hurtX",
  "hurtZ",
];
const finite = (v, limit) =>
  typeof v === "number" && Number.isFinite(v)
    ? Math.max(-limit, Math.min(limit, v))
    : 0;
export class NetworkInput {
  constructor() {
    this.clear();
    this.seq = -1;
    this.frames = [];
    this.processedSeq = -1;
    this.sequenced = false;
  }
  clear() {
    this.keys = new Set();
    this.actions = new Set();
    this.dx = this.dy = this.moveX = this.moveY = 0;
    this.fire = this.aim = this.touch = this.touchCrouch = false;
    // Absolute client view angles; null means "hold the current facing".
    this.view = null;
    this.shotTime = undefined;
    if (this.frames) this.frames.length = 0;
  }
  consume(key) {
    const value = this.actions.has(key);
    this.actions.delete(key);
    return value;
  }
  accept(data) {
    if (!Number.isSafeInteger(data.seq)) return false;
    // HTTP requests may complete out of order now that sends can overlap.
    if (data.seq <= this.seq)
      return Array.isArray(data.frames)
        ? this.acceptFrames(data.frames)
        : false;
    this.seq = data.seq;
    this.keys = new Set(
      Array.isArray(data.keys)
        ? data.keys.slice(0, 16).filter((k) => KEYS.has(k))
        : [],
    );
    for (const k of Array.isArray(data.actions)
      ? data.actions.slice(0, 16)
      : [])
      if (ACTIONS.has(k)) this.actions.add(k);
    const v = data.view;
    const before = this.view;
    this.view =
      v &&
      typeof v === "object" &&
      Number.isFinite(v.yaw) &&
      Number.isFinite(v.pitch) &&
      Number.isSafeInteger(v.spawnId)
        ? {
            yaw: finite(v.yaw, 1e6),
            // Raw aim excludes server recoil, so it may sit past the view limit;
            // PlayerController clamps the combined angle.
            pitch: finite(v.pitch, 1e3),
            spawnId: v.spawnId,
          }
        : null;
    this.turned = Boolean(
      this.view &&
      (!before ||
        before.yaw !== this.view.yaw ||
        before.pitch !== this.view.pitch),
    );
    this.moveX = finite(data.moveX, 1);
    this.shotTime = Number.isFinite(data.shotTime) ? data.shotTime : undefined;
    this.moveY = finite(data.moveY, 1);
    for (const key of ["fire", "aim", "touch", "touchCrouch"])
      this[key] = data[key] === true;
    if (Array.isArray(data.frames)) this.acceptFrames(data.frames);
    return true;
  }
  acceptFrames(frames) {
    this.sequenced = true;
    let accepted = false;
    // Fixed server ticks determine movement time; clients cannot submit a duration.
    for (const frame of frames.slice(0, 15)) {
      if (
        !frame ||
        !Number.isSafeInteger(frame.seq) ||
        frame.seq <= this.processedSeq ||
        this.frames.some((queued) => queued.seq === frame.seq)
      )
        continue;
      if (this.frames.length >= 300) break;
      const input = new NetworkInput();
      if (!input.accept({ ...frame, frames: undefined })) continue;
      this.frames.push(input);
      accepted = true;
    }
    this.frames.sort((a, b) => a.seq - b.seq);
    return accepted;
  }
  step(actor) {
    if (!this.sequenced) return;
    // Missing commands must not suspend gravity or let a stalled client hover.
    this.keys = new Set();
    this.actions.clear();
    this.moveX = this.moveY = 0;
    this.touchCrouch = false;
    this.shotTime = undefined;
    const frame = this.frames.shift();
    if (!frame) return;
    this.processedSeq = frame.seq;
    if (frame.view?.spawnId !== actor.spawnId) return;
    for (const key of [
      "keys",
      "view",
      "moveX",
      "moveY",
      "fire",
      "aim",
      "touch",
      "touchCrouch",
      "shotTime",
    ])
      this[key] = frame[key];
    this.actions = new Set(frame.actions);
  }
}
export class RoomService {
  constructor({
    now = Date.now,
    maxRooms = 20,
    idleTimeoutMs = 5 * 60 * 1000,
    introSeconds = 0,
  } = {}) {
    if (!Number.isFinite(idleTimeoutMs) || idleTimeoutMs <= 0)
      throw new Error("idleTimeoutMs must be a positive number.");
    this.now = now;
    this.maxRooms = maxRooms;
    this.introSeconds = introSeconds;
    this.idleTimeoutMs = idleTimeoutMs;
    this.rooms = new Map();
    this.sessions = new Map();
  }
  join(data = {}, create = false) {
    let room;
    if (create) {
      if (this.rooms.size >= this.maxRooms)
        throw new Error("Server room limit reached.");
      let code;
      do {
        code = randomBytes(4).toString("hex").toUpperCase();
      } while (this.rooms.has(code));
      const controllers = new Map();
      const game = new OfflineSimulation(
        new NetworkInput(),
        { play() {} },
        Math.random,
        { mode: data.mode, map: data.map, humanControllers: controllers },
      );
      room = { code, game, clients: new Map(), host: null, controllers };
      room.interest = new Map();
      room.threats = new Map();
      room.effectOwners = new WeakMap();
      const reveal = (target, attacker) => {
        room.interest.delete(target.id);
        room.threats.set(
          `${target.id}:${attacker.id}`,
          game.time + RECENT_THREAT_SECONDS,
        );
      };
      const damage = game.damage.apply.bind(game.damage);
      game.damage.apply = (target, amount, attacker, ...args) => {
        const result = damage(target, amount, attacker, ...args);
        if (result) reveal(target, attacker);
        return result;
      };
      const fire = game.weapons.fire.bind(game.weapons);
      game.weapons.fire = (
        attacker,
        yaw = attacker.yaw,
        pitch = attacker.pitch,
        ...args
      ) => {
        const result = fire(attacker, yaw, pitch, ...args);
        if (result) {
          const effects = game.effects;
          room.effectOwners.set(
            effects.items[(effects.next - 1) % effects.items.length],
            attacker.id,
          );
          const d = direction(yaw, pitch);
          for (const { actor: target } of room.clients.values()) {
            if (target.team === attacker.team) continue;
            const v = [
              target.x - attacker.x,
              target.y + target.eye - attacker.y - attacker.eye,
              target.z - attacker.z,
            ];
            const along = v.reduce((sum, n, i) => sum + n * d[i], 0);
            if (
              along > 0 &&
              Math.hypot(...v.map((n, i) => n - along * d[i])) < 3
            )
              reveal(target, attacker);
          }
        }
        return result;
      };
      room.hitRewind = new HitRewind();
      game.rewindHitPose = (target, shooter, time) =>
        room.hitRewind.pose(game, target, shooter, time);
      room.names = game.actors.map((a) => (a.id === 0 ? "Pilot" : a.name));
      this.rooms.set(code, room);
    } else {
      room = this.rooms.get(String(data.code || "").toUpperCase());
      if (!room)
        throw new Error("Room not found. Check the code and game server.");
    }
    const team = data.team === 1 ? 1 : 0;
    const actor = room.game.actors.find(
      (a) => a.team === team && !room.controllers.has(a.id),
    );
    if (!actor) throw new Error("That team is full. Choose the other team.");
    const requested = normalizeClass(data.classId),
      classId = CLASS_IDS.includes(requested) ? requested : "assault";
    const kit = loadout(classId),
      primary = kit.primaries.includes(data.primary)
        ? data.primary
        : kit.primaries.includes(data.weapon)
          ? data.weapon
          : kit.primary;
    const token = randomBytes(24).toString("hex");
    const input = new NetworkInput();
    const client = {
      token,
      room,
      actor,
      input,
      classId,
      // The chosen primary must belong to the class; the held weapon is it or the pistol.
      primary,
      weapon: data.weapon === SIDEARM ? SIDEARM : primary,
      lastInput: this.now(),
      lastActivity: this.now(),
      created: this.now(),
      stream: null,
      sentSnapshotTimes: [],
      snapshotEpoch: 0,
      rateAt: this.now(),
      requests: 0,
    };
    actor.name =
      String(data.name || "Pilot")
        .replace(/[\x00-\x1F\x7F]/g, "")
        .trim()
        .slice(0, 16) || "Pilot";
    actor.classId = classId;
    actor.primary = client.primary;
    actor.weapon = client.weapon;
    actor.kills = actor.deaths = 0;
    room.game.spawns.spawn(actor);
    room.controllers.set(
      actor.id,
      new PlayerController(room.game, input, actor),
    );
    room.clients.set(token, client);
    this.sessions.set(token, client);
    if (!room.host) room.host = token;
    return client;
  }
  start(client) {
    const room = client.room;
    if (room.host !== client.token)
      throw new Error("Only the room host can start or restart.");
    if (room.game.match.state === "playing")
      throw new Error("The match is already playing.");
    client.lastActivity = this.now();
    room.game.start("normal");
    room.game.match.intro = this.introSeconds;
    room.interest.clear();
    room.threats.clear();
    for (const c of room.clients.values()) {
      c.input.clear();
      c.sentSnapshotTimes.length = 0;
      c.snapshotEpoch++;
      c.actor.classId = c.classId;
      c.actor.primary = c.primary;
      c.actor.weapon = c.weapon;
      room.game.spawns.spawn(c.actor);
    }
    room.hitRewind.history.clear();
    room.hitRewind.record(room.game);
  }
  input(client, data) {
    const now = this.now();
    if (now - client.rateAt >= 1000) {
      client.rateAt = now;
      client.requests = 0;
    }
    if (++client.requests > INPUT_LIMIT_PER_SECOND)
      throw new Error("Too many input requests.");
    const sent = client;
    const trusted = {
      ...data,
      shotTime: trustedShotTime(sent, data.shotTime),
      ...(Array.isArray(data.frames)
        ? {
            frames: data.frames.slice(0, 15).map(
              (frame) =>
                frame && {
                  ...frame,
                  shotTime: trustedShotTime(sent, frame.shotTime),
                },
            ),
          }
        : {}),
    };
    if (client.input.accept(trusted)) {
      client.lastInput = now;
      const input = client.input;
      // Neutral heartbeat requests keep transport alive, but do not count as play.
      if (
        input.keys.size ||
        (Array.isArray(data.actions) &&
          data.actions.some((a) => ACTIONS.has(a))) ||
        input.turned ||
        input.moveX ||
        input.moveY ||
        input.fire ||
        input.aim ||
        input.touchCrouch
      )
        client.lastActivity = now;
    }
  }
  leave(client) {
    if (!this.sessions.has(client.token)) return;
    this.sessions.delete(client.token);
    const room = client.room;
    room.clients.delete(client.token);
    room.controllers.delete(client.actor.id);
    client.actor.name = room.names[client.actor.id];
    client.input.clear();
    if (room.host === client.token)
      room.host = room.clients.keys().next().value || null;
    if (!room.clients.size) this.rooms.delete(room.code);
    client.stream?.end();
  }
  tick(dt) {
    for (const c of this.sessions.values()) {
      if (this.now() - c.lastActivity >= this.idleTimeoutMs) {
        this.leave(c);
        continue;
      }
      if (this.now() - c.lastInput > 350) c.input.clear();
      if (!c.stream && this.now() - c.created > 10000) this.leave(c);
    }
    for (const room of this.rooms.values()) {
      room.interest.clear();
      room.game.update(dt);
      room.hitRewind.record(room.game);
    }
  }
  snapshot(client) {
    const { room, actor } = client,
      g = room.game;
    let visible = room.interest.get(actor.id);
    if (!visible) {
      visible = new Set(
        g.actors
          .filter(
            (a) =>
              a.team === actor.team ||
              // Heard: footsteps carry by movement (stepRange); gunshots up to MAX_HEARING.
              Math.hypot(a.x - actor.x, a.y - actor.y, a.z - actor.z) <=
                (a.flash > 0 ? MAX_HEARING : stepRange(a)) ||
              (room.threats.get(`${actor.id}:${a.id}`) || -Infinity) > g.time ||
              perceivable(g.arena, actor, a),
          )
          .map((a) => a.id),
      );
      room.interest.set(actor.id, visible);
    }
    return {
      code: room.code,
      mode: g.mode,
      map: g.mapId,
      playerId: actor.id,
      inputAck: client.input.processedSeq,
      host: room.host === client.token,
      players: [...room.clients.values()].map((c) => ({
        id: c.actor.id,
        name: c.actor.name,
        team: c.actor.team,
        host: c.token === room.host,
      })),
      time: g.time,
      match: {
        state: g.match.state,
        scores: g.match.scores,
        remaining: g.match.remaining,
        intro: g.match.intro,
        winner: g.match.winner,
        // Static spawn-point lists stay server-side; clients only draw and label sectors.
        sectors: g.match.sectors?.map(({ spawnPoints, ...s }) => s),
      },
      // Keep AI paths and targets out of the transport. These are presentation fields only.
      actors: g.actors.map(({ brain, ...a }) => {
        if (!visible.has(a.id)) {
          const { id, name, team, classId, kills, deaths, alive } = a;
          return {
            id,
            name,
            team,
            classId,
            kills,
            deaths,
            alive,
            hidden: true,
          };
        }
        if (a.id !== actor.id) for (const key of PRIVATE_FIELDS) delete a[key];
        return a;
      }),
      // A remote tracer's muzzle is also a position leak. Ownership follows the
      // bounded effect pool, even if the shooter has since moved away.
      effects: g.effects.items.filter(
        (e) => e.life > 0 && visible.has(room.effectOwners.get(e)),
      ),
      events: g.events.filter((e) => e.time > 0),
    };
  }
}
