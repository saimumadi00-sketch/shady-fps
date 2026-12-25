// Simulation owner: all authoritative movement, combat, timers, and respawns run here.
import {
  SIDEARM,
  CLASS_IDS,
  classForWeapon,
  loadout,
  normalizeClass,
} from "./loadouts.js";
import { Arena, NavigationSystem } from "./world.js";
import {
  MatchManager,
  TeamManager,
  SpawnManager,
  DamageSystem,
  snapshot,
  resupply,
  RESUPPLY_RADIUS,
} from "./match.js";
import { distance } from "./math.js";
import {
  WeaponController,
  EffectPool,
  WEAPONS,
  SUPPRESSION_DECAY,
} from "./weapons.js";
import { BotController } from "./bots.js";
import { PlayerController } from "./player.js";
import { ConquestMatch } from "./conquest.js";
export class OfflineSimulation {
  // Inject input, sound, and randomness so the same simulation can run in deterministic tests.
  constructor(input, audio, random = Math.random, options = {}) {
    this.random = random;
    this.audio = audio;
    this.mode = options.mode === "conquest" ? "conquest" : "tdm";
    this.arena = new Arena(this.mode, options.map);
    this.mapId = this.arena.mapId;
    this.nav = new NavigationSystem(this.arena);
    this.match =
      this.mode === "conquest"
        ? new ConquestMatch(this.arena.sectors)
        : new MatchManager();
    this.actors = TeamManager.createActors();
    // Living actors block each other's movement.
    this.arena.bodies = this.actors;
    this.player = this.actors[0];
    this.effects = new EffectPool();
    this.spawns = new SpawnManager(this);
    this.damage = new DamageSystem(this);
    this.weapons = new WeaponController(this);
    this.bots = new BotController(this);
    this.controller = new PlayerController(this, input);
    // A server supplies one controller per human; vacant slots retain bot AI.
    this.humanControllers = options.humanControllers || null;
    this.events = [];
    this.time = 0;
    this.hit = 0;
    this.hurt = 0;
    this.notice = "";
    this.noticeTime = 0;
    for (const a of this.actors) this.spawns.spawn(a);
  }
  // Reset match state and loadout while reusing the arena, navigation graph, and effect pool.
  // `weapon` is what the player holds at the start (a primary or the pistol); `primary` is
  // their chosen class primary when they start on the pistol.
  start(difficulty, weapon = 0, classId = classForWeapon(weapon), primary) {
    classId = normalizeClass(classId);
    if (!Number.isInteger(weapon) || !WEAPONS[weapon]) weapon = 0;
    this.match.start();
    this.bots.difficulty = difficulty;
    this.events.length = 0;
    this.time = 0;
    this.hit = this.hurt = this.noticeTime = 0;
    for (const e of this.effects.items) e.life = 0;
    const variety = Math.floor(this.random() * 12);
    for (const a of this.actors) {
      a.kills = a.deaths = 0;
      a.alive = false;
      // Distribute bot classes across both teams; only the local player uses the saved choice.
      a.classId =
        a.id === 0 && CLASS_IDS.includes(classId)
          ? classId
          : a.id === 0
            ? "assault"
            : CLASS_IDS[(a.id % 5) % CLASS_IDS.length];
      const kit = loadout(a.classId);
      // The player carries the primary they picked; bots share one draw per match, so the
      // same slot on each team carries the same gun and the sides stay evenly armed.
      a.primary =
        a.id === 0
          ? kit.primaries.includes(weapon)
            ? weapon
            : kit.primaries.includes(primary)
              ? primary
              : kit.primary
          : kit.primaries[(variety + (a.id % 5)) % kit.primaries.length];
      a.weapon = a.id === 0 && weapon === SIDEARM ? SIDEARM : a.primary;
      a.brain.think = a.id * 0.025;
    }
    for (const a of this.actors) this.spawns.spawn(a);
  }
  // Advance only an active match; elapsed times are seconds supplied by the fixed-step loop.
  update(dt, sensitivity = 1) {
    if (this.match.state !== "playing") return;
    this.time += dt;
    if (this.match.intro > 0) {
      this.match.intro = Math.max(0, this.match.intro - dt);
      return;
    }
    this.match.update(dt);
    if (this.match.state === "ended") return;
    this.effects.update(dt);
    this.hit = Math.max(0, this.hit - dt);
    this.hurt = Math.max(0, this.hurt - dt);
    this.noticeTime = Math.max(0, this.noticeTime - dt);
    for (const e of this.events) e.time -= dt;
    // Process every actor once per tick and stop immediately after the score limit is reached.
    // Rotate who acts first each tick: a fixed roster order let one team's shots and
    // movement always resolve before the other's within the same tick.
    const n = this.actors.length,
      first = (this.ticks = ((this.ticks || 0) + 1) % n);
    for (let k = 0; k < n; k++) {
      const a = this.actors[(first + k) % n];
      if (this.match.state !== "playing") break;
      // Discard dead-player input before respawning, preventing buffered shots or reloads.
      if (!a.alive) {
        const controller = this.humanControllers
          ? this.humanControllers.get(a.id)
          : a === this.player
            ? this.controller
            : null;
        controller?.input.clear();
        a.respawn -= dt;
        if (a.respawn <= 0) this.spawns.respawn(a);
        continue;
      }
      // Expire protection and regenerate health only after the damage-free grace period.
      a.shield = Math.max(0, a.shield - dt);
      if (a.suppression > 0)
        a.suppression = Math.max(0, a.suppression - dt / SUPPRESSION_DECAY);
      a.lastDamage += dt;
      if (a.lastDamage > 6) a.hp = Math.min(100, a.hp + 8 * dt);
      this.weapons.update(a, dt);
      // Friendly base spawns double as resupply points; a mid-reload refill is left alone.
      if (
        a.reload <= 0 &&
        this.arena.spawns[a.team].some(
          (p) => distance(a, p) < RESUPPLY_RADIUS,
        ) &&
        resupply(a, true) &&
        a === this.player
      ) {
        this.notice = "RESUPPLIED";
        this.noticeTime = 1.2;
      }
      const controller = this.humanControllers
        ? this.humanControllers.get(a.id)
        : a === this.player
          ? this.controller
          : null;
      if (controller) controller.update(dt, sensitivity);
      else this.bots.update(a, dt);
      this.damage.leaveMap(a, dt);
    }
    if (this.mode === "conquest")
      this.match.updateObjectives(dt, this.actors, this.arena);
  }
  // Expose compact read-only transport data without giving rendering authority over combat.
  snapshot() {
    return snapshot(this);
  }
}
