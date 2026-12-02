export interface RateLimiter {
  /** Counts one hit against `key`. Returns false once the window's limit is exceeded. */
  hit(key: string, limit: number, windowSeconds: number, now: number): boolean;
}

/**
 * Fixed-window counters in memory.
 * shortcut: best effort per serverless instance, not shared across instances; move to a shared store if abuse shows up.
 */
export class MemoryRateLimiter implements RateLimiter {
  private windows = new Map<string, { start: number; count: number }>();

  hit(key: string, limit: number, windowSeconds: number, now: number): boolean {
    const w = this.windows.get(key);
    if (!w || now - w.start >= windowSeconds) {
      if (this.windows.size > 10_000) this.windows.clear();
      this.windows.set(key, { start: now, count: 1 });
      return limit >= 1;
    }
    w.count++;
    return w.count <= limit;
  }
}
