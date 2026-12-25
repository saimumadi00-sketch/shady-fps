// Field kit for each class, shared by third- and first-person models. Uniforms are earthy and
// differ by role; the team is shown separately, by tape on the arms and headgear.
import { normalizeClass } from "./loadouts.js";
// `build` shapes the third-person body: half shoulder width, chest and limb girth as factors,
// how far one foot stands ahead of the other, and how far apart the feet are.
const STYLES = {
  // Rifleman: ranger-green uniform, coyote plate carrier, high-cut helmet with headset.
  assault: {
    uniform: [0.33, 0.41, 0.22],
    carrier: [0.62, 0.47, 0.27],
    headgear: [0.45, 0.45, 0.25],
    gloves: [0.2, 0.21, 0.19],
    boots: [0.42, 0.3, 0.18],
    hair: [0.16, 0.12, 0.09],
    head: "helmet",
    pack: "slim",
    eyewear: true,
    build: { shoulder: 0.206, chest: 1, limb: 1, stance: 0.09, spread: 0.125 },
  },
  // Engineer: slate blue-grey, black chest rig, ball cap and ear protection, radio pack.
  engineer: {
    uniform: [0.33, 0.4, 0.48],
    carrier: [0.14, 0.16, 0.2],
    headgear: [0.17, 0.21, 0.28],
    gloves: [0.7, 0.52, 0.24],
    boots: [0.12, 0.12, 0.14],
    hair: [0.32, 0.2, 0.11],
    head: "cap",
    pack: "radio",
    eyewear: false,
    build: {
      shoulder: 0.196,
      chest: 0.94,
      limb: 0.94,
      stance: 0.04,
      spread: 0.115,
    },
  },
  // Marksman: khaki, brown chest rig, boonie hat and a scarf over the lower face.
  recon: {
    uniform: [0.66, 0.55, 0.36],
    carrier: [0.4, 0.28, 0.17],
    headgear: [0.55, 0.46, 0.27],
    gloves: [0.33, 0.25, 0.17],
    boots: [0.44, 0.32, 0.2],
    hair: [0.13, 0.1, 0.08],
    scarf: [0.36, 0.41, 0.26],
    head: "boonie",
    pack: "none",
    eyewear: false,
    build: {
      shoulder: 0.188,
      chest: 0.88,
      limb: 0.88,
      stance: 0.12,
      spread: 0.108,
    },
  },
  // Machine gunner: olive, heavy dark carrier, full helmet, balaclava and an ammunition pack.
  support: {
    uniform: [0.27, 0.36, 0.23],
    carrier: [0.27, 0.28, 0.23],
    headgear: [0.21, 0.27, 0.18],
    gloves: [0.13, 0.13, 0.13],
    boots: [0.15, 0.13, 0.11],
    hair: [0.1, 0.1, 0.1],
    scarf: [0.17, 0.18, 0.18],
    roll: [0.52, 0.43, 0.27],
    head: "helmet",
    pack: "heavy",
    eyewear: true,
    build: {
      shoulder: 0.216,
      chest: 1.1,
      limb: 1.12,
      stance: 0.06,
      spread: 0.145,
    },
  },
};
// `cloth` and `accent` are the names the first-person hands read.
for (const s of Object.values(STYLES)) {
  s.cloth = s.uniform;
  s.accent = s.carrier;
  s.iris = [0.2, 0.16, 0.12];
}
export function characterStyle(classId, id = 0) {
  return STYLES[normalizeClass(classId)] || Object.values(STYLES)[id % 4];
}
