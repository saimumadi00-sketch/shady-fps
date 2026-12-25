// Sadarghat, Dhaka's river launch terminal: see tdm-maps.js for the rules every map follows.
import { letter } from "./bangla-signs.js";
import { enclose, spawnColumns } from "./build.js";
import { perimeter } from "./dhaka.js";
import {
  plaster,
  signs,
  green,
  cream,
  timber,
  glass,
  DARK,
  twice,
} from "./dhaka-kit.js";
import { shade, wall, disc, arch, openWindow } from "./dhaka-buildings.js";
import {
  bar,
  cng,
  crate,
  hang,
  rickshaw,
  sacks,
  strip,
  teaStall,
  truck,
} from "./dhaka-street.js";
import { forms, skyline } from "./dhaka-skyline.js";

const [scarlet, , yellow, blue] = signs,
  HALF = Math.PI / 2,
  white = [1.1, 1.12, 1.1],
  steel = [0.5, 0.55, 0.57],
  tin = [0.3, 0.5, 0.56],
  river = [0.22, 0.42, 0.45],
  ripple = [0.36, 0.56, 0.57],
  round = { shape: "cylinder" };

// The covered waiting shed down the middle: only its columns, kiosk and seats are solid.
function shed(a, put) {
  for (const x of [-12, -4])
    for (const z of [-4, 4])
      twice(a, x, z, (set) => {
        set(0, 2.2, 0, 0.5, 4.4, 0.5, white);
        set(0, 0.5, 0, 0.62, 1, 0.62, blue, false);
        set(0, 4.2, 0, 0.9, 0.24, 0.9, steel, false);
      });
  put(0, 0.01, 0, 27, 0.02, 10.4, [0.6, 0.57, 0.5]);
  for (const s of [-1, 1]) {
    put(0, 0.02, s * 5, 27, 0.02, 0.24, yellow);
    // Two tin slopes with a gap at the ridge for daylight.
    put(0, 5.1, s * 3, 28, 0.12, 5.3, tin, { pitch: s * 0.24 });
    put(0, 4.42, s * 5.55, 28, 0.36, 0.1, scarlet);
    put(0, 4.5, s * 4, 27, 0.26, 0.2, steel);
    for (let x = -13; x <= 13; x += 2)
      put(x, 5.2, s * 3, 0.1, 0.1, 5.3, white, { pitch: s * 0.24 });
  }
  for (const x of [-12, -4, 4, 12]) {
    put(x, 4.5, 0, 0.2, 0.26, 8, steel);
    put(x, 5.1, 0, 0.16, 1.2, 0.16, steel);
  }

  // Ticket kiosk with a hatch on each long side.
  a.box(0, 1.3, 0, 3.6, 2.6, 2.6, green);
  put(0, 0.3, 0, 3.7, 0.6, 2.7, shade(green, 0.6));
  put(0, 2.68, 0, 4, 0.18, 3, cream);
  for (const s of [-1, 1]) {
    for (const x of [-0.85, 0.85]) {
      put(x, 1.55, s * 1.3, 1.1, 0.9, 0.1, cream);
      put(x, 1.55, s * 1.33, 0.9, 0.7, 0.1, glass);
    }
    put(0, 1.04, s * 1.42, 3.2, 0.08, 0.3, cream);
    put(0, 2.28, s * 1.33, 3.2, 0.36, 0.1, scarlet);
    put(0, 2.28, s * 1.36, 2.2, 0.12, 0.1, cream);
    put(s * 1.81, 1.6, 0, 0.06, 0.9, 1.4, yellow);
  }

  // Back-to-back seats in the terminal's bright moulded plastic.
  twice(a, -8, -2, (set, k) => {
    set(0, 0.45, 0, 3, 0.9, 0.8, steel, true, { hidden: true });
    set(0, 0.3, 0, 2.9, 0.08, 0.3, steel, false);
    for (let i = 0; i < 5; i++) {
      const x = -1.2 + i * 0.6,
        color = [k ? scarlet : blue, yellow][i % 2];
      set(x, 0.44, 0, 0.52, 0.08, 0.8, color, false);
      set(x, 0.68, 0, 0.52, 0.44, 0.1, color, false);
    }
    for (const x of [-1.2, 1.2]) set(x, 0.2, 0, 0.1, 0.4, 0.7, steel, false);
  });
  sacks(a, -8, 1.4, 1.6, 1, 1.1);
}

// Two footprints a side. North (k = 0) they are terminal offices, south they are stacks of
// shipping containers on the quay.
function blocks(a) {
  for (const [i, [x, z, w, d]] of [
    [-12, -11.5, 9, 4],
    [6, -12, 6, 5],
  ].entries())
    twice(a, x, z, (put, k) => {
      const h = 5.4;
      put(0, h / 2, 0, w, h, d, plaster[i ? 3 : 0], true, { hidden: !!k });
      if (k) return containers(put, w, h, d, i);
      const color = plaster[i ? 3 : 0];
      put(0, 0.4, 0, w + 0.1, 0.8, d + 0.1, shade(color, 0.6), false);
      put(0, 3, 0, w + 0.14, 0.16, d + 0.14, cream, false);
      put(0, h + 0.06, 0, w + 0.4, 0.2, d + 0.4, cream, false);
      put(0, h + 0.4, 0, w + 0.1, 0.5, d + 0.1, color, false);
      const n = Math.round(w / 2.6);
      for (const [yaw, main] of [
        [0, true],
        [Math.PI, false],
      ]) {
        const on = wall(put, yaw, d / 2);
        for (let j = 0; j < n; j++) {
          const at = (j - (n - 1) / 2) * (w / n);
          openWindow(on, at, 3.4, 1.5, j % 2, main ? green : timber);
          if (main || j % 2) {
            arch(on, at, 0, 0.1, 1.5, 2.6, cream);
            arch(on, at, 0, 0.13, 1.2, 2.42, j % 2 ? timber : glass);
          }
        }
        if (!main) continue;
        on(0, 2.86, 0.3, w - 0.4, 0.5, 0.12, i ? blue : scarlet);
        on(0.3, 2.86, 0.34, w - 2.4, 0.16, 0.1, cream);
        disc(on, 0.8 - w / 2, 2.86, 0.35, 0.36, 0.1, yellow);
      }
      for (const s of [-1, 1])
        openWindow(wall(put, s * HALF, w / 2), 0, 3.4, 1.5, false, green);
      put(w / 4, h + 1.3, 0, 1.4, 1.3, 1.4, DARK, false, round);
      put(w / 4, h + 2.1, 0, 1.4, 0.4, 1.4, DARK, false, { shape: "cone" });
    });
}
function containers(put, w, h, d, seed) {
  const paint = [scarlet, blue, green, [0.86, 0.45, 0.14], tin];
  for (let level = 0; level < 2; level++)
    for (const [j, s] of [-1, 1].entries()) {
      const color = paint[(seed * 2 + level * 3 + j) % paint.length],
        y = (level + 0.5) * (h / 2),
        z = (s * d) / 4;
      put(0, y, z, w, h / 2 - 0.06, d / 2 - 0.05, color, false);
      // Pressed ribs on the outer face, then doors with lock rods on both ends.
      for (let i = 0; i < w; i++)
        put(
          i - (w - 1) / 2,
          y,
          z + s * (d / 4),
          0.4,
          h / 2 - 0.5,
          0.06,
          shade(color, 0.75),
          false,
        );
      for (const e of [-1, 1]) {
        put(e * (w / 2), y, z, 0.05, h / 2 - 0.3, 0.06, DARK, false);
        for (const t of [-1, 1])
          put(
            e * (w / 2 + 0.02),
            y,
            z + (t * d) / 10,
            0.06,
            h / 2 - 0.3,
            0.06,
            steel,
            false,
            round,
          );
      }
    }
  put(0, h / 2, 0, w - 0.1, h - 0.1, 0.1, DARK, false);
}

function cargo(a) {
  // A wooden boat hauled out on the quay; its northern twin is a row of sacks.
  twice(a, -3.5, -7, (put, k) => {
    const w = 5,
      h = 1.1;
    put(0, h / 2, 0, w, h, 1.5, timber, true, { hidden: true });
    if (!k) {
      put(0, 0.12, 0, w, 0.2, 1.5, timber, false);
      for (let i = 0; i < 6; i++)
        for (const s of [-1, 1])
          for (const y of [0.45, 0.88])
            put(
              (i - 2.5) * 0.83,
              y,
              s * 0.37,
              0.84,
              0.46,
              0.76,
              shade([0.72, 0.6, 0.4], (i + (y > 0.5)) % 2 ? 1 : 0.85),
              false,
              { shape: "bevel" },
            );
      return;
    }
    const hull = [0.2, 0.16, 0.14];
    put(0, 0.5, 0, 3.4, 0.7, 1.3, hull, false, { shape: "bevel" });
    for (const s of [-1, 1]) {
      // Ends sweep up; painted eyes and a red gunwale.
      bar(put, [s * 1.5, 0.45, 0], [s * 2.7, 1.12, 0], 1, 0.5, hull, "bevel");
      bar(put, [s * 1.6, 0.82, 0], [s * 2.72, 1.38, 0], 0.7, 0.08, scarlet);
      put(0, 0.88, s * 0.62, 3.4, 0.1, 0.12, scarlet, false);
      put(1.3, 0.62, s * 0.66, 0.26, 0.05, 0.26, cream, false, {
        ...round,
        pitch: HALF,
      });
      put(s * 1.1, 0.1, 0, 0.3, 0.2, 1.4, timber, false);
    }
    // Woven hood amidships.
    put(-0.2, 1.05, 0, 1.9, 0.75, 1.3, [0.72, 0.58, 0.34], false, {
      shape: "dome",
    });
  });
  // Tall crates break the long view along each back lane.
  twice(a, -2, -16.5, (put, k) => {
    put(0, 1.2, 0, 2.4, 2.4, 3, timber, true, { hidden: true });
    for (const y of [0.6, 1.8]) {
      put(0, y, 0, 2.3, 1.14, 2.9, [0.62, 0.45, 0.28], false);
      for (const s of [-1, 1]) {
        put(0, y, s * 1.44, 2.4, 0.18, 0.1, timber, false);
        put(s * 1.15, y, 0, 0.1, 0.18, 2.96, timber, false);
        for (const t of [-1, 1])
          put(t * 1.13, y, s * 1.43, 0.16, 1.18, 0.14, timber, false);
      }
    }
    put(0, 2.42, 0, 2.5, 0.08, 1.6, k ? blue : green, false);
  });
  crate(a, -12, -8.2, 1.2);
  crate(a, 14.5, -16.5, 1.6);
  sacks(a, -20.5, -13, 1.2, 1.1, 1.8);
  truck(a, 11, -7);
  teaStall(a, -19, -4);
  cng(a, 19, -7.5);
  rickshaw(a, 17.5, -1.8);
  rickshaw(a, -8, -16.8);

  for (const x of [-21, -6.5, 9])
    twice(a, x, -5.8, (put) => {
      put(0, 3, 0, 0.2, 6, 0.2, steel, true, round);
      put(0, 5.9, 0, 0.14, 0.14, 1.8, steel, false);
      for (const s of [-1, 1])
        put(0, 5.8, s * 0.9, 0.36, 0.16, 0.6, cream, false);
    });
}

// The south side is open to the river: a parapet to jump, shallows beyond it, moored launches
// and the far bank. Everything solid past the parapet is outside the map (see Arena.outside).
function quay(a, { put, on }) {
  const solid = (...at) =>
    Object.assign(a.box(...at, white), { edge: true, hidden: true });
  // Paving joints, and hatching that keeps the water's edge clear.
  for (let x = -22; x <= 22; x += 4)
    for (const s of [-1, 1])
      put(x, 0.006, s * 12.1, 0.07, 0.02, 13.6, [0.43, 0.41, 0.38]);
  for (const z of [-15, -9, 9, 15])
    put(0, 0.006, z, 46, 0.02, 0.07, [0.43, 0.41, 0.38]);
  for (let x = -22; x <= 22; x += 1.5)
    put(x, 0.012, 18.2, 0.24, 0.02, 1.3, yellow, { angle: 0.7 });
  a.box(0, 0.4, 19.3, 57, 0.8, 0.5, [0.72, 0.7, 0.62]).edge = true;
  put(0, 0.8, 19.3, 57, 0.12, 0.7, cream);
  // A landing at the parapet's foot, then a slope down into knee-deep water.
  put(0, -0.2, 19.7, 57, 0.4, 1.4, [0.55, 0.52, 0.46]);
  a.ground = (x, z) => -Math.min(0.6, Math.max(0, z - 20.4) * 0.5);
  // Quay walls close both ends of the shallows.
  for (const s of [-1, 1])
    a.box(s * 28.5, 0.9, 21.25, 1, 3, 4.5, [0.62, 0.54, 0.45]).edge = true;
  for (let x = -26; x <= 26; x += 4) {
    put(x, 0.4, 19.02, 1.6, 0.4, 0.08, x % 8 ? yellow : DARK);
    on(x + 2, 0, 19.95, 0.4, 0.5, 0.4, DARK, "cylinder");
    on(x + 2, 0.5, 19.95, 0.56, 0.16, 0.56, DARK, "cylinder");
  }
  // Ends at the far bank, where the skyline's towers begin.
  put(0, -0.3, 27.5, 150, 0.4, 15.5, river);
  for (let i = 0; i < 26; i++)
    put(
      -58 + ((i * 37) % 117),
      -0.08,
      21 + ((i * 11) % 14),
      3 + (i % 4),
      0.04,
      0.18,
      ripple,
    );

  // A launch: hull, stacked open decks with painted rails, then bridge and funnel.
  const launch = (x, z, length, decks, trim, name) => {
    const deep = 8;
    put(x, 0.7, z, length, 2, deep, white);
    put(x, 0.1, z, length + 0.1, 0.9, deep + 0.1, scarlet);
    for (const s of [-1, 1]) {
      const end = x + (s * length) / 2;
      put(end, 0.7, z, 7, 2, deep, white, round);
      put(end, 0.1, z, 7.1, 0.9, deep + 0.1, scarlet, round);
    }
    for (let k = 0; k < decks; k++) {
      const y = 1.7 + k * 2.6,
        l = length + 3 - k * 1.6,
        front = z - deep / 2;
      put(x, y + 1.3, z + 0.4, l - 1.6, 2.5, deep - 2.4, shade(cream, 0.92));
      put(x, y + 1.45, front + 1.56, l - 3, 1, 0.1, glass);
      put(x, y + 2.55, z, l + 0.4, 0.16, deep + 0.4, white);
      put(x, y + 0.45, front, l, 0.7, 0.08, k % 2 ? white : trim);
      put(x, y + 0.86, front, l, 0.1, 0.16, k % 2 ? trim : white);
      const posts = Math.round(l / 3);
      for (let i = 0; i <= posts; i++)
        on(x + (i / posts - 0.5) * (l - 0.2), y, front, 0.14, 2.5, 0.14, white);
      for (let i = 0; i < posts; i++)
        put(
          x + ((i + 0.5) / posts - 0.5) * l,
          y + 1.45,
          front + 1.52,
          0.7,
          1.02,
          0.1,
          shade(cream, 0.92),
        );
      for (const s of [-1, 1])
        put(x + (s * l) / 2, y + 0.5, z, 0.08, 0.8, deep, white);
    }
    const top = 1.7 + decks * 2.6;
    solid(x, top / 2 - 0.5, z, length + 7, top + 1, deep);
    on(x - length * 0.36, top, z, 4, 2.2, 5, white);
    put(x - length * 0.36, top + 1.3, z, 4.1, 0.8, 5.1, glass);
    on(x - length * 0.36, top + 2.2, z, 4.6, 0.2, 5.6, trim);
    on(x + length * 0.2, top, z, 2, 2.6, 2, trim, "cylinder");
    on(x + length * 0.2, top + 1.7, z, 2.1, 0.5, 2.1, white, "cylinder");
    on(x + length * 0.2, top + 2.6, z, 2.1, 0.4, 2.1, DARK, "cylinder");
    on(x - length * 0.36, top + 2.4, z, 0.12, 3, 0.12, steel);
    // Name board along the top deck and lifebuoys on the rail.
    put(x + 1, top + 0.5, z - 3.9, length * 0.45, 0.9, 0.12, trim);
    letter(name, 0, top + 0.5, length * 0.4, 0.66, (dx, y, w, h) =>
      put(x + 1 - dx, y, z - 3.96, w, h, 0.1, white),
    );
    for (let i = -2; i <= 2; i++)
      put(x + i * length * 0.17, 2.2, z - 4.06, 0.8, 0.1, 0.8, scarlet, {
        ...round,
        pitch: HALF,
      });
    // Gangway down to the quay.
    put(x + 3, 1.35, z - 5.2, 1.4, 0.12, 3.2, timber, { pitch: 0.12 });
  };
  launch(-15, 26.5, 20, 3, blue, "padma");
  launch(15, 27, 19, 2, green, "sadarghat");
  launch(38, 31, 14, 2, scarlet, "dhaka");

  // Row boats crossing in the gap between the launches; the first one closes it.
  solid(0.5, 0.25, 27, 4.4, 1.9, 1.1);
  for (const [x, z, color] of [
    [0.5, 27, scarlet],
    [-1.5, 30.5, yellow],
    [2, 34, blue],
  ]) {
    put(x, 0.15, z, 4.4, 0.6, 1.1, [0.24, 0.18, 0.15], { shape: "bevel" });
    put(x, 0.75, z, 1.8, 0.8, 1.1, color, { shape: "dome" });
    for (const s of [-1, 1])
      put(x + s * 2.3, 0.45, z, 1.4, 0.24, 0.6, timber, { pitch: 0 });
  }
}

export const SADARGHAT = {
  id: "sadarghat",
  name: "Sadarghat",
  location: "Buriganga riverfront, Dhaka",
  tagline: "Launch terminal, open quay, cargo stacks",
  description:
    "The river port on the Buriganga. Push through the waiting shed, work the cargo on the quay under the moored launches, or cut behind the terminal offices.",
  summary:
    "an open waiting shed with a ticket kiosk through the middle, terminal offices to the north and container stacks along the river quay to the south",
  bounds: { w: 56, d: 38 },
  // Hazy morning on the water.
  look: { zenith: [0.3, 0.56, 0.72], horizon: [1, 0.87, 0.7] },
  // Original geometry in the character of the terminal, not a survey.
  build(a) {
    enclose(a, 56, 38, [0.5, 0.48, 0.44], [0.62, 0.54, 0.45], 5);
    // No wall on the river side: quay() closes it with a parapet low enough to jump.
    const wall = a.solids.find((b) => b.edge && b.z > 0);
    a.boxes.splice(a.boxes.indexOf(wall), 1);
    a.solids.splice(a.solids.indexOf(wall), 1);
    const kit = forms(a);
    perimeter(a, false);
    shed(a, kit.put);
    blocks(a);
    cargo(a);
    spawnColumns(a, 25, [-15, -7.5, 0, 7.5, 15], 33);
    // Signal flags over the open ground at both ends of the shed.
    for (const x of [-17, -21])
      twice(a, x, 0, (put) => {
        const rope = hang([0, 5.7, -5.8], [0, 5.7, 5.8], 0.7, 8);
        strip(put, rope, 0.025, 0.025, cream);
        for (let i = 1; i < 8; i++)
          put(
            0,
            rope[i][1] - 0.24,
            rope[i][2],
            0.03,
            0.44,
            0.6,
            [scarlet, yellow, blue, white][i % 4],
            false,
          );
      });
    quay(a, kit);
    // Ahsan Manzil really does stand a little way along the same bank.
    skyline(a, { east: false, sides: [-1] });
  },
};
