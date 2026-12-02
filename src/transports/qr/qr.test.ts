import { afterEach, describe, expect, it, vi } from 'vitest';
import { encodeFrame } from './encode';
import { fitScale, renderPixels } from './render';
import { playFrames } from './player';

describe('encode/render', () => {
  it('uses ECC M and a size matching the version', () => {
    const q = encodeFrame('HELLO ONIBI');
    expect(q.size).toBe(17 + 4 * q.version);
    expect(q.matrix).toHaveLength(q.size);
  });

  it('renders quiet zone and integer scale', () => {
    const q = encodeFrame('A');
    const img = renderPixels(q, 3);
    expect(img.width).toBe((q.size + 8) * 3);
    expect(img.data[0]).toBe(255); // corner is quiet zone
    const i = ((4 * 3) * img.width + 4 * 3) * 4; // first module (finder corner, dark)
    expect(img.data[i]).toBe(0);
    expect(() => renderPixels(q, 1.5)).toThrow();
  });

  it('fitScale never returns below 1', () => {
    expect(fitScale(77, 100)).toBe(1);
    expect(fitScale(77, 600)).toBe(7);
  });
});

describe('playFrames', () => {
  afterEach(() => vi.useRealTimers());

  it('loops at the given fps', () => {
    vi.useFakeTimers();
    const seen: number[] = [];
    const p = playFrames(['a', 'b', 'c'], 4, (_t, i) => seen.push(i));
    expect(seen).toEqual([0]);
    vi.advanceTimersByTime(250 * 4);
    expect(seen).toEqual([0, 1, 2, 0, 1]);
    p.stop();
    vi.advanceTimersByTime(5000);
    expect(seen).toHaveLength(5);
  });

  it('rejects bad input', () => {
    expect(() => playFrames([], 3, () => {})).toThrow();
    expect(() => playFrames(['a'], 0, () => {})).toThrow();
  });
});
