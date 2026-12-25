// Draws the operator plate on a 2D canvas from the same shapes the match renderer uses
// (characters.js), with the class's real weapon mesh in the operator's hands, a cast shadow on
// the ground and the squad standing behind. The canvas stays transparent around them, so the
// lobby scene shows through. Shape and weapon triangles are projected in perspective, back
// faces culled and painted far to near under a warm key light from the front; curved faces are
// filled with a gradient between their corners' shades.
import { drawCharacter } from "./characters.js";
import { weaponMesh } from "./weapon-models.js";
import { a2bShapes } from "./a2b-guns.js";
import { shapeHelpers } from "./viewmodel-hands.js";
import { LOADOUTS } from "./loadouts.js";
import { DISTANT, SHAPES } from "./shapes.js";

const LIGHT = norm([0.5, 0.75, -0.5]),
  // The match renderer's daylight: cool from the sky, warm from the sun.
  AMBIENT = [0.16, 0.2, 0.26],
  SUN = [0.72, 0.62, 0.46],
  AIR = [0.78, 0.8, 0.74];
function norm(v) {
  const l = Math.hypot(...v) || 1;
  return v.map((x) => x / l);
}
// Each shape as polygons { n, pts, corners }: flat fan triangles are joined back up where they
// share a plane, which leaves far fewer faces to sort and paint. `corners` holds the normals of a
// curved face.
const FACES = Object.fromEntries(
  Object.entries(SHAPES).map(([name, data]) => {
    const faces = [],
      same = (p, q) => p.every((v, k) => Math.abs(v - q[k]) < 1e-5);
    for (let i = 0; i < data.length; i += 18) {
      const [a, b, c] = [0, 6, 12].map((o) => [
          ...data.subarray(i + o, i + o + 3),
        ]),
        corners = [3, 9, 15].map((o) => [...data.subarray(i + o, i + o + 3)]),
        flat = same(corners[0], corners[1]) && same(corners[0], corners[2]),
        u = b.map((v, k) => v - a[k]),
        v = c.map((w, k) => w - a[k]),
        n = norm([
          u[1] * v[2] - u[2] * v[1],
          u[2] * v[0] - u[0] * v[2],
          u[0] * v[1] - u[1] * v[0],
        ]),
        f = faces.at(-1);
      const joins =
        flat && f && !f.corners && same(f.n, n) && same(f.pts[0], a);
      if (joins && same(f.pts.at(-1), b)) f.pts.push(c);
      else if (joins && same(f.pts[1], c)) f.pts.splice(1, 0, b);
      else faces.push({ n, pts: [a, b, c], corners: flat ? null : corners });
    }
    return [name, faces];
  }),
);
// Same rotation as the instanced vertex shader: yaw about Y, then pitch about X.
function rotate(v, angle, pitch) {
  const c = Math.cos(angle),
    s = Math.sin(angle),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch);
  const y = cp * v[1] - sp * v[2],
    z1 = sp * v[1] + cp * v[2];
  return [c * v[0] + s * z1, y, -s * v[0] + c * z1];
}
const OPERATOR_IDS = { assault: 0, engineer: 1, recon: 2, support: 3 };
// Viewmodel units are drawn "chunkier than life"; held by a squad model they scale down.
const GUN_SCALE = 0.8;

// Weapon triangles centred on their bounding box, cached per weapon, finish and optic.
const GUNS = new Map();
function gunModel(index, finish, optic, classId) {
  const key = `${index}:${finish}:${optic}`;
  if (GUNS.has(key)) return GUNS.get(key);
  const data = weaponMesh(index, finish, optic, false, false, classId);
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < data.length; i += 9)
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], data[i + k]);
      max[k] = Math.max(max[k], data[i + k]);
    }
  const centre = min.map((v, k) => (v + max[k]) / 2);
  const local = (p) => p.map((v, k) => (v - centre[k]) * GUN_SCALE);
  const tris = [];
  for (let i = 0; i < data.length; i += 27)
    tris.push({
      pts: [0, 9, 18].map((o) =>
        local([data[i + o], data[i + o + 1], data[i + o + 2]]),
      ),
      n: [data[i + 3], data[i + 4], data[i + 5]],
      color: [data[i + 6], data[i + 7], data[i + 8]],
    });
  const shapes = a2bShapes(index, shapeHelpers),
    grip = shapes.grip.top.map((v, k) => (v + shapes.grip.bottom[k]) / 2);
  const model = {
    tris,
    // Where the hands go: the middle of the pistol grip, and just under the handguard where
    // the first-person support hand sits.
    holdPoints: {
      grip: local(grip),
      // A pistol has no handguard: the support hand cups the base of the grip instead.
      support: shapes.handguard
        ? local([0, shapes.handguard.bottom - 0.03, shapes.supportZ])
        : local([
            0,
            shapes.grip.bottom[1] - 0.02,
            shapes.grip.bottom[2] - 0.03,
          ]),
    },
  };
  GUNS.set(key, model);
  return model;
}

// Collect one character's shapes and its held-gun pose (the signature placeholder box).
function character(
  classId,
  { x = 0, z = 0, yaw = 0, team = 0, id, holdPoints },
) {
  const boxes = [];
  let hold = null;
  drawCharacter(
    (bx, by, bz, w, h, d, color, angle = 0, pitch = 0, shape) => {
      if (w === 0.13 && h === 0.13 && d === 0.65) {
        hold = { c: [bx, by, bz], angle, pitch };
        return;
      }
      boxes.push({ x: bx, y: by, z: bz, w, h, d, color, angle, pitch, shape });
    },
    {
      x,
      y: 0,
      z,
      yaw,
      team,
      id: id ?? OPERATOR_IDS[classId] ?? 0,
      classId,
      alive: true,
      shield: 0,
      lowReady: true,
      holdPoints,
    },
    0,
    false,
    false,
  );
  return { boxes, hold };
}

// Squadmates stand back and to the sides, turned a little toward the operator: x, z, yaw.
const SLOTS = [
  [1.55, 3.6, -0.3],
  [-1.3, 4.3, 0.35],
  [2.7, 6.4, -0.4],
];
// A thousand small polygons draw many times faster on the processor than through a canvas on
// the graphics card, and nothing is repainted until the figure turns.
const CPU = { willReadFrequently: true };
// The squad never moves, so it is painted once per arrangement and copied after that.
const squadLayer = { key: "", canvas: null };

// `view`: "full" frames the whole body, "portrait" the head and shoulders.
// `frameX` places the operator across the canvas (0-1). `squad` lists the class ids standing
// behind.
export function drawOperator(
  canvas,
  classId,
  {
    yaw = 0,
    view = "full",
    team = 0,
    weapon = LOADOUTS[classId]?.primary ?? 0,
    finish = "graphite",
    optic = "iron",
    frameX = 0.5,
    squad = [],
  } = {},
) {
  const ctx = canvas.getContext("2d", CPU);
  if (!ctx) return;
  const W = canvas.width,
    H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  const stage = { W, H, frameX, portrait: view === "portrait" };
  if (squad.length) {
    const key = [W, H, frameX, team, finish, ...squad].join();
    if (squadLayer.key !== key) {
      const layer = (squadLayer.canvas ??= document.createElement("canvas"));
      layer.width = W;
      layer.height = H;
      paint(
        layer.getContext("2d", CPU),
        stage,
        squad.slice(0, SLOTS.length).map((id, i) => {
          const [x, z, turn] = SLOTS[i];
          return figure(id, { x, z, yaw: turn, team, finish });
        }),
        0.12,
      );
      squadLayer.key = key;
    }
    ctx.drawImage(squadLayer.canvas, 0, 0);
  }
  paint(ctx, stage, [figure(classId, { yaw, team, weapon, finish, optic })], 0);
}
function figure(
  id,
  { weapon = LOADOUTS[id]?.primary ?? 0, finish, optic = "iron", ...stance },
) {
  const gun = gunModel(weapon, finish, optic, id);
  return { gun, ...character(id, { ...stance, holdPoints: gun.holdPoints }) };
}

// Paint figures onto one stage; `haze` (0-1) fades them toward the air behind.
function paint(ctx, { W, H, frameX, portrait }, figures, haze) {
  const eyeY = portrait ? 1.6 : 0.98,
    dist = portrait ? 2.2 : 5.2,
    // Full view: the operator stands about 0.84 of the canvas height, feet near the bottom.
    focal = portrait ? 3.9 * Math.min(W, H) : 2.4 * H,
    horizon = H * 0.5;
  const project = (p) => {
    const z = p[2] + dist;
    return [
      W * frameX - (focal * p[0]) / z,
      horizon - (focal * (p[1] - eyeY)) / z,
    ];
  };
  const faces = [];
  const shadow = new Path2D();
  const shade = (n, color) => {
    const sun = Math.max(
        0,
        n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2],
      ),
      sky = 0.5 + 0.5 * n[1];
    return color.map((c, k) => {
      const lit = Math.min(1, c * (0.4 + AMBIENT[k] * sky + SUN[k] * sun));
      return Math.round((lit * (1 - haze) + AIR[k] * haze) * 255);
    });
  };
  const css = (c) => `rgb(${c.join(",")})`;
  // Brightness varies evenly across a triangle, so a straight gradient between its darkest and
  // brightest corners shades it exactly and meets its neighbours without a crease.
  const blend = ([a, b, c], shades) => {
    const v = shades.map((k) => k[0] + k[1] + k[2]),
      low = v.indexOf(Math.min(...v)),
      high = v.indexOf(Math.max(...v)),
      range = v[high] - v[low],
      [ux, uy, wx, wy] = [b[0] - a[0], b[1] - a[1], c[0] - a[0], c[1] - a[1]],
      area = ux * wy - uy * wx;
    // Too even, or too small, for a gradient to show.
    if (range < 12 || Math.abs(area) < 24)
      return css(
        shades[0].map((k, i) =>
          Math.round((k + shades[1][i] + shades[2][i]) / 3),
        ),
      );
    const gx = ((v[1] - v[0]) * wy - (v[2] - v[0]) * uy) / area,
      gy = ((v[2] - v[0]) * ux - (v[1] - v[0]) * wx) / area,
      steep = gx * gx + gy * gy,
      at = (t) => [
        a[0] + (gx * (t - v[0])) / steep,
        a[1] + (gy * (t - v[0])) / steep,
      ],
      fill = ctx.createLinearGradient(...at(v[low]), ...at(v[high]));
    fill.addColorStop(0, css(shades[low]));
    fill.addColorStop(1, css(shades[high]));
    return fill;
  };
  const castFace = (pts, n) => {
    // Faces turned to the sun also throw the shadow: slide each corner down the light to y = 0.
    if (!portrait && n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2] > 0) {
      const cast = pts.map(([x, y, z]) => {
        const t = y / LIGHT[1];
        return project([x - LIGHT[0] * t, 0, z - LIGHT[2] * t]);
      });
      // One winding for every polygon, so overlaps fill as a single flat shape.
      const [a, b, c] = cast;
      const area =
        (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (area < 0) cast.reverse();
      // Specks are lost inside the shape anyway.
      if (Math.abs(area) > 5) {
        shadow.moveTo(...cast[0]);
        for (let i = 1; i < cast.length; i++) shadow.lineTo(...cast[i]);
        shadow.closePath();
      }
    }
  };
  // `corners` gives a curved face's corner normals; it is asked only once the face is in view.
  const addFace = (pts, n, color, nearer = 0, corners = null) => {
    const centre = pts
      .reduce((a, p) => [a[0] + p[0], a[1] + p[1], a[2] + p[2]], [0, 0, 0])
      .map((v) => v / pts.length);
    const toCam = [-centre[0], eyeY - centre[1], -dist - centre[2]];
    if (n[0] * toCam[0] + n[1] * toCam[1] + n[2] * toCam[2] <= 0) return;
    const flat = pts.map(project);
    faces.push({
      depth: Math.hypot(...toCam) - nearer,
      pts: flat,
      fill: corners
        ? blend(
            flat,
            corners().map((m) => shade(m, color)),
          )
        : css(shade(n, color)),
    });
  };
  const addBoxes = (boxes) => {
    for (const b of boxes) {
      // Thin details (eyes, lenses, team panels) lie on a surface: paint them after it.
      const nearer = Math.min(b.w, b.h, b.d) < 0.019 ? 0.05 : 0;
      // Normals scale by the inverse of the size, as in the vertex shader.
      const turn = (n) =>
        rotate(norm([n[0] / b.w, n[1] / b.h, n[2] / b.d]), b.angle, b.pitch);
      const put = (p) => {
        const r = rotate(
          [p[0] * b.w, p[1] * b.h, p[2] * b.d],
          b.angle,
          b.pitch,
        );
        return [r[0] + b.x, r[1] + b.y, r[2] + b.z];
      };
      const simple = DISTANT[b.shape] || b.shape,
        // Fingers and buckles are only a few pixels across in the full view.
        small = !portrait && Math.max(b.w, b.h, b.d) < 0.1;
      for (const { n, pts, corners } of FACES[small ? simple : b.shape])
        addFace(
          pts.map(put),
          turn(n),
          b.color,
          nearer,
          corners && (() => corners.map(turn)),
        );
      // The simple shapes throw much the same shadow for a fraction of the work.
      for (const { n, pts } of FACES[simple]) castFace(pts.map(put), turn(n));
    }
  };
  const place = (hold, p) => {
    const r = rotate(p, hold.angle, hold.pitch);
    return [r[0] + hold.c[0], r[1] + hold.c[1], r[2] + hold.c[2]];
  };
  const addGun = (hold, model) => {
    for (const t of model.tris) {
      const pts = t.pts.map((p) => place(hold, p)),
        n = rotate(t.n, hold.angle, hold.pitch);
      castFace(pts, n);
      addFace(pts, n, t.color);
    }
  };
  for (const { boxes, hold, gun } of figures) {
    addBoxes(boxes);
    if (hold) addGun(hold, gun);
  }
  ctx.fillStyle = `rgba(18,24,38,${0.55 * (1 - haze)})`;
  ctx.fill(shadow);
  faces.sort((a, b) => b.depth - a.depth);
  for (const f of faces) {
    ctx.beginPath();
    ctx.moveTo(...f.pts[0]);
    for (let i = 1; i < f.pts.length; i++) ctx.lineTo(...f.pts[i]);
    ctx.closePath();
    ctx.fillStyle = f.fill;
    ctx.fill();
    // A hairline in the same colour closes anti-aliasing seams between neighbouring faces.
    ctx.strokeStyle = f.fill;
    ctx.lineWidth = 0.6;
    ctx.stroke();
  }
}
