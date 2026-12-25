// The lobby's backdrop: one still of the selected map, drawn by the match renderer itself in
// clean flat colour, so the operator stands in the place they are about to fight in. The
// throwaway WebGL context is released as soon as the still is copied to a 2D canvas.
import { Renderer } from "./renderer.js";
import { Arena } from "./world.js";

// Per map: where the camera stands [x, z], its yaw and pitch, and the sky (see Renderer).
// Maps with their own `look` keep it.
const VIEWS = {
  dhaka: { at: [2.5, 2.2], yaw: 1.42, pitch: 0.07 },
  sadarghat: { at: [-20, 16.5], yaw: 1.35, pitch: 0.08 },
  lalbagh: { at: [-23, 3], yaw: 1.45, pitch: 0.08 },
  yard: { at: [-6, 15], yaw: 0.35 },
  railcut: { at: [-26, 12], yaw: 1.1 },
  foundry: { at: [-5.3, 4], yaw: 1.2 },
  quarry: { at: [-22, 0], yaw: 1.57 },
  // Its plain grey walls are warmed to sandstone.
  outpost: { at: [-6, 3], yaw: 1.2, tint: [1.32, 1.02, 0.74] },
};
const DAY = { zenith: [0.16, 0.5, 0.78], horizon: [1, 0.86, 0.66] },
  // Drawn larger and scaled down, because the match renderer has no antialiasing.
  OVERSAMPLE = 1.6,
  HILLS = [
    [0.22, 0.46, 0.5],
    [0.34, 0.56, 0.5],
    [0.26, 0.42, 0.56],
  ],
  CLOUD = [1.3, 1.26, 1.2];

// The older maps are muted and stop at their walls: lift their colour and add hills and clouds.
function dress(boxes, tint = [1, 1, 1]) {
  const lively = ([r, g, b]) => {
      const grey = (r + g + b) / 3;
      return [r, g, b].map(
        (v, k) => Math.max(0, grey + (v - grey) * 1.7) * 1.12 * tint[k],
      );
    },
    extra = [];
  for (let i = 0; i < 30; i++) {
    const t = (i / 30) * Math.PI * 2,
      far = 64 + ((i * 7) % 5) * 5,
      h = 12 + ((i * 5) % 7) * 2.4,
      // `angle` turns the wide side to face the map.
      put = (y, w, height, d, color, shape) =>
        extra.push({
          x: Math.cos(t) * far,
          y,
          z: Math.sin(t) * far,
          w,
          h: height,
          d,
          color,
          shape,
          angle: Math.atan2(-Math.cos(t), -Math.sin(t)),
        });
    put(h / 2 - 1, h * 2.6, h, h * 2, HILLS[i % 3], "cone");
    // A cloud is a flat slab with a smaller one on its back.
    if (i % 5 === 2) {
      put(28 + (i % 4) * 3, 15, 1.1, 5, CLOUD, "bevel");
      put(29.2 + (i % 4) * 3, 8, 1.6, 4, CLOUD, "bevel");
    }
  }
  return [...boxes.map((b) => ({ ...b, color: lively(b.color) })), ...extra];
}

export function paintScene(canvas, arena, view = VIEWS[arena.mapId]) {
  const { at, yaw, pitch = 0, fov = 46 } = view,
    surface = document.createElement("canvas"),
    size = (v) => ({ value: Math.round(v * OVERSAMPLE) });
  // Renderer sizes its canvas from the layout box, which a detached canvas does not have.
  Object.defineProperties(surface, {
    clientWidth: size(canvas.width),
    clientHeight: size(canvas.height),
  });
  const scene = arena.look
      ? arena
      : { look: DAY, boxes: dress(arena.boxes, view.tint) },
    renderer = new Renderer(surface, scene);
  renderer.customization = { fov };
  renderer.render(
    {
      match: { state: "paused", sectors: arena.sectors },
      actors: [],
      effects: { items: [] },
      player: { x: at[0], y: 0, z: at[1], eye: 0.98, yaw, pitch, alive: false },
    },
    { scale: 1, shadows: true, effects: 0 },
    0,
  );
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(surface, 0, 0, canvas.width, canvas.height);
  renderer.gl.getExtension("WEBGL_lose_context")?.loseContext();
}

// One still per map card, a card at a time so the page never stops responding for long.
export function paintMapCards(cards) {
  const [card, ...rest] = cards;
  if (!card || card.painted) return;
  card.painted = true;
  paintScene(card.art, new Arena(card.mode, card.map));
  setTimeout(() => paintMapCards(rest), 30);
}
