// DOM presentation of simulation state; this module never changes combat outcomes.
import { kitOf, loadout } from "./loadouts.js";
import { RETURN_LIMIT } from "./match.js";
import { Minimap } from "./minimap.js";
import { TEAM_NAMES } from "./world.js";
import { weaponMesh } from "./weapon-models.js";
import { weaponBase, WEAPONS, spreadFor } from "./weapons.js";
// How long each hit marker stays up, in milliseconds.
const HIT_MARKER_MS = Object.freeze({ body: 200, head: 260, kill: 520 });
// Compass scale: screen pixels per degree of heading.
const COMPASS_PX = 4;
const LOW_HEALTH = 35;
const OWNERS = ["cyan", "ember"];
// Write to the page only when a value differs from the last one written.
function text(node, value) {
  value = String(value);
  if (node.shownText !== value) node.textContent = node.shownText = value;
}
function data(node, key, value) {
  value = String(value);
  if (node.dataset[key] !== value) node.dataset[key] = value;
}
function fill(node, share) {
  const value = `scaleX(${Math.max(0, Math.min(1, share)).toFixed(3)})`;
  if (node.shownFill !== value) node.style.transform = node.shownFill = value;
}
// An icon from the sheet in arena.html.
function icon(name, className = "ico") {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"),
    use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  svg.setAttribute("class", className);
  svg.setAttribute("aria-hidden", "true");
  use.setAttribute("href", "#i-" + name);
  svg.append(use);
  return svg;
}
// Flat side views of the real gun meshes, so the HUD always matches the gun in hand.
const silhouettes = new Map();
function silhouette(index) {
  if (silhouettes.has(index)) return silhouettes.get(index);
  const mesh = weaponMesh(index, "graphite", "iron"),
    canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d");
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 0; i < mesh.length; i += 9) {
    x0 = Math.min(x0, -mesh[i + 2]);
    x1 = Math.max(x1, -mesh[i + 2]);
    y0 = Math.min(y0, -mesh[i + 1]);
    y1 = Math.max(y1, -mesh[i + 1]);
  }
  canvas.width = 260;
  canvas.height = 84;
  const scale = Math.min(256 / (x1 - x0), 80 / (y1 - y0), 420),
    // Muzzle to the right, stock against the left edge.
    x = (i) => 2 + (-mesh[i + 2] - x0) * scale,
    y = (i) => 42 + (-mesh[i + 1] - (y0 + y1) / 2) * scale;
  canvas.width = Math.ceil((x1 - x0) * scale) + 4;
  ctx.fillStyle = "#f4f1e6";
  ctx.beginPath();
  for (let i = 0; i < mesh.length; i += 27) {
    const [ax, ay, bx, by, cx, cy] = [
      x(i),
      y(i),
      x(i + 9),
      y(i + 9),
      x(i + 18),
      y(i + 18),
    ];
    // Wind every triangle the same way so overlapping faces never cancel out.
    const flip = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax) < 0;
    ctx.moveTo(ax, ay);
    ctx.lineTo(flip ? cx : bx, flip ? cy : by);
    ctx.lineTo(flip ? bx : cx, flip ? by : cy);
    ctx.closePath();
  }
  ctx.fill();
  silhouettes.set(index, canvas.toDataURL());
  return silhouettes.get(index);
}
// Simulation notices arrive in capitals; show them as plain sentences.
export function noticeText(notice, events = []) {
  const kill = /^(HEADSHOT · |ELIMINATED )(.*)$/.exec(notice);
  if (kill) {
    const name =
      [...events].reverse().find((e) => e.victim.toUpperCase() === kill[2])
        ?.victim || kill[2];
    return kill[1][0] === "H" ? `Headshot · ${name}` : `Eliminated ${name}`;
  }
  const deployed = /^DEPLOYED AT (.*)$/.exec(notice);
  if (deployed) return `Deployed at ${deployed[1]}`;
  return notice.charAt(0) + notice.slice(1).toLowerCase();
}
export class HUDController {
  // Cache frequently updated elements to avoid repeated selector lookups.
  constructor() {
    this.nodes = {};
    for (const id of [
      "scoreA",
      "scoreB",
      "timer",
      "health",
      "healthBar",
      "ammo",
      "reserve",
      "weaponName",
      "reloadState",
      "hitmarker",
      "damage",
      "notice",
      "feed",
      "stats",
      "death",
      "countdown",
      "crosshair",
      "scope",
      "compassTape",
      "heading",
      "hurtDir",
      "suppression",
      "reddot",
      "hud",
      "limitA",
      "limitB",
      "healthLabel",
      "weaponShape",
      "ammoBar",
      "slots",
      "hint",
      "deathBy",
      "deathNote",
      "intro",
      "introRules",
      "introSquadA",
      "introSquadB",
      "introSkip",
      "outside",
      "outsideTime",
      "outsideBar",
    ])
      this.nodes[id] = document.getElementById(id);
    this.minimap = new Minimap(document.getElementById("minimap"));
    this.killWeapons = new Map();
    this.halfHeight = window.innerHeight / 2;
    this.aspect = window.innerWidth / window.innerHeight;
    window.addEventListener("resize", () => {
      this.halfHeight = window.innerHeight / 2;
      this.aspect = window.innerWidth / window.innerHeight;
    });
    this.lastFeed = "";
    // Set from Settings: the performance line is off by default, prompts follow key bindings.
    this.showStats = false;
    this.slotKeys = ["1", "2"];
    this.reloadKey = "R";
    this.objectives = document.getElementById("objectives");
    this.sectorNodes = [];
    this.buildCompass();
    this.buildSlots();
  }
  // Draw every gun's silhouette before it is needed, one per idle moment.
  warm(idle) {
    const order = [...WEAPONS.keys()];
    const next = () => {
      if (!order.length) return;
      silhouette(order.shift());
      idle(next);
    };
    idle(next);
  }
  // The two carried weapons, each with the key that draws it.
  buildSlots() {
    this.slotNodes = [0, 1].map(() => {
      const node = document.createElement("div"),
        key = document.createElement("kbd"),
        shape = document.createElement("img"),
        rounds = document.createElement("b");
      rounds.className = "num";
      node.append(key, shape, rounds);
      this.nodes.slots.append(node);
      return { node, key, shape, rounds };
    });
  }
  // Heading tape: three copies of a 360-degree strip, so it can scroll past north seamlessly.
  buildCompass() {
    const tape = this.nodes.compassTape;
    if (!tape) return;
    const names = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S" };
    Object.assign(names, { 225: "SW", 270: "W", 315: "NW" });
    for (let copy = 0; copy < 3; copy++)
      for (let deg = 0; deg < 360; deg += 15) {
        const tick = document.createElement("span");
        tick.textContent = names[deg] ?? String(deg).padStart(3, "0");
        if (deg % 90 === 0) tick.className = "cardinal";
        tick.style.left = (copy * 360 + deg) * COMPASS_PX + "px";
        tape.append(tick);
      }
    this.compassMarks = [];
  }
  // Hit marker, animated per frame on the wall clock so it lands the instant the round does and
  // stays smooth at any simulation rate. Each new hit restarts it: the ticks snap in tight,
  // spread, and fade. A kill is red, larger and lingers; a headshot is amber.
  hitMarker(game, marker, now = performance.now()) {
    if (!marker) return;
    const hit = game.hit || 0;
    // game.hit jumps up on every confirmed hit and counts down between them.
    if (hit > (this.seenHit || 0) + 0.01) {
      const kind = game.hitKind || "body";
      // A kill is not replaced by the body hits of other rounds from the same burst.
      if (!(this.hitShown === "kill" && kind !== "kill" && now < this.hitEnd)) {
        this.hitShown = kind;
        this.hitStart = now;
        this.hitEnd = now + HIT_MARKER_MS[kind];
        if (marker.dataset.kind !== kind) marker.dataset.kind = kind;
      }
    }
    this.seenHit = hit;
    if (!(now < this.hitEnd)) {
      if (this.hitVisible) marker.style.opacity = 0;
      this.hitVisible = false;
      return;
    }
    const life = (now - this.hitStart) / (this.hitEnd - this.hitStart),
      // Fast ease-out spread over the first third, then hold.
      spread = 1 - Math.pow(1 - Math.min(1, life * 3), 3),
      kill = this.hitShown === "kill";
    marker.style.setProperty(
      "--reach",
      ((kill ? 7 : 5) + spread * (kill ? 9 : 5)).toFixed(1) + "px",
    );
    marker.style.opacity = life < 0.45 ? 1 : (1 - life) / 0.55;
    this.hitVisible = true;
  }
  // Per-frame HUD elements that must follow the view without lag: the compass, the damage
  // direction arc and the suppression vignette. Everything else updates at 20 Hz in update().
  frame(game, renderer = null) {
    const n = this.nodes,
      a = game.player;
    if (!n.compassTape || !a) return;
    // Reflex dot: lit once the sight is nearly up, on rifles fitted with the reflex optic.
    if (n.reddot) {
      const lit =
        a.alive &&
        renderer?.customization?.optic === "reflex" &&
        weaponBase(a.weapon) !== 2 &&
        weaponBase(a.weapon) !== 3 &&
        WEAPONS[a.weapon].optics !== false
          ? Math.max(0, Math.min(1, ((renderer.aimBlend || 0) - 0.8) / 0.15))
          : 0;
      if (lit !== this.dotLit) n.reddot.style.opacity = this.dotLit = lit;
    }
    // Yaw 0 looks along -Z, which the maps treat as north; headings run clockwise.
    const heading = ((((a.yaw * 180) / Math.PI) % 360) + 360) % 360;
    n.compassTape.style.transform = `translateX(${-(360 + heading) * COMPASS_PX}px)`;
    text(n.heading, String(Math.round(heading) % 360).padStart(3, "0"));
    // Conquest sectors ride the tape at their bearing.
    const sectors = game.match.sectors || [];
    sectors.forEach((s, i) => {
      let mark = this.compassMarks[i];
      if (!mark) {
        mark = this.compassMarks[i] = document.createElement("b");
        mark.textContent = s.id;
        n.compassTape.parentNode.append(mark);
      }
      const bearing = Math.atan2(s.x - a.x, -(s.z - a.z)) - a.yaw,
        offset =
          (Math.atan2(Math.sin(bearing), Math.cos(bearing)) * 180) / Math.PI;
      mark.hidden = Math.abs(offset) > 62;
      mark.style.transform = `translateX(${offset * COMPASS_PX}px)`;
      data(mark, "owner", OWNERS[s.owner] || "neutral");
    });
    // Damage direction: an arc on the side of the screen the round came from.
    const hurt = game.hurt > 0 && a.hurtX != null ? game.hurt : 0;
    n.hurtDir.style.opacity = Math.min(1, hurt * 3.5);
    if (hurt) {
      const from = Math.atan2(a.hurtX - a.x, -(a.hurtZ - a.z)) - a.yaw;
      n.hurtDir.style.transform = `rotate(${from}rad)`;
    }
    this.hitMarker(game, n.hitmarker);
    n.suppression.style.opacity = a.alive
      ? Math.min(1, (a.suppression || 0) * 1.1)
      : 0;
  }
  // Refresh score, ammo, health, notices, and death countdown from the current snapshot of state.
  update(game, quality, renderer, timings) {
    const n = this.nodes,
      a = game.player,
      m = game.match,
      w = WEAPONS[a.weapon],
      s = a.ammo[a.weapon],
      seconds = Math.ceil(m.remaining);
    text(n.scoreA, m.scores[0]);
    text(n.scoreB, m.scores[1]);
    // Kills towards the limit, or in Conquest the share of tickets left.
    const limit = m.rules.target || m.rules.tickets;
    fill(n.limitA, m.scores[0] / limit);
    fill(n.limitB, m.scores[1] / limit);
    data(n.hud, "team", OWNERS[a.team] || "cyan");
    data(n.hud, "mode", m.mode);
    if (m.mode === "conquest") {
      if (this.sectorNodes.length === 0) {
        this.sectorNodes = m.sectors.map((s) => {
          const node = document.createElement("div"),
            badge = document.createElement("b"),
            title = document.createElement("strong"),
            range = document.createElement("span"),
            arrow = icon("arrow"),
            metres = document.createElement("span"),
            status = document.createElement("small"),
            progress = document.createElement("progress");
          badge.textContent = s.id;
          title.textContent = s.name;
          range.append(arrow, metres);
          progress.max = 1;
          progress.setAttribute("aria-label", `Capture of ${s.name}`);
          node.append(badge, title, range, status, progress);
          this.objectives.append(node);
          return { node, arrow, metres, status, progress };
        });
      }
      m.sectors.forEach((s, i) => {
        const { node, arrow, metres, status, progress } = this.sectorNodes[i];
        data(node, "owner", OWNERS[s.owner] || "neutral");
        data(node, "contested", s.contested);
        data(node, "capturing", OWNERS[s.capturing] || "none");
        const angle = Math.atan2(s.x - a.x, -(s.z - a.z)) - a.yaw;
        arrow.style.transform = `rotate(${angle.toFixed(2)}rad)`;
        text(metres, `${Math.round(Math.hypot(s.x - a.x, s.z - a.z))} m`);
        text(
          status,
          s.contested
            ? "Contested"
            : s.capturing !== null
              ? `${TEAM_NAMES[s.capturing]} ${s.owner === null ? "takes" : "clears"} ${Math.floor(s.progress * 100)}%`
              : s.owner === null
                ? "Neutral"
                : `${TEAM_NAMES[s.owner]} holds`,
        );
        if (progress.value !== s.progress) progress.value = s.progress;
      });
    }
    text(
      n.timer,
      Math.floor(seconds / 60)
        .toString()
        .padStart(2, "0") + // taste-skill-ignore: match clock
        ":" +
        (seconds % 60).toString().padStart(2, "0"), // taste-skill-ignore: match clock
    );
    const low = a.alive && a.hp < LOW_HEALTH;
    text(n.health, Math.ceil(a.hp));
    text(n.healthLabel, low ? "Low health" : "Health");
    fill(n.healthBar, a.hp / 100);
    data(n.hud, "health", low ? "low" : "ok");
    this.ammunition(a, w, s);
    // Hip crosshair: arms sit at the true spread cone and fade out as the sights come up.
    const cross = n.crosshair;
    if (cross) {
      const aim = renderer?.aimBlend || 0,
        vfov = ((renderer?.customization?.fov || 83) * Math.PI) / 180,
        cone =
          ((Math.tan(spreadFor(a)) * (renderer?.zoom || 1)) /
            Math.tan(vfov / 2)) *
          this.halfHeight,
        gap = Math.max(5, Math.min(48, cone || 6));
      this.crossGap =
        (this.crossGap ?? gap) + (gap - (this.crossGap ?? gap)) * 0.3;
      cross.style.setProperty("--gap", this.crossGap.toFixed(1) + "px");
      cross.style.opacity = !a.alive
        ? 0
        : a.sprinting || a.sprintOut > 0 || a.reload > 0
          ? 0.35 * Math.max(0, 1 - aim * 2.5)
          : Math.max(0, 1 - aim * 2.5);
    }
    // Scope overlay while fully aimed through a scope (the renderer hides the gun then).
    if (n.scope) n.scope.hidden = !renderer?.scoped;
    data(n.hud, "scoped", !!renderer?.scoped);
    // Red corners on every hit; they stay, fainter, while health is low.
    // They also close in as the time allowed outside the map runs out.
    const out = a.alive && m.state === "playing" ? a.outside || 0 : 0;
    n.damage.style.opacity = Math.max(
      game.hurt * 2,
      low ? 0.35 : 0,
      out && 0.3 + (0.7 * out) / RETURN_LIMIT,
    );
    n.outside.hidden = !out;
    if (out) {
      const left = Math.max(1, Math.ceil(RETURN_LIMIT - out));
      text(n.outsideTime, left);
      // Alternating values restart the beat animation on every new second.
      data(n.outside, "beat", left % 2);
      fill(n.outsideBar, 1 - out / RETURN_LIMIT);
    }
    // Name the controls of the device in use: keys on desktop, button labels on touch.
    const touch = document.body.classList.contains("touch-mode");
    const notice = game.noticeTime > 0 ? game.notice : "";
    data(
      n.notice,
      "kind",
      notice.startsWith("HEADSHOT")
        ? "head"
        : notice.startsWith("ELIMINATED")
          ? "kill"
          : "tip",
    );
    text(
      n.notice,
      notice
        ? noticeText(notice, game.events)
        : a.sliding
          ? touch
            ? "Sliding · JUMP to cancel"
            : `Sliding · ${this.jumpKey || "Space"} to cancel`
          : a.sprinting
            ? touch
              ? "Sprinting · CROUCH to slide"
              : `Sprinting · ${this.slideKey || "C or Ctrl"} to slide`
            : "",
    );
    // The control reminder leaves after the opening seconds, unless the mouse needs explaining.
    n.hint.hidden =
      n.hint.dataset.keep !== "true" && m.rules.duration - m.remaining > 20;
    this.intro(game, m);
    this.death(game, a, m);
    this.minimap.draw(game, {
      fov: renderer?.customization?.fov,
      zoom: renderer?.zoom,
      aspect: this.aspect,
    });
    this.killFeed(game, a);
    text(
      n.stats,
      !this.showStats
        ? ""
        : `${quality.fps} fps · ${Math.round(quality.scale * 100)}% resolution · ${renderer.drawCalls} draw calls · ${timings ? timings.label() + " · " : ""}${game.online ? game.networkLabel || "Connecting" : "Offline"}`,
    );
  }
  // Rounds in the magazine as pips, the reload as it fills, and both carried weapons.
  ammunition(a, w, s) {
    const n = this.nodes,
      touch = document.body.classList.contains("touch-mode"),
      size = Math.max(w.magazine, s.mag),
      reloading = a.reload > 0,
      dry = s.mag === 0 && s.reserve === 0,
      low = s.mag <= Math.ceil(w.magazine * 0.25);
    text(n.ammo, s.mag);
    text(n.reserve, " / " + s.reserve);
    text(n.weaponName, w.label);
    data(
      n.hud,
      "ammo",
      reloading ? "reloading" : s.mag === 0 ? "empty" : low ? "low" : "ok",
    );
    // One pip per round; belts and drums group rounds so each pip stays wide enough to see.
    const pips = String(size > 40 ? Math.ceil(size / 5) : size);
    if (this.pips !== pips)
      n.ammoBar.parentNode.style.setProperty("--pips", (this.pips = pips));
    fill(
      n.ammoBar,
      reloading ? 1 - a.reload / (a.reloadTime || w.reload) : s.mag / size,
    );
    const key = touch ? "tap Reload" : `${this.reloadKey} to reload`;
    text(
      n.reloadState,
      reloading
        ? `Reloading ${a.reload.toFixed(1)} s`
        : dry
          ? kitOf(a).weapons.some(
              (i) => a.ammo[i].mag > 0 || a.ammo[i].reserve > 0,
            )
            ? "No ammo · switch weapon"
            : "Out of ammo · resupply at base or eliminate"
          : low
            ? s.reserve === 0
              ? "Last rounds"
              : `${s.mag ? "Low ammo" : "Empty"} · ${key}`
            : a.shield > 0
              ? "Spawn shield · firing ends it"
              : w.automatic
                ? "Automatic"
                : "Semi-automatic",
    );
    if (this.shownWeapon !== a.weapon) {
      this.shownWeapon = a.weapon;
      n.weaponShape.src = silhouette(a.weapon);
    }
    kitOf(a).weapons.forEach((index, i) => {
      const slot = this.slotNodes[i],
        held = index === a.weapon;
      data(slot.node, "held", held);
      text(slot.key, this.slotKeys[i]);
      text(slot.rounds, a.ammo[index].mag);
      if (slot.index !== index) {
        slot.index = index;
        slot.shape.src = silhouette(index);
        slot.shape.alt = WEAPONS[index].label;
      }
    });
  }
  // Captions over the match opening: one card per shot (see match-intro.js).
  intro(game, m) {
    const n = this.nodes,
      shot = game.cinema?.shot;
    n.intro.hidden = !shot;
    if (!shot) return;
    data(
      n.intro,
      "card",
      shot === "own" || shot === "enemy" ? OWNERS[game.cinema.team] : shot,
    );
    text(
      n.introRules,
      `${m.mode === "conquest" ? "Conquest" : "Team Deathmatch"} · ${document.getElementById("scoreTarget").textContent}`,
    );
    for (const [team, node] of [n.introSquadA, n.introSquadB].entries())
      text(
        node,
        game.actors
          .filter((a) => a.team === team)
          .map((a) => a.name)
          .join("  ·  "),
      );
    text(
      n.introSkip,
      game.online || shot === "drop"
        ? ""
        : document.body.classList.contains("touch-mode")
          ? "Skip"
          : "Press Enter to skip",
    );
  }
  // Who got you, when you return, and what the death cost.
  death(game, a, m) {
    const n = this.nodes,
      show = !(a.alive || m.state === "ended" || m.state === "menu");
    if (show && n.death.hidden) {
      const last = [...game.events]
        .reverse()
        .find((e) => e.victim === a.name && e.team !== a.team);
      text(
        n.deathBy,
        a.outside >= RETURN_LIMIT
          ? "You left the fight"
          : last
            ? `${last.killer} ${last.headshot ? "got you with a headshot" : "eliminated you"}`
            : "You were eliminated",
      );
      text(
        n.deathNote,
        m.mode === "conquest"
          ? "This cost your team one ticket"
          : `${a.kills} ${a.kills === 1 ? "elimination" : "eliminations"} · ${a.deaths} ${a.deaths === 1 ? "death" : "deaths"}`,
      );
    }
    if (n.death.hidden === show) n.death.hidden = !show;
    data(n.hud, "dead", show);
    text(n.countdown, Math.max(1, Math.ceil(a.respawn)));
  }
  // Rebuild the kill feed only when its visible contents change.
  killFeed(game, a) {
    const events = game.events.filter((e) => e.time > 0),
      keyOf = (e) =>
        [e.killer, e.victim, e.team, e.headshot ? "h" : ""].join("|"),
      keys = events.map(keyOf),
      key = keys.join("/");
    if (key === this.lastFeed) return;
    this.lastFeed = key;
    // Events carry no weapon, so note what the killer held when the kill was first seen.
    // Online, a killer you cannot perceive has no known weapon and gets the plain round.
    const weapons = new Map();
    this.nodes.feed.replaceChildren(
      ...events.map((e, i) => {
        const id = keys[i],
          fresh = !this.killWeapons.has(id),
          weapon = fresh
            ? game.actors.find((x) => x.name === e.killer && x.team === e.team)
                ?.weapon
            : this.killWeapons.get(id);
        weapons.set(id, weapon);
        const row = document.createElement("div"),
          mine = e.killer === a.name && e.team === a.team,
          lost = e.victim === a.name && e.team !== a.team;
        row.className = [
          e.team === a.team && "ours",
          mine && "mine",
          lost && "lost",
          fresh && "fresh",
        ]
          .filter(Boolean)
          .join(" ");
        const name = (label, team) => {
          const span = document.createElement("span");
          span.className = team === 0 ? "cyan" : "orange";
          span.append(icon(OWNERS[team]), label);
          return span;
        };
        const how = document.createElement("i"),
          said = document.createElement("span");
        said.className = "sr-select";
        said.textContent = e.headshot
          ? " eliminated with a headshot "
          : " eliminated ";
        if (WEAPONS[weapon]) {
          const shape = document.createElement("img");
          shape.src = silhouette(weapon);
          shape.alt = "";
          how.append(shape);
        } else how.append(icon("round"));
        if (e.headshot) how.append(icon("head", "ico headshot"));
        row.append(
          name(e.killer, e.team),
          said,
          how,
          name(e.victim, 1 - e.team),
        );
        return row;
      }),
    );
    this.killWeapons = weapons;
  }
  // Build a safely escaped scoreboard sorted by team and eliminations.
  end(game) {
    const m = game.match;
    document.getElementById("winner").textContent =
      m.winner === null ? "Draw" : `${TEAM_NAMES[m.winner]} wins`;
    document.getElementById("finalScore").textContent = m.scores.join(" : ");
    document.getElementById("personalStats").textContent =
      `You · ${game.player.kills} eliminations · ${game.player.deaths} deaths`;
    const table = document.createElement("table");
    const head = document.createElement("tr");
    for (const text of ["Player", "Class", "Team", "Kills", "Deaths"]) {
      const th = document.createElement("th");
      th.textContent = text;
      head.append(th);
    }
    table.append(head);
    for (const a of [...game.actors].sort(
      (a, b) => a.team - b.team || b.kills - a.kills,
    )) {
      let tr = document.createElement("tr");
      for (const [i, text] of [
        a.name,
        loadout(a.classId).name,
        TEAM_NAMES[a.team],
        a.kills,
        a.deaths,
      ].entries()) {
        const td = document.createElement("td");
        td.textContent = text;
        // Team names read in their team colour; kills and deaths align as numbers.
        if (i === 2) td.className = a.team === 0 ? "cyan" : "orange";
        if (i > 2) td.className = "num";
        tr.append(td);
      }
      table.append(tr);
    }
    document.getElementById("roster").replaceChildren(table);
  }
}
