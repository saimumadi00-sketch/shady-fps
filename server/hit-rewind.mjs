// Simulation seconds, matching snapshot.time. Keep one extra tick around the limit.
export const MAX_HIT_REWIND_MS = 200;
export const HIT_HISTORY_LIMIT = 14;

const poseOf = (a, time) => ({
  time,
  x: a.x,
  y: a.y,
  z: a.z,
  crouched: a.crouched,
  alive: a.alive,
  spawnId: a.spawnId,
});

export class HitRewind {
  constructor() {
    this.history = new Map();
  }
  record(game) {
    for (const actor of game.actors) {
      const poses = this.history.get(actor.id) || [];
      if (poses.at(-1)?.time === game.time) poses.pop();
      poses.push(poseOf(actor, game.time));
      if (poses.length > HIT_HISTORY_LIMIT) poses.shift();
      this.history.set(actor.id, poses);
    }
  }
  pose(game, target, shooter, time) {
    if (
      target === shooter ||
      !game.humanControllers.has(shooter.id) ||
      !Number.isFinite(time) ||
      time >= game.time
    )
      return target;
    if (!target.alive) return null;
    time = Math.max(time, game.time - MAX_HIT_REWIND_MS / 1000);
    const poses = this.history.get(target.id) || [];
    const samples = [...poses, poseOf(target, game.time)];
    const index = samples.findIndex((pose) => pose.time >= time);
    if (index < 0) return null;
    const b = samples[index],
      a = b.time === time ? b : samples[index - 1];
    if (
      !a ||
      !a.alive ||
      !b.alive ||
      a.spawnId !== target.spawnId ||
      b.spawnId !== target.spawnId
    )
      return null;
    const t = b.time > a.time ? (time - a.time) / (b.time - a.time) : 0;
    // Only collision reads this temporary pose; damage uses the live actor.
    const pose = { ...a };
    pose.crouched = t < 1 ? a.crouched : b.crouched;
    for (const key of ["x", "y", "z"])
      pose[key] = a[key] + (b[key] - a[key]) * t;
    return pose;
  }
}
