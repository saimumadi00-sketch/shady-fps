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

// GPU time per frame from EXT_disjoint_timer_query_webgl2; results arrive a few frames late.
// Recreate after context restore: queries belong to the context that made them.
export class GpuTimer {
  constructor(gl) {
    this.gl = gl;
    this.ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
    this.supported = !!this.ext;
    this.free = [];
    this.pending = [];
    this.created = 0;
    this.current = null;
  }
  begin() {
    if (!this.supported || this.current) return;
    // A full pool means results are lagging; skip this frame rather than queue more work.
    if (!this.free.length && this.created >= 4) return;
    const gl = this.gl;
    this.current = this.free.pop() || (this.created++, gl.createQuery());
    gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.current);
  }
  end() {
    if (!this.current) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.pending.push(this.current);
    this.current = null;
  }
  poll(onResult) {
    if (!this.supported) return;
    const gl = this.gl;
    // A disjoint event (power state change, tab switch) invalidates every result in flight.
    // Reading the flag clears it, so drop pending queries too, not only finished ones.
    if (gl.getParameter(this.ext.GPU_DISJOINT_EXT)) {
      while (this.pending.length) this.free.push(this.pending.pop());
      return;
    }
    while (this.pending.length) {
      const q = this.pending[0];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      this.pending.shift();
      onResult(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
      this.free.push(q);
    }
  }
}
