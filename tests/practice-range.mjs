// A small fixed arena for the rule tests, so that they never depend on a shipped map: 50 x 38 m
// with walls all round, a block in the centre, four stacks about it and a few 1.3 m crates. The
// lanes at z = -15 and z = -10 are open from x = -6 to x = 6.
import { NavigationSystem } from "../src/world.js";

const GREY = [0.5, 0.5, 0.5];
// Clear a freshly built arena and lay the range out in it.
export function practiceRange(arena) {
  Object.assign(arena, {
    boxes: [],
    solids: [],
    bounds: { w: 50, d: 38 },
    look: undefined,
  });
  arena.box(0, -0.22, 0, 50, 0.4, 38, GREY);
  for (const s of [-1, 1]) {
    arena.box(0, 2, 19 * s, 50, 4, 1, GREY);
    arena.box(25 * s, 2, 0, 1, 4, 38, GREY);
    arena.box(12 * s, 1.5, -7, 9, 3, 4, GREY);
    arena.box(12 * s, 1.5, 7, 9, 3, 4, GREY);
    for (const [x, z] of [
      [-5, -13],
      [-6, 3],
      [-19, -2],
    ])
      arena.box(x * s, 0.65, z * s, 2.6, 1.3, 2.1, GREY);
  }
  arena.box(0, 1.9, 0, 3.4, 3.8, 4.8, GREY);
  arena.spawns = [-22, 22].map((x) =>
    [-14, -7, 0, 7, 14].map((z) => ({ x, z })),
  );
  return arena;
}
// Move a simulation onto the range; call it before starting the match.
export function useRange(game) {
  practiceRange(game.arena);
  game.nav = new NavigationSystem(game.arena);
}
