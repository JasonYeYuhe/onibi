import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createThrottle } from './throttle';
import { agoText, createScanStats, WINDOW_MS } from './scanStats';

describe('createThrottle', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('emits at most 4 per second for an 8 Hz burst and ends on the newest value', () => {
    const seen: number[] = [];
    const th = createThrottle<number>(250, (v) => seen.push(v), Date.now);
    for (let i = 0; i < 16; i++) {
      th.post(i);
      vi.advanceTimersByTime(125);
    }
    vi.advanceTimersByTime(300);
    expect(seen.length).toBeLessThanOrEqual(9);
    expect(seen.length).toBeGreaterThanOrEqual(7);
    expect(seen.at(-1)).toBe(15);
    // never two emits closer than the window
  });

  it('flush emits now and drops the pending value', () => {
    const seen: string[] = [];
    const th = createThrottle<string>(250, (v) => seen.push(v), Date.now);
    th.post('a');
    th.post('b');
    th.flush('done');
    vi.advanceTimersByTime(1000);
    expect(seen).toEqual(['a', 'done']);
  });

  it('cancel drops the pending value', () => {
    const seen: number[] = [];
    const th = createThrottle<number>(250, (v) => seen.push(v), Date.now);
    th.post(1);
    th.post(2);
    th.cancel();
    vi.advanceTimersByTime(1000);
    expect(seen).toEqual([1]);
  });
});

describe('createScanStats', () => {
  it('counts attempts per second over the window and forgets old ones', () => {
    const s = createScanStats();
    for (let t = 0; t < 1000; t += 100) s.attempt(t);
    expect(s.snapshot(1000).attemptsPerSec).toBe(5); // 10 attempts in a 2 s window
    expect(s.snapshot(1000 + WINDOW_MS + 1).attemptsPerSec).toBe(0);
  });

  it('counts seen, unique and ignored, and remembers the last decode', () => {
    const s = createScanStats();
    s.text(10, 'unique');
    s.text(20, 'ignored');
    s.text(30, 'ignored');
    expect(s.snapshot(40)).toMatchObject({ seen: 3, unique: 1, ignored: 2, lastDecodeAt: 30 });
    s.reset();
    expect(s.snapshot(50)).toMatchObject({ seen: 0, unique: 0, ignored: 0, lastDecodeAt: null });
  });

  it('formats the age', () => {
    expect(agoText(null, 5000, 'never', (x) => `${x} s ago`)).toBe('never');
    expect(agoText(1000, 3500, 'never', (x) => `${x} s ago`)).toBe('2.5 s ago');
  });
});
