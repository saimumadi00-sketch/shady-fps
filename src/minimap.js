// The small north-up map in the corner of the HUD, drawn from the arena's own collision boxes.
// It never shows more than the player could already know: an enemy appears only while on screen
// with a clear line of sight, or for a moment at the spot a gunshot came from.
import { MAX_HEARING } from "./audio.js";
import { direction } from "./math.js";
export const TEAM_FILL = ["#3fc7b8", "#ff7a47"];
const INK = "#0d1a23";
// Seconds a gunshot stays marked at the place it was fired from.
const SHOT_MARK = 1;
// Backing pixels per CSS pixel; fixed, so the canvas never depends on layout.
const DENSITY = 2;

// True when `target` is inside the view (aspect = width / height) and nothing solid is between.
export function inSight(arena, eye, target, { fov = 83, zoom = 1, aspect }) {
  const [sy, cy] = [Math.sin(eye.yaw), Math.cos(eye.yaw)],
    [sp, cp] = [Math.sin(eye.pitch), Math.cos(eye.pitch)],
    f = direction(eye.yaw, eye.pitch),
    d = [
      target.x - eye.x,
      target.y + 1.1 - eye.y - (eye.eye || 1.58),
      target.z - eye.z,
    ],
    ahead = d[0] * f[0] + d[1] * f[1] + d[2] * f[2],
    tall = Math.tan((fov * Math.PI) / 360) / zoom;
  if (ahead <= 0) return false;
  const side = Math.abs(d[0] * cy + d[2] * sy),
    rise = Math.abs(-d[0] * sy * sp + d[1] * cp + d[2] * cy * sp);
  return (
    side <= ahead * tall * aspect &&
    rise <= ahead * tall &&
    arena.visible(eye, target)
  );
}

export class Minimap {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.shots = new Map();
    this.seen = new Set();
  }
  // Paint the floor and walls once per arena; every later frame starts from this picture.
  prepare(arena) {
    this.arena = arena;
    const map = arena.map,
      w = arena.bounds?.w ?? map.rows[0].length * map.cellSize,
      d = arena.bounds?.d ?? map.rows.length * map.cellSize;
    // 176 x 128 CSS pixels at most; the map keeps its proportions inside.
    this.scale = Math.min(176 / w, 128 / d) * DENSITY;
    const canvas = this.canvas;
    canvas.width = Math.round(w * this.scale);
    canvas.height = Math.round(d * this.scale);
    canvas.style.setProperty("--w", canvas.width / DENSITY + "px");
    const base = (this.base = document.createElement("canvas"));
    base.width = canvas.width;
    base.height = canvas.height;
    const ctx = base.getContext("2d");
    ctx.fillStyle = "#2c4656";
    ctx.fillRect(0, 0, base.width, base.height);
    const rect = (b) =>
      ctx.fillRect(
        this.x(b.x - b.w / 2),
        this.y(b.z - b.d / 2),
        b.w * this.scale,
        b.d * this.scale,
      );
    // Low cover first, then walls you cannot see over; the ground slab and awnings are left out.
    for (const [tall, fill] of [
      [false, "#46697d"],
      [true, "#7f9ba8"],
    ]) {
      ctx.fillStyle = fill;
      for (const b of arena.solids) {
        const top = b.y + b.h / 2;
        if (top < 0.2 || b.y - b.h / 2 > 0.5 || b.w >= w) continue;
        if (top >= 2 === tall) rect(b);
      }
    }
  }
  x(v) {
    return v * this.scale + this.canvas.width / 2;
  }
  y(v) {
    return v * this.scale + this.canvas.height / 2;
  }
  shape(points, x, y, size, angle, fill) {
    const { ctx } = this,
      s = Math.sin(angle) * size,
      c = Math.cos(angle) * size;
    ctx.beginPath();
    for (const [px, py] of points)
      ctx.lineTo(x + px * c - py * s, y + px * s + py * c);
    ctx.closePath();
    ctx.lineWidth = 2 * DENSITY;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.fillStyle = fill;
    ctx.fill();
  }
  draw(game, view) {
    if (this.arena !== game.arena) this.prepare(game.arena);
    const { ctx, canvas } = this,
      me = game.player,
      actors = game.renderActors || game.actors;
    ctx.globalAlpha = 1;
    ctx.drawImage(this.base, 0, 0);
    for (const s of game.match.sectors || []) {
      const x = this.x(s.x),
        y = this.y(s.z);
      this.shape(
        HEXAGON,
        x,
        y,
        8 * DENSITY,
        0,
        s.owner === null ? "#f4f1e6" : TEAM_FILL[s.owner],
      );
      ctx.fillStyle = INK;
      ctx.font = `700 ${11 * DENSITY}px "Barlow Condensed", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(s.id, x, y + DENSITY);
    }
    // Sight lines are checked on every other draw (10 Hz); a lost enemy goes with the next check.
    this.check = !this.check;
    for (const a of actors) {
      // Online, unperceived enemies arrive flagged hidden and without a position.
      if (a.id === me.id || a.hidden || !a.alive) {
        this.seen.delete(a.id);
        continue;
      }
      if (a.team === me.team) {
        this.shape(
          ARROW,
          this.x(a.x),
          this.y(a.z),
          5 * DENSITY,
          a.yaw,
          TEAM_FILL[a.team],
        );
        continue;
      }
      if (!me.alive) this.seen.delete(a.id);
      else if (this.check) {
        if (inSight(game.arena, me, a, view)) this.seen.add(a.id);
        else this.seen.delete(a.id);
      }
      if (
        a.flash > 0 &&
        Math.hypot(a.x - me.x, a.y - me.y, a.z - me.z) <= MAX_HEARING
      )
        this.shots.set(a.id, { x: a.x, z: a.z, team: a.team, at: game.time });
      if (this.seen.has(a.id)) {
        this.shots.delete(a.id);
        this.shape(
          DIAMOND,
          this.x(a.x),
          this.y(a.z),
          5.5 * DENSITY,
          0,
          TEAM_FILL[a.team],
        );
      }
    }
    for (const [id, s] of this.shots) {
      const left = 1 - (game.time - s.at) / SHOT_MARK;
      if (left <= 0 || left > 1) {
        this.shots.delete(id);
        continue;
      }
      ctx.globalAlpha = Math.min(1, left * 2);
      this.shape(
        DIAMOND,
        this.x(s.x),
        this.y(s.z),
        5.5 * DENSITY,
        0,
        TEAM_FILL[s.team],
      );
    }
    ctx.globalAlpha = me.alive ? 1 : 0.4;
    const pad = 6 * DENSITY;
    this.shape(
      ARROW,
      Math.max(pad, Math.min(canvas.width - pad, this.x(me.x))),
      Math.max(pad, Math.min(canvas.height - pad, this.y(me.z))),
      7 * DENSITY,
      me.yaw,
      "#ffffff",
    );
  }
}
const ARROW = [
  [0, -1],
  [0.8, 0.9],
  [0, 0.45],
  [-0.8, 0.9],
];
const DIAMOND = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
const HEXAGON = [0, 1, 2, 3, 4, 5].map((k) => [
  Math.sin((k * Math.PI) / 3),
  -Math.cos((k * Math.PI) / 3),
]);
