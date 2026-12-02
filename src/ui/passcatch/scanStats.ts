// Pure bookkeeping for the Catch "Scan details" panel. Time is passed in; nothing here touches the DOM.

export type ScanOutcome = 'unique' | 'ignored';

export interface ScanSnapshot {
  /** Decode attempts per second over the last WINDOW_MS. */
  attemptsPerSec: number;
  /** Every decoded QR text, including repeats. */
  seen: number;
  /** Frames the reassembler had not seen before. */
  unique: number;
  /** Duplicates, foreign and bad frames. */
  ignored: number;
  /** Epoch ms of the last decoded text, or null. */
  lastDecodeAt: number | null;
}

export interface ScanStats {
  attempt(nowMs: number): void;
  text(nowMs: number, outcome: ScanOutcome): void;
  snapshot(nowMs: number): ScanSnapshot;
  reset(): void;
}

export const WINDOW_MS = 2000;

export function createScanStats(): ScanStats {
  let attempts: number[] = [];
  let seen = 0;
  let unique = 0;
  let ignored = 0;
  let last: number | null = null;
  const prune = (now: number) => {
    const cut = now - WINDOW_MS;
    let i = 0;
    while (i < attempts.length && (attempts[i] as number) <= cut) i++;
    if (i > 0) attempts = attempts.slice(i);
  };
  return {
    attempt(now) {
      attempts.push(now);
      prune(now);
    },
    text(now, outcome) {
      seen++;
      if (outcome === 'unique') unique++;
      else ignored++;
      last = now;
    },
    snapshot(now) {
      prune(now);
      return { attemptsPerSec: (attempts.length * 1000) / WINDOW_MS, seen, unique, ignored, lastDecodeAt: last };
    },
    reset() {
      attempts = [];
      seen = unique = ignored = 0;
      last = null;
    },
  };
}

/** "1.2 s ago", or "never". */
export function agoText(lastAt: number | null, nowMs: number, never: string, ago: (s: string) => string): string {
  if (lastAt === null) return never;
  return ago((Math.max(0, nowMs - lastAt) / 1000).toFixed(1));
}
