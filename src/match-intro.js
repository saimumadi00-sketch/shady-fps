// The match opening: a look over the map, a CNG and a painted truck pulling over to drop your
// squad off and driving on, the enemy squad doing the same, then the camera drops into your eyes. Every frame is a
// pure function of the time left on `match.intro`, so pausing, skipping and online play need no
// extra state. Nothing here touches the simulation.
import { clamp } from "./math.js";
import { loadout } from "./loadouts.js";
import { cng, truck } from "./maps/dhaka-street.js";

const SHOTS = [
  ["map", 1.8],
  ["own", 6.6],
  ["enemy", 3.4],
  ["drop", 1.4],
];
export const DROP_SECONDS = 1.4;
export const INTRO_SECONDS = SHOTS.reduce((sum, [, length]) => sum + length, 0);

// Stage layout in metres: `u` runs along the convoy's direction, `v` from it toward the squad.
const CNG_AT = 3.1,
  TRUCK_AT = -1.3,
  TRUCK_BED = 2.2,
  LINE = 2.7,
  // Seconds until the convoy has pulled over, and until it drives on without the squad.
  STOP = 2.6,
  DEPART = STOP + 1.9,
  // Where the enemy's shot joins their arrival: braking at the kerb.
  ENEMY_FROM = STOP - 0.7,
  // [where each soldier rides, place in the line, seconds after the stop, on the truck].
  RIDERS = [
    [-1.2, 0, 0, true],
    [-2, -1.3, 0.16, true],
    [-2.8, -2.6, 0.32, true],
    [2.9, 1.3, 0.15, false],
    [3.4, 2.6, 0.5, false],
  ],
  HOP = 0.45,
  WALK = 2.1;

const ease = (t) => {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  },
  mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t),
  facing = (dx, dz) => Math.atan2(dx, -dz),
  wrap = (v) => Math.atan2(Math.sin(v), Math.cos(v));
function lookAt([x, y, z], [tx, ty, tz], fov) {
  const flat = Math.hypot(tx - x, tz - z);
  return {
    x,
    y,
    z,
    yaw: facing(tx - x, tz - z),
    pitch: Math.atan2(ty - y, flat),
    fov,
  };
}

// A street prop's boxes about its own centre. Map builders place two copies; keep one of them.
function model(build, twin) {
  const boxes = [];
  build(
    {
      box(x, y, z, w, h, d, color) {
        const b = { x, y, z, w, h, d, color };
        boxes.push(b);
        return b;
      },
    },
    0,
    0,
  );
  const half = boxes.length / 2;
  return (
    twin
      ? boxes.slice(half).map((b) => ({
          ...b,
          x: -b.x,
          z: -b.z,
          angle: b.angle - Math.PI,
        }))
      : boxes.slice(0, half)
  ).filter((b) => !b.hidden);
}

// Outpost has no `bounds`, but its open cells run right up to its walls.
const outside = (arena, x, z) =>
  arena.map
    ? Math.abs(x) > (arena.map.rows[0].length * arena.map.cellSize) / 2 ||
      Math.abs(z) > (arena.map.rows.length * arena.map.cellSize) / 2
    : arena.outside({ x, z });
// Where the camera starts and ends in each squad's shot, as [u, v, height].
const cameraPath = (view, own) =>
  own
    ? [
        [5.6, 3, 0.8],
        [0.9, LINE + view, 1.45],
        [-0.6, LINE + view - 0.5, 1.45],
      ]
    : [
        [-2.4, LINE + view * 0.85, 0.7],
        [1.8, LINE + view * 0.85, 1.1],
      ];
// Awnings, poles and tea kettles are not solid, but a camera inside one sees nothing else.
const unobstructed = (props, at, view) =>
  [true, false].every((own) => {
    const path = cameraPath(view, own);
    return path.slice(1).every((to, i) =>
      [0, 0.25, 0.5, 0.75, 1].every((t) => {
        const [x, y, z] = at(...mix(path[i], to, t).slice(0, 2)).map(
          (v, axis) => (axis === 1 ? mix(path[i], to, t)[2] : v),
        );
        return !props.some(
          (b) =>
            Math.abs(x - b.x) < Math.max(b.w, b.d) / 2 + 0.35 &&
            Math.abs(z - b.z) < Math.max(b.w, b.d) / 2 + 0.35 &&
            Math.abs(y - b.y) < b.h / 2 + 0.3,
        );
      }),
    );
  });

// Whether a rectangle of the stage is on the map and free of solids up to `height`.
const clear = (arena, at, u0, u1, v0, v1, height) => {
  const [x0, , z0] = at(u0, v0),
    [x1, , z1] = at(u1, v1),
    x = (x0 + x1) / 2,
    z = (z0 + z1) / 2,
    w = Math.abs(x1 - x0) / 2 + 0.3,
    d = Math.abs(z1 - z0) / 2 + 0.3;
  return (
    !outside(arena, x0, z0) &&
    !outside(arena, x1, z1) &&
    !arena.solids.some(
      (b) =>
        Math.abs(x - b.x) < b.w / 2 + w &&
        Math.abs(z - b.z) < b.d / 2 + d &&
        b.y + b.h / 2 > 0.02 &&
        b.y - b.h / 2 < height,
    )
  );
};
// Offsets from the spawns to try, nearest first.
const NEARBY = [];
for (let x = -14; x <= 14; x++)
  for (let z = -18; z <= 18; z++) NEARBY.push([x, z]);
NEARBY.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
// Find open ground by a team's spawns for the convoy, its squad and the camera facing them.
// `lane` is how far out in the road the convoy drives before pulling over, `exit` the clear road
// it needs to drive on (0: it stays parked). Grander stages are tried first; null when a map has
// no such place.
export function findStage(arena, team) {
  const spawns = arena.spawns[team],
    cx = spawns.reduce((n, p) => n + p.x, 0) / spawns.length,
    cz = spawns.reduce((n, p) => n + p.z, 0) / spawns.length,
    // Floors, stripes and long walls are judged by the solid checks instead.
    props = arena.boxes.filter(
      (b) =>
        b.h > 0.1 &&
        Math.max(b.w, b.d) < 8 &&
        b.y - b.h / 2 < 1.8 &&
        Math.hypot(b.x - cx, b.z - cz) < 34,
    );
  for (const [travel, view, lane, exit] of [
    [14, 4.4, 1.7, 11],
    [10, 4.4, 1.7, 11],
    [10, 3.4, 1.4, 11],
    [10, 4.4, 1, 0],
    [8, 3.4, 1.2, 0],
    [6, 4.4, 0, 0],
    [5, 3.4, 0, 0],
    [3, 3, 0, 0],
    [1.5, 2.4, 0, 0],
  ]) {
    for (const [gx, gz] of NEARBY)
      for (const [dx, dz] of [
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0],
      ])
        for (const side of [1, -1]) {
          const x = cx + gx,
            z = cz + gz,
            at = (u, v, y = 0) => [
              x + dx * u - dz * side * v,
              y,
              z + dz * u + dx * side * v,
            ];
          if (
            clear(arena, at, -3.4 - travel, 4.5 + exit, -0.8, 0.8, 4) &&
            clear(arena, at, -3.4 - travel, -1.5, -0.8, 0.8 + lane, 4) &&
            clear(arena, at, -3, 6, 1.2, 3.4, 1.8) &&
            clear(arena, at, -2.6, 2.6, 3.4, LINE + view, 1.8) &&
            unobstructed(props, at, view)
          )
            return { at, travel, view, lane, exit };
        }
  }
  return null;
}

export class MatchIntro {
  constructor(arena) {
    this.arena = arena;
    this.stages = [0, 1].map((team) => findStage(arena, team));
    this.vehicles = [1, 0].map((twin) => [
      [CNG_AT, model(cng, 0)],
      [TRUCK_AT, model(truck, twin)],
    ]);
  }
  // What to draw with `left` seconds to go: { shot, camera, actors, boxes }.
  // `still` drops all camera travel and motion, leaving four plain cuts.
  frame(game, left, fov, still = false) {
    const own = game.player.team;
    let t = INTRO_SECONDS - left;
    for (const [shot, length] of SHOTS) {
      if (t >= length && shot !== "drop") {
        t -= length;
        continue;
      }
      if (shot === "map") return this.overview(still ? 0 : t / length);
      if (shot === "drop") return this.drop(game, still ? 1 : t / length, fov);
      const team = shot === "own" ? own : 1 - own;
      return {
        shot,
        team,
        ...this.arrive(
          game,
          team,
          still ? DEPART : shot === "own" ? t : t + ENEMY_FROM,
          shot === "own",
        ),
      };
    }
  }
  // A slow descending arc over the middle of the map.
  overview(t) {
    const { w, d } = this.arena.bounds || { w: 60, d: 50 },
      turn = 0.9 + t * 0.5,
      radius = Math.min(w, d) * 0.46;
    return {
      shot: "map",
      camera: lookAt(
        [Math.sin(turn) * radius, 17 - 4 * ease(t), Math.cos(turn) * radius],
        [0, 1, 0],
        62,
      ),
      actors: [],
      boxes: [],
    };
  }
  // The convoy pulls over, the squad climbs down and forms a line, and the convoy drives on.
  arrive(game, team, t, own) {
    const stage = this.stages[team];
    if (!stage) return { ...this.overview(t / 5), shot: own ? "own" : "enemy" };
    const { at, travel, view, lane, exit } = stage,
      // Braking: fast in, settling at the stop, then away again.
      roll =
        t < DEPART
          ? -travel * (1 - clamp(t / STOP, 0, 1)) ** 2
          : exit && Math.min(exit, 3 * (t - DEPART) ** 2),
      // The way from the lane to the kerb, over the last stretch before the truck's stop.
      kerb = (u) => lane * ease((TRUCK_AT - u) / (travel * 0.55)),
      // Somewhere on a vehicle, `along` metres ahead of its middle, and the way it points.
      on = (parked, along, y = 0) => {
        const u = parked + roll,
          a = at(u - 0.6, kerb(u - 0.6)),
          b = at(u + 0.6, kerb(u + 0.6)),
          length = Math.hypot(b[0] - a[0], b[2] - a[2]),
          fx = (b[0] - a[0]) / length,
          fz = (b[2] - a[2]) / length,
          [x, , z] = at(u, kerb(u));
        return { spot: [x + fx * along, y, z + fz * along], fx, fz };
      },
      squad = game.actors.filter((a) => a.team === team);
    // You ride on the truck and stand in the middle of your own line.
    if (own) squad.sort((a, b) => (b === game.player) - (a === game.player));
    const actors = [],
      put = (a, [x, y, z], yaw, moving, airborne) =>
        actors.push({
          id: a.id,
          team,
          classId: a.classId,
          weapon: a.weapon ?? loadout(a.classId).primary,
          x,
          y,
          z,
          yaw,
          pitch: 0,
          eye: 1.58,
          alive: true,
          moving,
          airborne,
        });
    squad.forEach((a, i) => {
      const [from, slot, wait, riding] = RIDERS[i],
        leave = STOP + wait,
        seat = on(TRUCK_AT, from - TRUCK_AT, TRUCK_BED),
        ahead = facing(seat.fx, seat.fz),
        out = riding ? 1.75 : 0.2,
        landed = leave + (riding ? HOP + 0.1 : 0);
      if (t < leave) {
        if (riding) put(a, seat.spot, ahead, false, false);
        return;
      }
      const [x0, , z0] = at(from, 0),
        [x1, , z1] = at(from, out),
        across = facing(x1 - x0, z1 - z0);
      if (riding && t < leave + HOP) {
        const p = (t - leave) / HOP;
        put(
          a,
          at(from, out * p, TRUCK_BED * (1 - p * p) + 0.5 * p * (1 - p)),
          ahead + wrap(across - ahead) * ease(p * 1.5),
          false,
          true,
        );
        return;
      }
      const walk = Math.hypot(slot - from, LINE - out),
        p = clamp(((t - landed) * WALK) / walk, 0, 1),
        spot = at(from + (slot - from) * p, out + (LINE - out) * p),
        [x2, , z2] = at(slot, LINE),
        heading = facing(x2 - x1, z2 - z1),
        turned = ease((t - landed - walk / WALK + 0.25) / 0.4);
      put(
        a,
        spot,
        heading + wrap(across - heading) * turned,
        p > 0 && p < 1,
        false,
      );
    });

    const boxes = [];
    for (const [u, parts] of this.vehicles[team]) {
      const {
          spot: [x, , z],
          fx,
          fz,
        } = on(u, 0),
        turn = Math.atan2(fz, fx),
        // The engine shakes the body while it drives.
        shake =
          t < STOP || (exit && t > DEPART) ? Math.sin(t * 55 + u) * 0.012 : 0;
      for (const b of parts)
        boxes.push({
          ...b,
          x: x + b.x * fx - b.z * fz,
          y: b.y + shake,
          z: z + b.x * fz + b.z * fx,
          angle: b.angle - turn,
        });
    }

    const path = cameraPath(view, own).map(([u, v, y]) => at(u, v, y)),
      shot = (from, target, fov) => ({
        camera: { ...lookAt(from, target, fov), light: 0.4 },
        actors,
        boxes,
      });
    // A camera squeezed closer sees wider, so the whole line stays in the picture.
    const wide = (fov) =>
      (Math.atan((Math.tan((fov * Math.PI) / 360) * 4.4) / view) * 360) /
      Math.PI;
    // The enemy gets a low pass along their line.
    if (!own) {
      const p = ease((t - ENEMY_FROM) / 3);
      return shot(
        mix(path[0], path[1], p),
        at(-0.6 + 0.8 * p, LINE - 0.8, 1.35),
        wide(58),
      );
    }
    // Beside the road as your convoy pulls up, then round to the front of the line.
    const p = ease((t - STOP + 0.4) / 1.7),
      drift = ease((t - STOP - 1) / 3),
      // Watch the convoy come down the road before it reaches the kerb.
      watch = Math.min(0, roll) * 0.4;
    return shot(
      mix(path[0], mix(path[1], path[2], drift), p),
      mix(at(0.4 + watch, kerb(watch), 1.7), at(0, LINE, 1.2), p),
      wide(56),
    );
  }
  // From over your shoulder at the real spawn into first person.
  drop(game, t, fov) {
    const p = game.player,
      e = ease(t),
      eye = p.y + p.eye,
      behind = [-Math.sin(p.yaw), 0, Math.cos(p.yaw)],
      // Stay clear of a wall at your back.
      room = Math.min(3.4, this.arena.ray([p.x, eye, p.z], behind, 4) - 0.4),
      back = Math.max(0, room) * (1 - e);
    return {
      shot: "drop",
      camera: {
        x: p.x + behind[0] * back,
        y: eye + 0.9 * (1 - e),
        z: p.z + behind[2] * back,
        yaw: p.yaw,
        pitch: p.pitch - 0.22 * (1 - e),
        fov: 60 + (fov - 60) * e,
      },
      // Your own body leaves the frame just before the camera would enter it.
      actors: game.actors
        .filter((a) => a.team === p.team && a.alive && (a !== p || back > 0.75))
        .map((a) => ({ ...a, shield: 0 })),
      boxes: [],
    };
  }
}
