// Old Dhaka: see tdm-maps.js for the rules every map follows.
import { letter } from "./bangla-signs.js";
import { enclose, spawnColumns } from "./build.js";
import { cream, pink, signs } from "./dhaka-kit.js";
import { buildings } from "./dhaka-buildings.js";
import { street } from "./dhaka-street.js";
import { skyline } from "./dhaka-skyline.js";

// Dress the boundary wall: painted base, coping, pilasters and faded folk-art panels.
// `south` is false where the map ends at the river instead of a wall.
export function perimeter(a, south = true) {
  const paint = [signs[1], signs[2], pink, signs[3], signs[0]];
  // `put(along, y, width, height, out, color, shape)` places one piece on the wall face.
  // `right` is 1 where `along` runs to a reader's right, else -1.
  const run = (length, step, right, put) => {
    put(0, 0.5, length, 1, 0.06, [0.42, 0.3, 0.28]);
    put(0, 1.04, length, 0.08, 0.1, cream);
    put(0, 4.9, length, 0.24, 0.2, cream);
    const bays = Math.round(length / step),
      bay = length / bays;
    for (let i = 0; i <= bays; i++)
      put(-length / 2 + i * bay, 2.5, 0.5, 5, 0.14, [0.72, 0.6, 0.48]);
    for (let i = 0; i < bays; i++) {
      const along = -length / 2 + (i + 0.5) * bay,
        color = paint[i % paint.length].map((v) => 0.55 * v + 0.28);
      put(along, 2.9, bay - 1.5, 2.3, 0.05, color);
      if (i % 4 === 1) {
        letter(
          i === 1 ? "bangladesh" : "newYear",
          0,
          2.9,
          bay - 2.3,
          1.1,
          (x, y, w, h) => put(along + right * x, y, w, h, 0.09, cream),
        );
        continue;
      }
      put(along, 2.9, 1.3, 1.3, 0.09, cream, "cylinder");
      put(
        along,
        2.9,
        0.75,
        0.75,
        0.13,
        paint[(i + 2) % paint.length],
        "cylinder",
      );
    }
  };
  for (const s of [-1, 1]) {
    if (s < 0 || south)
      run(56, 7, -s, (side, y, w, h, out, color, shape = "box") => {
        const flat = shape === "cylinder";
        Object.assign(
          a.box(
            side,
            y,
            s * (19 - out / 2),
            w,
            flat ? out : h,
            flat ? h : out,
            color,
            false,
          ),
          { shape, pitch: flat ? Math.PI / 2 : 0 },
        );
      });
    run(38, 6.4, s, (side, y, w, h, out, color, shape = "box") => {
      const flat = shape === "cylinder";
      Object.assign(
        a.box(
          s * (28 - out / 2),
          y,
          side,
          w,
          flat ? out : h,
          flat ? h : out,
          color,
          false,
        ),
        { shape, angle: Math.PI / 2, pitch: flat ? Math.PI / 2 : 0 },
      );
    });
  }
}

export const DHAKA = {
  id: "dhaka",
  name: "Old Dhaka",
  location: "Shankhari Bazar, Puran Dhaka",
  tagline: "One bazaar street, six galis, two courtyards",
  description:
    "Puran Dhaka's crowded lanes. Fight down the bazaar between rickshaws and tea stalls, or slip through the galis and courtyard houses to flank.",
  summary:
    "a wide bazaar street through the middle with a back lane on each side, joined by narrow galis and two walk-through courtyard houses",
  bounds: { w: 56, d: 38 },
  // Late-afternoon light and clean colour for this map's low-poly art (see Renderer).
  look: { zenith: [0.25, 0.55, 0.78], horizon: [0.98, 0.84, 0.66] },
  // Original geometry in the character of the streets around Shankhari Bazar, not a survey.
  build(a) {
    enclose(a, 56, 38, [0.44, 0.42, 0.39], [0.6, 0.5, 0.42], 5);
    a.box(0, 0.004, 0, 42, 0.02, 7, [0.36, 0.35, 0.34], false);

    perimeter(a);
    buildings(a);
    street(a);
    spawnColumns(a, 25, [-15, -7.5, 0, 7.5, 15], 33);

    skyline(a);
  },
};
