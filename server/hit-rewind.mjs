// Simulation seconds, matching snapshot.time. Keep one extra tick around the limit.
// A shot's claim trails the server by about RTT + 100 ms interpolation + ~25 ms of send and
// tick wait, so 350 ms fully compensates round trips up to ~225 ms.
export const MAX_HIT_REWIND_MS = 350;
export const HIT_HISTORY_LIMIT = 23;
export const SENT_SNAPSHOT_LIMIT = 12;

// Only the transport records writes; constructing a snapshot grants no rewind rights.
export function recordSentSnapshot(client, time) {
  const times = client.sentSnapshotTimes;
  if (time < times.at(-1)) times.length = 0;
  if (time === times.at(-1)) return;
  times.push(time);
  // Keep the stream's first time: a client cannot have seen anything before it.
  if (times.length > SENT_SNAPSHOT_LIMIT) times.splice(1, 1);
}

// The claim must lie within what this client was sent; MAX_HIT_REWIND_MS bounds how far back.
// No tighter lower bound: the round trip, which the server does not measure, sits inside it.
export function trustedShotTime(client, time) {
  const times = client.sentSnapshotTimes;
  return Number.isFinite(time) && time >= times[0] && time <= times.at(-1)
    ? time
    : undefined;
}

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
