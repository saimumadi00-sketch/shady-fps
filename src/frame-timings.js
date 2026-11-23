// Frame-time instrumentation for the stats line: GPU choice, rolling CPU/GPU averages, timer queries.

// Desktops get the dedicated GPU; touch devices stay on the battery-friendly one.
export const gpuPreference = (coarsePointer) =>
  coarsePointer ? "low-power" : "high-performance";
