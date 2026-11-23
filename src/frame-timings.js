// Frame-time instrumentation for the stats line: GPU choice, rolling CPU/GPU averages, timer queries.

// Desktops get the dedicated GPU; touch devices stay on the battery-friendly one.
export const gpuPreference = (coarsePointer) =>
  coarsePointer ? "low-power" : "high-performance";

// Sums per one-second window, published as averages so the stats line reads steadily.
export class FrameTimings {
  constructor() {
    this.averages = { update: 0, render: 0, gpu: null };
    this.elapsed = this.frames = 0;
    this.update = this.render = this.gpu = this.gpuSamples = 0;
  }
  add(name, ms) {
    this[name] += ms;
    if (name === "gpu") this.gpuSamples++;
  }
  // Call once per match frame; update/render average per frame, gpu per late-arriving sample.
  frame(dt) {
    this.elapsed += dt;
    this.frames++;
    if (this.elapsed < 1) return;
    const a = this.averages;
    a.update = this.update / this.frames;
    a.render = this.render / this.frames;
    if (this.gpuSamples) a.gpu = this.gpu / this.gpuSamples;
    this.elapsed = this.frames = 0;
    this.update = this.render = this.gpu = this.gpuSamples = 0;
  }
  label() {
    const a = this.averages;
    const gpu = a.gpu === null ? "n/a" : `${a.gpu.toFixed(1)} ms`;
    return `cpu ${a.update.toFixed(1)} ms update · ${a.render.toFixed(1)} ms render · gpu ${gpu}`;
  }
}
