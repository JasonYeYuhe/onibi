export interface RateLimiter {
  /** Counts one hit against `key`. Returns false once the window's limit is exceeded. */
  hit(key: string, limit: number, windowSeconds: number, now: number): boolean;
}

/** Most windows kept per namespace. */
const MAX_KEYS = 10_000;

/**
 * Fixed-window counters in memory. The text before the first ':' in a key is its namespace ("ip", "author", ...).
 * Each namespace has its own map, so attacker-minted author keys can never evict an IP counter.
 * When a map is full, expired windows go first, then the oldest-started windows.
 * shortcut: best effort per serverless instance, not shared across instances; move to a shared store if abuse shows up.
 */
export class MemoryRateLimiter implements RateLimiter {
  private spaces = new Map<string, Map<string, { start: number; count: number }>>();

  hit(key: string, limit: number, windowSeconds: number, now: number): boolean {
    const ns = key.slice(0, Math.max(0, key.indexOf(':')));
    let windows = this.spaces.get(ns);
    if (!windows) this.spaces.set(ns, (windows = new Map()));
    const w = windows.get(key);
    if (!w || now - w.start >= windowSeconds) {
      if (!w && windows.size >= MAX_KEYS) makeRoom(windows, windowSeconds, now);
      windows.delete(key); // re-insert so the map stays ordered by window start
      windows.set(key, { start: now, count: 1 });
      return limit >= 1;
    }
    w.count++;
    return w.count <= limit;
  }

  /** Number of tracked keys in a namespace (for tests). */
  size(namespace: string): number {
    return this.spaces.get(namespace)?.size ?? 0;
  }
}

function makeRoom(windows: Map<string, { start: number; count: number }>, windowSeconds: number, now: number): void {
  for (const [k, w] of windows) if (now - w.start >= windowSeconds) windows.delete(k);
  // Insertion order equals window-start order (a restarted key is re-inserted), so the front is the oldest.
  const excess = windows.size - MAX_KEYS + 1;
  if (excess <= 0) return;
  let n = 0;
  for (const k of windows.keys()) {
    if (n++ >= excess) break;
    windows.delete(k);
  }
}
