// What Old Dhaka shows beyond its walls. Decoration only: nothing here may be solid. The walls
// hide everything below about 6 m, so detail starts there.
import {
  plaster,
  signs,
  green,
  pink,
  cream,
  timber,
  glass,
} from "./dhaka-kit.js";

const { PI, sin, cos } = Math,
  // Scale a colour. Fronts that face away from the sun need tints above 1 to read as bright.
  tone = (c, k) => c.map((v) => v * k),
  // Blend toward the haze.
  pale = (c, k) => c.map((v, i) => v + ([0.72, 0.77, 0.8][i] - v) * k),
  rose = tone(pink, 1.4),
  wine = tone(pink, 0.38),
  blush = tone(pale(pink, 0.25), 1.5),
  white = tone(cream, 1.35),
  marble = [1.2, 1.22, 1.16],
  jade = [0.1, 0.62, 0.4],
  gold = [1.2, 0.86, 0.3],
  leaf = [0.3, 0.52, 0.22],
  palmLeaf = [0.24, 0.5, 0.26],
  EAST = PI / 2,
  WEST = -PI / 2;

// Shapes for scenery, shared by the Dhaka maps: nothing they add is solid.
export function forms(a) {
  // One shape by its centre; `look` may set shape, angle and pitch.
  const put = (x, y, z, w, h, d, color, look) =>
    Object.assign(a.box(x, y, z, w, h, d, color, false), look);
  // One upright shape by the height of its base.
  const on = (x, y, z, w, h, d, color, shape = "box", angle = 0) =>
    put(x, y + h / 2, z, w, h, d, color, { shape, angle });
  // A round-headed opening with its sill at y, facing `yaw`; `tip` adds a pointed crown.
  const arch = (x, y, z, yaw, w, h, frame, fill, tip = 0) => {
    const spring = h - w / 2;
    for (const [grow, depth, color] of [
      [0.5, 0.12, frame],
      [0, 0.24, fill],
    ]) {
      const wide = w + grow;
      on(x, y, z, wide, spring, depth, color, "box", yaw);
      put(x, y + spring, z, wide, depth, wide, color, {
        shape: "cylinder",
        angle: yaw,
        pitch: PI / 2,
      });
      if (tip)
        on(
          x,
          y + spring + wide * 0.4,
          z,
          depth,
          tip + grow / 2,
          wide * 0.7,
          color,
          "gable",
          yaw - PI / 2,
        );
    }
  };
  // Dome on a collar with a pointed crown and a gold finial. Thin dome slabs make the ribs.
  const cupola = (x, y, z, r, color, trim, ribs = 0) => {
    const h = r * 1.15,
      top = y + r * 0.2 + h;
    on(x, y, z, r * 2.25, r * 0.2, r * 2.25, trim, "cylinder");
    on(x, y + r * 0.2, z, r * 2, h, r * 2, color, "dome");
    for (let i = 0; i < ribs; i++)
      on(
        x,
        y + r * 0.2,
        z,
        r * 2.24,
        h * 1.03,
        r * 0.09,
        trim,
        "dome",
        PI / 8 + (i * PI) / ribs,
      );
    on(x, top - r * 0.16, z, r * 0.8, r * 0.45, r * 0.8, trim, "cone");
    on(x, top + r * 0.16, z, r * 0.24, r * 0.24, r * 0.24, gold, "sphere");
    on(x, top + r * 0.3, z, r * 0.12, r * 0.5, r * 0.12, gold, "cone");
    return top + r * 0.8;
  };
  // Horns up, seen from the street: two short arms flare out, two tips close back in.
  const crescent = (x, y, z, r) => {
    for (const s of [-1, 1]) {
      put(x, y + r * 0.17, z + s * r * 0.4, 0.14, r * 0.95, r * 0.28, gold, {
        pitch: s * 1.2,
      });
      put(x, y + r * 0.66, z + s * r * 0.63, 0.12, r * 0.85, r * 0.18, gold, {
        pitch: s * -0.45,
      });
    }
  };
  // Cream rail on short posts along Z.
  const balustrade = (x, y, z, length, step) => {
    on(x, y + 0.75, z, 0.4, 0.2, length, white);
    const n = Math.round(length / step);
    for (let i = 0; i <= n; i++)
      on(x, y, z + (i / n - 0.5) * (length - 0.4), 0.3, 0.76, 0.3, white);
  };

  const tree = (x, z, h, r, k = 1) => {
    const color = tone(leaf, k);
    on(x, 0, z, 0.7, h, 0.7, timber, "taper");
    on(x, h - r * 0.7, z, r * 2, r * 1.5, r * 2, color, "rock", x);
    on(
      x + r * 0.2,
      h - r * 0.9,
      z + r * 0.85,
      r * 1.4,
      r * 1.1,
      r * 1.4,
      tone(color, 0.85),
      "rock",
      z,
    );
    on(
      x - r * 0.1,
      h - r * 0.6,
      z - r * 0.8,
      r * 1.3,
      r * 1.2,
      r * 1.3,
      tone(color, 1.18),
      "rock",
      x + z,
    );
  };
  const palm = (x, z, h) => {
    on(x, 0, z, 0.6, h, 0.6, tone(timber, 1.4), "taper");
    on(x, h - 0.35, z, 0.8, 0.7, 0.8, timber, "sphere");
    // Each frond is a flattened cone laid outward; every other one droops lower.
    for (let i = 0; i < 7; i++) {
      const yaw = (i / 7) * PI * 2 + x,
        pitch = i % 2 ? 1.2 : 1.8,
        reach = 1.5;
      put(
        x + sin(yaw) * sin(pitch) * reach,
        h + cos(pitch) * reach,
        z + cos(yaw) * sin(pitch) * reach,
        0.85,
        reach * 2,
        0.12,
        tone(palmLeaf, i % 2 ? 1.25 : 0.9),
        { shape: "cone", angle: yaw, pitch },
      );
    }
  };
  return { put, on, arch, cupola, crescent, balustrade, tree, palm };
}

// `sides` lists which of the north (-1) and south (1) edges get apartment blocks.
export function skyline(a, { west = true, east = true, sides = [-1, 1] } = {}) {
  const { put, on, arch, cupola, crescent, balustrade, tree, palm } = forms(a);
  if (west) palace();
  if (east) mosque();
  for (const s of sides) blocks(s);
  horizon();
  gardens();
  sky();

  // Ahsan Manzil, the pink palace on the river.
  function palace() {
    on(-43, 0, 0, 9, 11.6, 39, rose);
    on(-42, 0, 0, 10.4, 14, 12, blush);
    for (const [y, h, out] of [
      [11.2, 0.3, 0.3],
      [11.5, 0.3, 0.7],
    ])
      on(-43, y, 0, 9 + out, h, 39 + out, white);
    on(-42, 13.3, 0, 10.7, 0.35, 12.3, white);
    on(-42, 13.65, 0, 11.2, 0.4, 12.8, white);
    for (const s of [-1, 1]) {
      balustrade(-38.6, 11.8, s * 12.2, 11, 2.2);
      for (let i = 0; i < 4; i++) {
        const z = s * (7.9 + i * 2.8);
        arch(-38.5, 6.65, z, EAST, 1.5, 3.6, white, wine);
        on(-38.45, 6.65, z + s * 1.4, 0.3, 4.55, 0.35, blush);
      }
      // Corner turrets: octagonal, each under its own small dome.
      on(-39.2, 0, s * 19, 3.4, 13, 3.4, blush, "cylinder");
      on(-39.2, 11.2, s * 19, 3.9, 0.6, 3.9, white, "cylinder");
      arch(-37.5, 7.2, s * 19, EAST, 0.8, 3, white, wine);
      cupola(-39.2, 13, s * 19, 1.75, rose, white);
      on(-37.4, 0, s * 5.9, 1.7, 15, 1.7, rose, "cylinder");
      cupola(-37.4, 15, s * 5.9, 0.95, blush, white);
    }
    for (const z of [-3.3, 0, 3.3])
      arch(-36.8, 6.68, z, EAST, 2, z ? 5.2 : 5.8, white, wine);
    for (const z of [-1.65, 1.65]) on(-36.75, 6.68, z, 0.3, 6.62, 0.4, white);
    balustrade(-37, 14.05, 0, 9.6, 1.6);
    // Drum with a window on each flat the street can see.
    on(-42, 14, 0, 9, 0.7, 9, white, "cylinder");
    on(-42, 14.7, 0, 7.6, 2.3, 7.6, blush, "cylinder");
    for (const t of [-1, 0, 1]) {
      const yaw = EAST + (t * PI) / 4;
      arch(
        -42 + sin(yaw) * 3.8,
        14.9,
        cos(yaw) * 3.8,
        yaw,
        1.1,
        1.8,
        white,
        wine,
      );
    }
    cupola(-42, 17, 0, 3.9, rose, white, 4);
  }

  function mosque() {
    on(43.5, 0, 0, 9, 10, 27, marble);
    on(43.5, 9.6, 0, 9.5, 0.5, 27.5, jade);
    for (let i = 0; i < 8; i++)
      for (const s of [-1, 1])
        on(38.95, 10.1, s * (4.6 + i * 1.2), 0.4, 0.8, 0.7, marble, "gable", 0);
    // The portal stands proud of the prayer hall.
    on(42.5, 0, 0, 10, 12, 7.6, marble);
    on(42.5, 12, 0, 10.5, 0.5, 8.1, jade);
    arch(37.5, 6, 0, WEST, 3.6, 4.6, jade, glass, 0.8);
    for (const s of [-1, 1]) {
      on(37.6, 0, s * 3.5, 0.9, 13.4, 0.9, marble, "cylinder");
      on(37.6, 13.4, s * 3.5, 1.1, 1.2, 1.1, jade, "cone");
      for (const z of [5.4, 11.4])
        arch(39, 6.5, s * z, WEST, 1.5, 2.5, jade, glass, 0.3);
      on(43.5, 10, s * 8, 4.6, 0.9, 4.6, marble, "cylinder");
      crescent(43.5, cupola(43.5, 10.9, s * 8, 2.2, marble, jade), s * 8, 0.6);
      // Minaret: two octagonal shafts, each ending in a balcony, then a lantern.
      const z = s * 8.4,
        shaft = (y, w, h, color, shape = "cylinder") =>
          on(38, y, z, w, h, w, color, shape);
      shaft(0, 2, 13.4, marble);
      shaft(12.8, 2.5, 0.6, jade);
      shaft(13.4, 3, 0.7, marble);
      shaft(14.1, 1.5, 4, marble);
      shaft(17.6, 1.9, 0.5, jade);
      shaft(18.1, 2.3, 0.55, marble);
      shaft(18.65, 1.05, 1.5, marble);
      crescent(38, cupola(38, 20.1, z, 0.85, jade, marble), z, 0.5);
    }
    on(43.5, 12, 0, 8.6, 1.9, 8.6, marble, "cylinder");
    crescent(43.5, cupola(43.5, 13.9, 0, 4.1, marble, jade, 4), 0, 1);
  }

  // Apartment blocks along the north (s = -1) or south side.
  function blocks(s) {
    const front = s * 20.6,
      yaw = s > 0 ? PI : 0,
      out = (d) => front - s * d;
    let x = -35;
    const row = [
      [7, 2],
      [5.6, 3],
      [8, 1],
      [6.4, 3],
      [7.4, 2],
      [5.8, 1],
      [7.8, 3],
      [6, 2],
      [8, 3],
      [8, 1],
    ];
    if (s > 0) row.reverse();
    row.forEach(([w, floors], n) => {
      const i = n + (s > 0 ? 5 : 0),
        h = 6.4 + floors * 3.2,
        color = pale(tone(plaster[(i * 5) % plaster.length], 1.15), 0.15),
        trim = i % 2 ? white : tone(color, 0.72),
        bright = signs[i % signs.length],
        mid = x + w / 2;
      x += w;
      on(mid, 0, s * 24.6, w - 0.06, h, 8, color);
      on(mid, h, s * 24.6, w + 0.2, 0.45, 8.3, trim);
      for (let f = 0; f < floors; f++) {
        const y = 6.2 + f * 3.2;
        if (i % 3 === 0) {
          // Full-width balcony with a wide door, a solid rail and washing over it.
          on(mid, y, front, w - 1.6, 2.1, 0.12, glass);
          on(mid, y - 0.2, out(0.5), w - 0.6, 0.2, 1, trim);
          on(mid, y, out(0.95), w - 0.6, 0.75, 0.1, trim);
          if (f === floors - 1)
            for (let k = 0; k < 3; k++)
              on(
                mid + (k - 1) * 0.9,
                y + 0.05 + 0.12 * (k % 2),
                out(1.04),
                0.7,
                0.75,
                0.05,
                k % 2 ? marble : signs[(i + f + k) % signs.length],
              );
        } else if (i % 3 === 1) {
          // Shuttered windows under small hoods.
          for (const dx of [-w / 4, w / 4]) {
            on(mid + dx, y + 0.3, front, 1.8, 1.4, 0.12, bright);
            on(mid + dx, y + 0.3, front, 0.95, 1.4, 0.2, glass);
            on(mid + dx, y + 1.75, out(0.25), 2, 0.14, 0.5, trim);
          }
        } else {
          // Ribbon window with a deep sunshade.
          on(mid, y + 0.5, front, w - 1, 1.3, 0.12, glass);
          on(mid, y + 0.5, front, 0.3, 1.3, 0.24, color);
          on(mid, y + 1.85, out(0.4), w - 0.5, 0.18, 0.8, trim);
        }
      }
      roof(mid, h + 0.45, w, i, color, trim, bright);
    });

    function roof(x, y, w, i, color, trim, bright) {
      const z = s * 22.4;
      if (i % 2) {
        // Set-back top floor.
        on(x, y, s * 25.4, w * 0.62, 2.5, 5, pale(color, 0.2));
        on(x, y + 2.5, s * 25.4, w * 0.62 + 0.4, 0.25, 5.4, trim);
        on(x, y + 0.5, s * 22.9, w * 0.4, 1.3, 0.12, glass);
      }
      if (i % 4 === 0) {
        on(x - 1, y, z, 1.7, 0.8, 1.7, trim);
        on(x - 1, y + 0.8, z, 1.9, 1.7, 1.9, glass, "cylinder");
        on(x - 1, y + 2.5, z, 1.9, 0.4, 1.9, glass, "cone");
      } else if (i % 4 === 1) {
        for (const dx of [-1.2, 1.2]) on(x + dx, y, z, 0.14, 2.6, 0.14, timber);
        on(x, y + 1.1, z - s * 0.15, 3.8, 2, 0.14, bright);
      } else if (i % 4 === 2) {
        // Stair hut with a pitched tin roof.
        on(x + 0.8, y, z + s, 2.4, 1.9, 2.6, color);
        on(x + 0.8, y + 1.9, z + s, 2.8, 0.7, 3, bright, "gable");
      } else {
        on(x - w * 0.32, y, z, 0.1, 3.6, 0.1, glass);
        for (const k of [0, 1])
          on(
            x - w * 0.32,
            y + 2.5 + k * 0.4,
            z,
            1.5 - k * 0.4,
            0.09,
            0.09,
            glass,
          );
      }
    }
  }

  // Paler, plainer towers behind everything, kept low behind the two landmarks.
  function horizon() {
    const tower = (x, z, w, d, h, i) => {
      const color = tone(pale(plaster[i % plaster.length], 0.6), 1.1);
      on(x, 0, z, w, h, d, color);
      if (i % 2)
        on(
          x + w * 0.12,
          h,
          z,
          w * 0.45,
          1.8 + (i % 3),
          d * 0.45,
          pale(color, 0.4),
        );
    };
    for (const s of [-1, 1]) {
      for (let i = 0; i < 9; i++)
        tower(
          -40 + i * 10,
          s * (39 + (i % 2) * 4),
          7.4,
          7,
          14 + ((i * 7) % 10),
          i,
        );
      for (let i = 0; i < 7; i++)
        tower(
          s * (60 + (i % 2) * 4),
          -30 + i * 10,
          7,
          8.4,
          [21, 18, 15, 12, 14, 19, 22][i],
          i + 3,
        );
    }
  }

  function gardens() {
    for (const s of [-1, 1]) {
      palm(-33.5, s * 8.2, 10.4);
      palm(-32.6, s * 15.4, 9);
      tree(-34, s * 12, 7.6, 1.9);
      palm(33.4, s * 12.6, 10);
      tree(33.8, s * 16.6, 8.2, 2.2, 1.1);
      tree(-49, s * 27, 12, 3.6, 1.2);
      tree(52, s * 21, 12, 3.6, 1.2);
    }
  }

  function sky() {
    // Paper kites: a square stood on its corner, facing along the street.
    const kite = (x, y, z, r, color, stripe) => {
      put(x, y, z, 0.05, r, r, color, { pitch: PI / 4 });
      put(x, y, z, 0.1, r * 0.5, r * 0.5, stripe, { pitch: PI / 4 });
      for (let i = 0; i < 3; i++)
        put(
          x,
          y - r * (0.95 + i * 0.32),
          z + sin(i * 1.5) * r * 0.16,
          0.05,
          r * 0.22,
          r * 0.12,
          i % 2 ? color : stripe,
          { pitch: 0.5 - (i % 2) },
        );
    };
    kite(-34, 20, -8.5, 1.3, signs[2], signs[0]);
    kite(-40, 25, 9, 1.4, signs[3], marble);
    kite(36, 22, 6.5, 1.3, signs[0], signs[2]);
    // Flat-bottomed clouds, near enough to stay inside the camera's 120 m reach.
    for (const [x, y, z, k] of [
      [-72, 34, -26, 1],
      [-70, 44, 20, 1.3],
      [70, 36, 28, 1.1],
      [72, 45, -16, 1.2],
      [-14, 40, -66, 1.2],
      [26, 36, 66, 1.1],
    ]) {
      const along = Math.abs(x) > Math.abs(z) ? 1 : 0;
      for (const [t, w, h] of [
        [0, 17, 5],
        [-8, 12, 3],
        [7.5, 14, 3.6],
      ])
        on(
          x + (along ? 0 : t * k),
          y,
          z + (along ? t * k : 0),
          w * k * (along ? 0.55 : 1),
          h * k,
          w * k * (along ? 1 : 0.55),
          tone(marble, 1.3),
          "dome",
        );
    }
  }
}
