import { TacticalMovement } from "./movement.js";
import { handling } from "./weapons.js";

export const PREDICTION_STEP = 1 / 60;

// Store movement commands, never predicted positions, so replay uses current collision state.
export class MovementPrediction {
  constructor() {
    this.movement = new TacticalMovement();
    this.pending = [];
    this.unsent = [];
    this.seq = 0;
    this.accumulator = 0;
    this.offset = { x: 0, y: 0, z: 0 };
  }
  clear() {
    this.pending.length = this.unsent.length = 0;
    this.accumulator = 0;
    this.offset = { x: 0, y: 0, z: 0 };
  }
  step(actor, command, arena) {
    if (!actor.alive || command.view?.spawnId !== actor.spawnId) return;
    const actions = new Set(command.actions);
    const input = {
      ...command,
      keys: new Set(command.keys),
      consume(key) {
        const pressed = actions.has(key);
        actions.delete(key);
        return pressed;
      },
    };
    actor.yaw = command.view.yaw + (command.recoilYaw || 0);
    actor.wantsFire = command.fire || command.actions.includes("fire");
    this.movement.update(actor, input, arena, PREDICTION_STEP, handling(actor));
  }
  update(actor, input, view, arena, dt, shotTime) {
    const decay = Math.exp(-15 * Math.min(dt, 0.25));
    for (const key of ["x", "y", "z"]) this.offset[key] *= decay;
    this.accumulator += Math.min(dt, 0.25);
    while (this.accumulator >= PREDICTION_STEP) {
      const command = {
        seq: this.seq++,
        shotTime,
        keys: input.active ? [...(input.keys || [])] : [],
        actions: input.active ? [...(input.actions || [])] : [],
        view: { ...view },
        recoilYaw: actor.yaw - view.yaw,
        moveX: input.active ? input.moveX || 0 : 0,
        moveY: input.active ? input.moveY || 0 : 0,
        fire: Boolean(input.active && input.fire),
        aim: Boolean(input.active && input.aim),
        touch: Boolean(input.touch),
        touchCrouch: Boolean(input.active && input.touchCrouch),
      };
      input.actions?.clear();
      this.pending.push(command);
      this.unsent.push(command);
      this.step(actor, command, arena);
      this.accumulator -= PREDICTION_STEP;
    }
  }
  reconcile(actor, previous, ack, arena, reset = false) {
    this.pending = this.pending.filter((command) => command.seq > ack);
    if (reset || !actor.alive || previous.spawnId !== actor.spawnId) {
      this.clear();
      return;
    }
    const authority = { ...actor };
    for (const command of this.pending) this.step(actor, command, arena);
    const error = Math.hypot(
      previous.x - actor.x,
      previous.y - actor.y,
      previous.z - actor.z,
    );
    if (error > 3) {
      Object.assign(actor, authority);
      this.clear();
      return;
    }
    for (const key of ["x", "y", "z"])
      this.offset[key] = previous[key] + this.offset[key] - actor[key];
  }
  pose(actor) {
    const pose = { ...actor };
    for (const key of ["x", "y", "z"]) pose[key] += this.offset[key];
    return pose;
  }
}
