// Match rules, roster creation, safe spawning, damage bookkeeping, and compact snapshots.
import { CLASS_IDS, loadout, kitOf, canEquip } from "./loadouts.js";
import { distance } from "./math.js";
import { WEAPONS } from "./weapons.js";
import { BODY_GAP } from "./world.js";
export const TDM_RULES = Object.freeze({
  teamSize: 5,
  target: 30,
  duration: 420,
  respawn: 3,
});
// Seconds an actor may stay outside the map before it counts as a death.
export const RETURN_LIMIT = 5;
export class MatchManager {
  // Accept alternate rules while keeping per-match score and time state separate.
  constructor(rules = TDM_RULES) {
    this.rules = rules;
    this.mode = "tdm";
    this.state = "menu";
    // Seconds of opening animation still to run; play and the clock wait for it.
    this.intro = 0;
    this.scores = [0, 0];
    this.remaining = rules.duration;
    this.winner = null;
  }
  // Reset scores and timer without rebuilding the actor roster.
  start() {
    this.state = "playing";
    this.intro = 0;
    this.scores = [0, 0];
    this.remaining = this.rules.duration;
    this.winner = null;
  }
  // Count kills only during active play and finish immediately at the score limit.
  kill(team) {
    if (this.state !== "playing") return;
    this.scores[team]++;
    if (this.scores[team] >= this.rules.target) this.finish();
  }
  // Clamp the countdown at zero and resolve timed matches through the same finish path.
  update(dt) {
    if (this.state !== "playing") return;
    this.remaining = Math.max(0, this.remaining - dt);
    if (this.remaining <= 0) this.finish();
  }
  // Represent a tied score with a null winner rather than choosing a team arbitrarily.
  finish() {
    this.state = "ended";
    this.winner =
      this.scores[0] === this.scores[1]
        ? null
        : this.scores[0] > this.scores[1]
          ? 0
          : 1;
  }
}
export class TeamManager {
  // Create ten independent actor records with movement, weapon, and bot-brain state.
  static createActors() {
    const names = [
      "You",
      "Rahim",
      "Karim",
      "Jamal",
      "Sumon",
      "Rafiq",
      "Hasan",
      "Kamal",
      "Babul",
      "Shafiq",
    ];
    return names.map((name, id) => ({
      id,
      name,
      team: id < 5 ? 0 : 1,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      pitch: 0,
      eye: 1.58,
      vy: 0,
      hp: 100,
      alive: true,
      respawn: 0,
      shield: 0,
      kills: 0,
      deaths: 0,
      classId: CLASS_IDS[(id % 5) % CLASS_IDS.length],
      weapon: 0,
      ammo: [],
      reload: 0,
      cooldown: 0,
      flash: 0,
      kick: 0,
      sliding: false,
      slideTime: 0,
      slideCooldown: 0,
      slideX: 0,
      slideZ: 0,
      sprinting: false,
      crouchHeld: false,
      ignoreCrouch: false,
      crouched: false,
      moving: false,
      aim: false,
      lastDamage: 0,
      hitUntil: 0,
      hitKind: "body",
      hurtUntil: 0,
      noticeUntil: 0,
      networkNotice: "",
      brain: {
        think: id * 0.033,
        path: [],
        step: 0,
        target: null,
        state: "Patrol",
        reaction: 0,
        repath: 0,
      },
    }));
  }
}
// Ammunition never refills on its own: each elimination returns half a magazine per carried
// weapon, and standing at a friendly base spawn restores the full starting reserve. Magazines
// are never filled directly, so resupplied rounds still go through a normal reload.
export const RESUPPLY_RADIUS = 2.5;
export function resupply(a, full = false) {
  let changed = false;
  for (const index of kitOf(a).weapons) {
    const w = WEAPONS[index],
      s = a.ammo[index];
    if (!s) continue;
    const reserve = full
      ? w.reserve
      : Math.min(w.reserve, s.reserve + Math.ceil(w.magazine / 2));
    if (reserve !== s.reserve) {
      s.reserve = reserve;
      changed = true;
    }
  }
  return changed;
}
// True when every carried weapon is completely empty.
export function outOfAmmo(a) {
  return kitOf(a).weapons.every(
    (i) => !a.ammo[i] || (a.ammo[i].mag === 0 && a.ammo[i].reserve === 0),
  );
}
// Enemies within this many metres of an owned sector disable spawning there.
export const FORWARD_SPAWN_CLEARANCE = 20;
// Respawning beside a teammate: how close to them, and how far from any living enemy. The wide
// clearance is tried with every teammate before the narrow one.
const MATE_SPAWN = { min: 2.5, max: 8, tries: 24, clearances: [26, 18] };
export const ENEMY_SPAWN_CLEARANCE = 18;
export class SpawnManager {
  // Use the owning simulation for world queries and match-level bookkeeping.
  constructor(game) {
    this.game = game;
  }
  // Candidate points: team base spawns plus, in Conquest, points beside uncontested owned sectors.
  candidates(team) {
    const base = this.game.arena.spawns[team];
    const sectors = this.game.match.sectors;
    if (!sectors) return base;
    const forward = [];
    // A sector under pressure (any living enemy nearby) is not a safe deployment point;
    // this keeps a held point from becoming an unbreakable respawn wall.
    const threatened = (s) =>
      this.game.actors.some(
        (e) =>
          e.team !== team &&
          e.alive &&
          distance(e, s) < FORWARD_SPAWN_CLEARANCE,
      );
    for (const s of sectors)
      if (s.owner === team && !s.contested && !threatened(s))
        for (const p of s.spawnPoints || []) forward.push({ ...p, sector: s });
    return base.concat(forward);
  }
  // The chosen point, or the nearest position around it (rings of 0.8 m) clear of walls and bodies.
  clearSpot(p, a) {
    const g = this.game;
    const free = (x, z) =>
      !g.arena.blocked(x, z) &&
      g.actors.every(
        (o) => o === a || !o.alive || Math.hypot(o.x - x, o.z - z) >= BODY_GAP,
      );
    for (const r of [0, 0.8, 1.6])
      for (let k = 0; k < (r ? 8 : 1); k++) {
        const x = p.x + r * Math.cos((k * Math.PI) / 4),
          z = p.z + r * Math.sin((k * Math.PI) / 4);
        if (free(x, z)) return { x, z };
      }
    return p;
  }
  // A random spot beside the living teammate closest to where `a` fell: open ground they could
  // walk to in a straight line, away from every enemy and out of their sight. A teammate an enemy
  // can see is in a fight, so the next closest is tried, then random ground around the team's own
  // points. Null (enemies watch all of it) leaves the choice to `spawn`.
  randomSpot(a) {
    const g = this.game,
      { arena } = g,
      { min, max, tries, clearances } = MATE_SPAWN,
      enemies = g.actors.filter((e) => e.team !== a.team && e.alive),
      mates = g.actors
        .filter(
          (o) =>
            o !== a &&
            o.team === a.team &&
            o.alive &&
            o.y < 0.1 &&
            !arena.outside(o) &&
            !enemies.some((e) => arena.visible(e, o)),
        )
        .sort((p, q) => distance(p, a) - distance(q, a));
    const suits = (p, mate, clearance) => {
      if (arena.outside(p)) return false;
      const steps = Math.ceil(distance(p, mate) / 0.4);
      for (let i = 1; i <= steps; i++)
        if (
          arena.blocked(
            mate.x + ((p.x - mate.x) * i) / steps,
            mate.z + ((p.z - mate.z) * i) / steps,
          )
        )
          return false;
      return (
        g.actors.every(
          (o) => o === a || !o.alive || distance(o, p) >= BODY_GAP,
        ) &&
        enemies.every(
          (e) => distance(e, p) >= clearance && !arena.visible(e, p),
        )
      );
    };
    const base = arena.spawns[a.team],
      beside = mates.map((m) => () => m),
      atBase = [() => base[Math.floor(g.random() * base.length)]];
    // Every teammate at the wider clearance, then the narrower one, and only then the base.
    for (const [clearance, pick] of [beside, atBase].flatMap((group) =>
      clearances.flatMap((c) => group.map((p) => [c, p])),
    ))
      for (let i = 0; i < tries; i++) {
        const from = pick(),
          turn = g.random() * Math.PI * 2,
          reach = min + g.random() * (max - min),
          p = {
            x: from.x + Math.cos(turn) * reach,
            y: 0,
            z: from.z + Math.sin(turn) * reach,
          };
        if (suits(p, from, clearance))
          return { x: p.x, z: p.z, yaw: from.yaw ?? null };
      }
    return null;
  }
  // Back into a running match: beside a teammate, except in Conquest, where the sectors a team
  // holds decide where it may deploy.
  respawn(a) {
    this.spawn(a, this.game.match.sectors ? null : this.randomSpot(a));
  }
  // Conquest spawns favour the uncontested owned point nearest the fight; TDM favours safety.
  // `beside` is a spot already chosen, used instead of the team's own points.
  spawn(a, beside = null) {
    // Repair invalid equipped IDs before restoring only the class inventory.
    if (!canEquip(a, a.weapon)) a.weapon = kitOf(a).primary;
    const g = this.game,
      sectors = g.match.sectors;
    let best = null,
      score = -Infinity;
    for (const p of beside ? [] : this.candidates(a.team)) {
      let nearest = 50;
      for (const enemy of g.actors)
        if (enemy.team !== a.team && enemy.alive)
          nearest = Math.min(nearest, distance(p, enemy));
      let safety = nearest;
      if (sectors) {
        // Prefer staying close to sectors the team still needs to take.
        let target = Infinity;
        for (const s of sectors)
          if (s.owner !== a.team) target = Math.min(target, distance(p, s));
        if (target !== Infinity) safety = Math.min(safety, 20) - target * 0.6;
      }
      // Penalties come after the Conquest clamp above, which would otherwise erase them.
      for (const friend of g.actors)
        if (
          friend !== a &&
          friend.team === a.team &&
          friend.alive &&
          distance(p, friend) < 2
        )
          safety -= 20;
      // Never deploy within close range of a living enemy when another option exists.
      if (nearest < 8) safety -= 100;
      safety += g.random() * 2;
      if (safety > score) {
        score = safety;
        best = p;
      }
    }
    // If every point is taken, step to the nearest clear spot so no one deploys inside a body.
    const spot = beside || this.clearSpot(best, a);
    // Reset transient combat/movement state while preserving identity, score, and equipped weapon.
    Object.assign(a, {
      x: spot.x,
      z: spot.z,
      y: 0,
      vy: 0,
      yaw: beside?.yaw ?? (a.team ? -Math.PI / 2 : Math.PI / 2),
      pitch: 0,
      eye: 1.58,
      hp: 100,
      alive: true,
      respawn: 0,
      outside: 0,
      shield: 1.5,
      sliding: false,
      slideTime: 0,
      slideCooldown: 0,
      slideX: 0,
      slideZ: 0,
      sprinting: false,
      crouchHeld: false,
      ignoreCrouch: false,
      crouched: false,
      moving: false,
      aim: false,
      reload: 0,
      cooldown: 0.2,
      flash: 0,
      kick: 0,
      lastDamage: 0,
      hitUntil: 0,
      hitKind: "body",
      hurtUntil: 0,
      noticeUntil: 0,
      networkNotice: "",
      adsProgress: 0,
      // Gunplay state that never carries over between lives.
      bloom: 0,
      bloomRest: 0,
      sprintOut: 0,
      wantsFire: false,
      airborne: false,
      suppression: 0,
      hurtX: null,
      hurtZ: null,
      reloadTime: 0,
      reloadEmpty: false,
      // Server-applied recoil for networked players and the burst pattern reset with each life.
      recoilPitch: 0,
      recoilYaw: 0,
      recoilShot: 0,
      recoilRest: 0,
      recoverPitch: 0,
      recoverYaw: 0,
      viewPitch: null,
      // Clients tag absolute view angles with this counter so stale aim cannot override a respawn.
      spawnId: (a.spawnId || 0) + 1,
      spawnSector: best?.sector?.id || null,
    });
    if (best?.sector) {
      const message = "DEPLOYED AT " + best.sector.id;
      if (a === g.player) {
        g.notice = message;
        g.noticeTime = 2;
      }
      if (g.humanControllers) {
        a.networkNotice = message;
        a.noticeUntil = g.time + 2;
      }
    }
    // Keep stable global ammo indices, but unassigned weapons receive no usable ammunition.
    a.ammo = WEAPONS.map((w, index) => ({
      mag: canEquip(a, index) ? w.magazine : 0,
      reserve: canEquip(a, index) ? w.reserve : 0,
    }));
    a.brain.path = [];
    a.brain.target = null;
    a.brain.state = "Patrol";
    a.brain.step = 0;
    a.brain.reaction = 0;
    a.brain.cover = null;
  }
}
export class DamageSystem {
  // Use the owning simulation for world queries and match-level bookkeeping.
  constructor(game) {
    this.game = game;
  }
  eliminate(target) {
    target.alive = false;
    target.sliding = target.sprinting = false;
    target.deaths++;
    target.respawn = this.game.match.rules.respawn;
    target.brain.state = "Dead";
  }
  // Count time spent outside the map. Running out costs a life but gives nobody the kill.
  leaveMap(a, dt) {
    a.outside = this.game.arena.outside(a) ? a.outside + dt : 0;
    if (a.outside < RETURN_LIMIT) return;
    a.hp = 0;
    this.eliminate(a);
    if (a === this.game.player) this.game.audio.play("death", 0.4);
  }
  // Reject invalid damage before mutating HP; one lethal hit produces one death and score event.
  apply(target, amount, attacker, headshot = false) {
    const g = this.game;
    if (
      g.match.state !== "playing" ||
      !target.alive ||
      attacker.team === target.team ||
      target.shield > 0
    )
      return false;
    target.hp = Math.max(0, target.hp - amount);
    target.lastDamage = 0;
    // Where the round came from, for the victim's damage direction indicator.
    target.hurtX = attacker.x;
    target.hurtZ = attacker.z;
    // Hit confirmation distinguishes body hits, headshots and the killing blow.
    const hitKind = target.hp === 0 ? "kill" : headshot ? "head" : "body";
    if (g.humanControllers) {
      attacker.hitUntil = g.time + (hitKind === "kill" ? 0.32 : 0.13);
      attacker.hitKind = hitKind;
      target.hurtUntil = g.time + 0.4;
    }
    if (attacker === g.player) {
      g.hit = hitKind === "kill" ? 0.32 : 0.13;
      g.hitKind = hitKind;
      g.audio.play(headshot ? "headshot" : "hit", 0.5);
    }
    if (target === g.player) {
      g.hurt = 0.4;
      g.audio.play(target.hp === 0 ? "death" : "hurt", 0.4);
    }
    // Mark dead before emitting events so additional hits cannot count the kill again.
    if (target.hp === 0) {
      this.eliminate(target);
      attacker.kills++;
      resupply(attacker);
      if (g.humanControllers) {
        attacker.networkNotice =
          (headshot ? "HEADSHOT · " : "ELIMINATED ") +
          target.name.toUpperCase();
        attacker.noticeUntil = g.time + 2;
      }
      g.match.kill(attacker.team);
      g.events.push({
        killer: attacker.name,
        victim: target.name,
        team: attacker.team,
        headshot,
        time: 5,
      });
      if (g.events.length > 5) g.events.shift();
      if (attacker === g.player) {
        g.notice =
          (headshot ? "HEADSHOT · " : "ELIMINATED ") +
          target.name.toUpperCase();
        g.noticeTime = 2;
        g.audio.play("kill", 0.55);
      }
    }
    return true;
  }
}
// Quantized summary of match state used by deterministic tests and debugging tools.
export function snapshot(game) {
  return {
    mode: game.mode,
    sectors: game.match.sectors?.map((s) => ({
      id: s.id,
      owner: s.owner,
      progress: Math.round(s.progress * 100),
      contested: s.contested,
    })),
    time: Math.round(game.match.remaining * 100),
    scores: [...game.match.scores],
    actors: game.actors.map((a) => [
      a.id,
      a.team,
      Math.round(a.x * 100),
      Math.round(a.y * 100),
      Math.round(a.z * 100),
      Math.round(a.yaw * 1000),
      Math.ceil(a.hp),
      a.alive ? 1 : 0,
      a.weapon,
    ]),
  };
}
