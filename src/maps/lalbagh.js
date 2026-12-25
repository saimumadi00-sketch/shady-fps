// Lalbagh Fort, a Mughal garden in Old Dhaka: see tdm-maps.js for the rules every map follows.
import { enclose, spawnColumns } from "./build.js";
import { green, timber, DARK, twice } from "./dhaka-kit.js";
import { shade, wall, arch } from "./dhaka-buildings.js";
import { forms, skyline } from "./dhaka-skyline.js";

const HALF = Math.PI / 2,
  brick = [0.72, 0.36, 0.26],
  umber = [0.4, 0.19, 0.15],
  stone = [0.93, 0.85, 0.72],
  marble = [1.12, 1.1, 1.02],
  lawn = [0.38, 0.56, 0.26],
  hedge = [0.2, 0.42, 0.2],
  path = [0.76, 0.6, 0.47],
  water = [0.26, 0.55, 0.6],
  bronze = [0.36, 0.4, 0.36],
  flowers = [
    [0.9, 0.3, 0.36],
    [0.96, 0.72, 0.16],
    [0.86, 0.36, 0.66],
  ],
  round = { shape: "cylinder" };

// Pointed merlons along the top of a wall that runs along X or Z.
function merlons(put, x, y, z, length, alongX, step = 1.2) {
  const n = Math.floor(length / step);
  for (let i = 0; i < n; i++) {
    const t = (i - (n - 1) / 2) * step;
    put(
      x + (alongX ? t : 0),
      y + 0.4,
      z + (alongX ? 0 : t),
      0.4,
      0.8,
      0.8,
      brick,
      {
        shape: "gable",
        angle: alongX ? HALF : 0,
      },
    );
  }
}

// The fort's curtain wall: plinth, blind arches between pilasters, cornice and merlons.
function ramparts({ put, arch: niche }) {
  for (const s of [-1, 1])
    for (const [length, alongX, edge, bays] of [
      [56, true, 19, 14],
      [38, false, 28, 9],
    ]) {
      const at = (t, y, out, w, h, d, color) =>
        alongX
          ? put(t, y, s * (edge - out), w, h, d, color)
          : put(s * (edge - out), y, t, d, h, w, color);
      at(0, 0.35, 0, length, 0.7, 0.3, umber);
      at(0, 4.5, 0, length, 0.16, 0.24, stone);
      at(0, 4.95, 0, length, 0.2, 0.36, stone);
      const bay = length / bays;
      for (let i = 0; i <= bays; i++)
        at((i - bays / 2) * bay, 2.5, 0, 0.5, 5, 0.3, shade(brick, 0.85));
      for (let i = 0; i < bays; i++) {
        const t = (i - (bays - 1) / 2) * bay,
          yaw = alongX ? (s > 0 ? Math.PI : 0) : s > 0 ? -HALF : HALF;
        niche(
          alongX ? t : s * edge,
          0.7,
          alongX ? s * edge : t,
          yaw,
          1.9,
          2.8,
          stone,
          i % 3 ? umber : shade(brick, 0.8),
          0.3,
        );
      }
      merlons(
        put,
        alongX ? 0 : s * (edge + 0.5),
        5,
        alongX ? s * (edge + 0.5) : 0,
        length,
        alongX,
        1.6,
      );
    }
}

// The tomb in the middle: four doorways, a cenotaph under a canopy and a bronze dome.
function tomb(a, { put, cupola }) {
  const W = 6,
    D = 5,
    H = 5,
    t = 0.8;
  put(0, 0.01, 0, 15.6, 0.02, 13.6, stone);
  put(0, 0.02, 0, 11.2, 0.02, 9.2, [0.5, 0.42, 0.38]);
  for (let x = -5; x <= 5; x += 2)
    for (let z = -4; z <= 4; z += 2)
      put(x, 0.035, z, 1, 0.02, 1, [0.72, 0.64, 0.54], { angle: Math.PI / 4 });

  // Doorways are 3.6 m wide, so two bots abreast get through.
  twice(a, 0, 0, (set) => {
    for (const s of [-1, 1]) {
      set(-W, H / 2, s * 3.6, t, H, 3.6, stone);
      set(s * 4.1, H / 2, -D, 4.6, H, t, stone);
    }
    set(-W, 4.2, 0, t, 1.6, 3.6, stone);
    set(0, 4.2, -D, 3.6, 1.6, t, stone);
    for (const [yaw, reach, half, wing] of [
      [-HALF, W + t / 2, D, 3.6],
      [Math.PI, D + t / 2, W, 4.1],
    ]) {
      const on = wall(set, yaw, reach);
      for (const s of [-1, 1]) {
        on(s * wing, 0.3, 0.08, 3.2, 0.6, 0.2, umber);
        arch(on, s * wing, 0.9, 0.08, 2, 3, brick);
        arch(on, s * wing, 0.9, 0.11, 1.6, 2.7, umber);
        on(s * 2, 2.5, 0.12, 0.4, 5, 0.2, brick);
        on(s * half, 2.5, 0.12, 0.5, 5, 0.2, brick);
        // Turned bars cut the doorway's corners into an arch.
        on(s * 1.75, 3.35, -0.05, 0.7, 0.7, 0.7, brick, {
          angle: HALF,
          pitch: HALF / 2,
        });
      }
      on(0, 3.6, 0.14, 4.2, 0.3, 0.24, brick);
      on(0, 4.4, 0.1, 2.6, 0.7, 0.16, marble);
      on(0, 4.4, 0.13, 2.2, 0.4, 0.16, green);
    }
  });
  a.box(0, H + 0.15, 0, 13, 0.3, 11, stone);
  put(0, H + 0.36, 0, 13.6, 0.16, 11.6, brick);
  for (const s of [-1, 1]) {
    merlons(put, 0, H + 0.4, s * 5.5, 11, true);
    merlons(put, s * 6.5, H + 0.4, 0, 9, false);
    for (const c of [-1, 1]) {
      put(s * 6.3, 3.2, c * 5.3, 1.3, 6.4, 1.3, stone, round);
      put(s * 6.3, 5.1, c * 5.3, 1.6, 0.3, 1.6, brick, round);
      cupola(s * 6.3, 6.4, c * 5.3, 0.75, bronze, stone);
    }
  }
  put(0, H + 1, 0, 7.4, 1.4, 7.4, stone, round);
  put(0, H + 1.75, 0, 7.8, 0.2, 7.8, brick, round);
  cupola(0, H + 1.8, 0, 3.4, bronze, [0.5, 0.55, 0.46], 4);

  // Cenotaph: tall enough to stop a shot from door to door.
  a.box(0, 1.1, 0, 2.4, 2.2, 1.6, marble).hidden = true;
  put(0, 0.2, 0, 2.4, 0.4, 1.6, marble);
  put(0, 0.75, 0, 2.1, 0.7, 1.3, stone);
  put(0, 1.25, 0, 1.8, 0.4, 1, marble);
  put(0, 1.7, 0, 2.2, 0.9, 1.4, green, { shape: "taper" });
  put(0, 2.16, 0, 1.7, 0.1, 1.05, [0.95, 0.72, 0.2]);
}

function garden(a) {
  // Paths quarter the lawn; a shallow channel runs from each spawn to the tomb.
  for (const x of [-18, -8])
    twice(a, x, 0, (put) => {
      put(0, 0.004, 0, 2.6, 0.02, 34, path, false);
    });
  twice(a, 0, -9, (put) => put(0, 0.012, 0, 46, 0.02, 2.6, path, false));
  twice(a, -15.5, 0, (put, k) => {
    put(0, 0.016, 0, 15.5, 0.03, 4.4, path, false);
    put(0, 0.03, 0, 15, 0.05, 1.7, stone, false);
    put(0, 0.05, 0, 14.6, 0.04, 1.2, water, false);
    for (let i = 0; i < 6; i++)
      if (i !== 2 && i !== 3)
        put(-6 + i * 2.4, 0.2, 0, 0.12, 0.4, 0.12, marble, false, {
          shape: "cone",
        });
    // Fountain basin: chest-high to a crouching player, and low enough to jump.
    put(0.5, 0.4, 0, 3.4, 0.8, 3.4, stone, true, { hidden: true });
    put(0.5, 0.36, 0, 3.4, 0.72, 3.4, k ? stone : shade(stone, 0.96), false);
    put(0.5, 0.74, 0, 3.5, 0.12, 3.5, brick, false);
    put(0.5, 0.8, 0, 2.8, 0.04, 2.8, water, false);
    put(0.5, 1.1, 0, 0.3, 0.7, 0.3, marble, false, { shape: "taper" });
    put(0.5, 1.45, 0, 1.1, 0.16, 1.1, marble, false, round);
    put(0.5, 1.8, 0, 0.3, 0.7, 0.3, [0.75, 0.92, 0.95], false, {
      shape: "cone",
    });
  });

  // Clipped hedges: crouch-high cover with flower beds along the foot.
  for (const [x, z, w, d] of [
    [-12, -5, 6, 0.8],
    [-12, 5, 6, 0.8],
    [-20, -9, 0.8, 4],
    [-20, 10, 0.8, 4],
    [2, -11, 4, 0.8],
  ])
    twice(a, x, z, (put) => {
      put(0, 0.6, 0, w, 1.2, d, hedge, true, { hidden: true });
      put(0, 0.56, 0, w, 1.12, d, hedge, false);
      const long = Math.max(w, d),
        n = Math.round(long / 0.9);
      for (let i = 0; i < n; i++) {
        const t = ((i + 0.5) / n - 0.5) * long,
          x = w > d ? t : 0,
          z = w > d ? 0 : t;
        put(
          x,
          1.08,
          z,
          0.92,
          0.34,
          0.92,
          shade(hedge, i % 2 ? 1.25 : 1.1),
          false,
          {
            shape: "rock",
            angle: i,
          },
        );
        for (const s of [-1, 1])
          put(
            x + (w > d ? 0 : s * 0.6),
            0.12,
            z + (w > d ? s * 0.6 : 0),
            0.36,
            0.26,
            0.36,
            flowers[i % 3],
            false,
            { shape: "rock" },
          );
      }
    });

  // Cypresses: only the trunk stops a shot.
  for (const [x, z] of [
    [-16, -7],
    [-22, 5.4],
    [-10, -15],
    [6, -9],
    [18, -13],
    [-22, -15],
  ])
    twice(a, x, z, (put, k) => {
      put(0, 1.6, 0, 0.5, 3.2, 0.5, timber, true, { shape: "taper" });
      const tint = k ? 1.15 : 1;
      put(0, 4.2, 0, 2, 4.2, 2, shade([0.18, 0.4, 0.22], tint), false, {
        shape: "rock",
      });
      put(0, 6, 0, 1.6, 4, 1.6, shade([0.22, 0.48, 0.25], tint), false, {
        shape: "cone",
      });
    });
}

function ruins(a) {
  // A roofless arcade: slim piers every 4 m, joined by round arches overhead.
  twice(a, -10, -12, (put) => {
    for (let i = 0; i < 5; i++) {
      const x = i * 4 - 8,
        h = i === 4 ? 2.8 : 4.4;
      put(x, h / 2, 0, 0.8, h, 0.8, brick);
      put(x, 0.35, 0, 0.94, 0.7, 0.94, umber, false);
      if (i === 4) continue;
      put(x, 3, 0, 1, 0.2, 1, stone, false);
      if (i === 3) continue;
      put(x + 2, 4.1, 0, 3.3, 0.7, 0.7, brick, false);
      put(x + 2, 4.5, 0, 4.2, 0.16, 0.9, stone, false);
      for (const s of [-1, 1])
        put(x + 2 + s * 1.5, 3.6, 0, 0.8, 0.8, 0.66, brick, false, {
          angle: HALF,
          pitch: HALF / 2,
        });
    }
  });

  // The governor's bath house: a solid block under a low dome.
  twice(a, 11, -12, (put, k) => {
    const color = k ? shade(stone, 0.95) : brick,
      trim = k ? brick : stone,
      w = 6,
      d = 5,
      h = 4.4;
    put(0, h / 2, 0, w, h, d, color);
    put(0, 0.35, 0, w + 0.14, 0.7, d + 0.14, umber, false);
    put(0, h, 0, w + 0.4, 0.24, d + 0.4, trim, false);
    for (const [yaw, reach, bays] of [
      [0, d / 2, 3],
      [Math.PI, d / 2, 3],
      [HALF, w / 2, 2],
      [-HALF, w / 2, 2],
    ]) {
      const on = wall(put, yaw, reach);
      for (let i = 0; i < bays; i++) {
        const x = (i - (bays - 1) / 2) * 1.9;
        arch(on, x, 0.7, 0.08, 1.5, 2.8, trim);
        arch(on, x, 0.7, 0.11, 1.15, 2.55, umber);
      }
      on(0, 3.85, 0.08, 5.2 - (bays === 2 ? 1 : 0), 0.14, 0.1, trim);
    }
    put(0, h + 0.5, 0, 4.2, 0.8, 4.2, trim, false, round);
    put(0, h + 1.7, 0, 3.8, 1.7, 3.8, k ? bronze : stone, false, {
      shape: "dome",
    });
    put(0, h + 2.8, 0, 0.24, 0.8, 0.24, trim, false, { shape: "cone" });
  });

  // Tall broken walls close the long views down the outer lanes.
  for (const [x, z, d] of [
    [16, -7.5, 4],
    [2, -16, 4],
  ])
    twice(a, x, z, (put) => {
      put(0, 1.4, 0, 0.8, 2.8, d, brick);
      put(0, 0.3, 0, 0.96, 0.6, d + 0.16, umber, false);
      // A crumbled top, and a niche on both faces.
      for (const [i, h] of [0.9, 0.5, 0.2].entries())
        put(
          0,
          2.8 + h / 2,
          -d / 2 + 0.6 + i * 1.1,
          0.74,
          h,
          1.1,
          shade(brick, 0.9),
          false,
        );
      for (const s of [-1, 1]) {
        const on = wall(put, s * HALF, 0.4);
        arch(on, 0, 0.7, 0.06, 1.6, 1.9, stone);
        arch(on, 0, 0.7, 0.09, 1.25, 1.7, umber);
      }
    });

  // Fallen masonry.
  for (const [x, z, w, d] of [
    [-5, -15.6, 2.2, 1.2],
    [21, -7, 1.2, 2],
    [-15, -16.6, 1.6, 1.2],
  ])
    twice(a, x, z, (put) => {
      put(0, 0.5, 0, w, 1, d, brick, true, { hidden: true });
      put(0, 0.3, 0, w, 0.6, d, brick, false, { shape: "bevel" });
      put(-0.1, 0.78, 0, w * 0.75, 0.42, d * 0.8, shade(brick, 0.85), false, {
        shape: "bevel",
        angle: 0.12,
      });
      put(w * 0.3, 0.95, 0.1, 0.5, 0.24, 0.4, stone, false, {
        shape: "bevel",
        angle: 0.6,
      });
    });

  // Mughal cannon on a stone bed.
  twice(a, -11, 9, (put) => {
    put(0, 0.55, 0, 3, 1.1, 1.2, bronze, true, { hidden: true });
    for (const x of [-0.8, 0.7]) {
      put(x, 0.25, 0, 0.5, 0.5, 1.2, stone, false);
      put(x, 0.55, 0, 0.36, 0.2, 0.9, brick, false);
    }
    const barrel = (x, l, r, color) =>
      put(x, 0.8, 0, r, l, r, color, false, {
        ...round,
        angle: HALF,
        pitch: HALF,
      });
    barrel(0, 2.8, 0.5, bronze);
    for (const x of [-1.3, -0.5, 0.4, 1.4])
      barrel(x, 0.18, 0.64, shade(bronze, 0.75));
    barrel(1.5, 0.04, 0.36, DARK);
    put(-1.5, 0.8, 0, 0.3, 0.3, 0.3, bronze, false, { shape: "sphere" });
  });
}

// Beyond the walls: the three-storey south gate at one end, the fort's own mosque at the other.
function landmarks({ on, put, arch: opening, cupola }) {
  on(-42, 0, 0, 10, 16, 17, brick);
  on(-42, 16, 0, 10.6, 0.4, 17.6, stone);
  for (const y of [6.4, 11.4]) on(-42, y, 0, 10.3, 0.3, 17.3, stone);
  opening(-36.9, 5.2, 0, HALF, 5, 8, stone, umber, 0.9);
  for (const s of [-1, 1]) {
    for (const y of [6.9, 11.8])
      for (const z of [4.6, 7])
        opening(-36.9, y, s * z, HALF, 1.3, 3, stone, umber, 0.2);
    on(-37.4, 0, s * 8.6, 2.4, 18, 2.4, brick, "cylinder");
    on(-37.4, 15.6, s * 8.6, 2.9, 0.5, 2.9, stone, "cylinder");
    cupola(-37.4, 18, s * 8.6, 1.3, stone, brick);
    on(-43, 0, s * 14, 5, 9, 11, shade(brick, 0.9));
    on(-43, 9, s * 14, 5.4, 0.3, 11.2, stone);
    merlons(put, -40.6, 9.3, s * 14, 10, false, 1.4);
  }
  merlons(put, -37.2, 16.4, 0, 14, false, 1.4);
  for (const z of [-3, 0, 3]) cupola(-41, 16.4, z, z ? 1 : 1.5, stone, brick);

  on(43, 0, 0, 9, 10, 23, stone);
  on(43, 10, 0, 9.5, 0.4, 23.5, brick);
  merlons(put, 38.6, 10.4, 0, 22, false, 1.3);
  for (const z of [-7.2, 0, 7.2]) {
    opening(
      38.4,
      5.4,
      z,
      -HALF,
      z ? 2.6 : 3.4,
      z ? 3.6 : 4.2,
      brick,
      umber,
      0.5,
    );
    on(43, 10.4, z, z ? 5.4 : 6.6, 1.4, z ? 5.4 : 6.6, stone, "cylinder");
    cupola(43, 11.8, z, z ? 2.5 : 3.1, stone, brick, 4);
  }
  for (const s of [-1, 1])
    for (const [z, h] of [
      [11.5, 13.5],
      [3.6, 12],
    ]) {
      on(38.4, 0, s * z, 1.3, h, 1.3, stone, "cylinder");
      on(38.4, h - 1.6, s * z, 1.6, 0.3, 1.6, brick, "cylinder");
      cupola(38.4, h, s * z, 0.75, stone, brick);
    }
}

export const LALBAGH = {
  id: "lalbagh",
  name: "Lalbagh Fort",
  location: "Lalbagh, Puran Dhaka",
  tagline: "Walled garden, domed tomb, broken arcades",
  description:
    "A Mughal garden behind red brick ramparts. Hold the tomb's four doorways, duel across the fountains and hedges, or move under the ruined arcades.",
  summary:
    "a walk-through domed tomb in the middle of a garden of hedges and fountains, with a ruined arcade and a bath house in each outer lane",
  bounds: { w: 56, d: 38 },
  // Clear midday after rain.
  look: { zenith: [0.14, 0.46, 0.8], horizon: [0.84, 0.92, 0.9] },
  // Original geometry in the character of the fort, not a survey.
  build(a) {
    enclose(a, 56, 38, lawn, brick, 5);
    const kit = forms(a);
    ramparts(kit);
    garden(a);
    tomb(a, kit);
    ruins(a);
    spawnColumns(a, 25, [-15, -7.5, 0, 7.5, 15], 33);
    landmarks(kit);
    skyline(a, { west: false, east: false });
  },
};
