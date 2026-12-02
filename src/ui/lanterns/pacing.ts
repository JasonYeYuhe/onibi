// Pacing for the Two Lanterns pass: the whole exchange should read in about 3 to 6 seconds
// whatever the number of frames, so a visitor sees the flame walk without waiting.

export const MIN_TOTAL_MS = 3000;
export const MAX_TOTAL_MS = 6000;
/** shortcut: a floor on dwell per frame so the decoder always gets a look; a 60+ frame pass runs longer than 6 s. */
export const MIN_DWELL_MS = 100;
const PER_FRAME_MS = 400;

/** Milliseconds each frame stays on screen. */
export function frameDwellMs(frameCount: number): number {
  const n = Math.max(1, Math.floor(frameCount));
  const total = Math.min(MAX_TOTAL_MS, Math.max(MIN_TOTAL_MS, n * PER_FRAME_MS));
  return Math.max(MIN_DWELL_MS, Math.round(total / n));
}

/** Time left to wait after the work for one frame took `elapsedMs`. */
export function remainingDwellMs(dwellMs: number, elapsedMs: number): number {
  return Math.max(0, dwellMs - Math.max(0, elapsedMs));
}
