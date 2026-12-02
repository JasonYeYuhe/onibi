import { describe, expect, it } from 'vitest';
import { cameraErrorKey, countKinds, frameCounterText, haveTotalText, qrScale, ratio } from './helpers';

describe('passcatch helpers', () => {
  it('qrScale is an integer, at least 3, and fits when it can', () => {
    expect(qrScale(41, 360)).toBe(Math.floor(360 / 49));
    expect(qrScale(41, 100)).toBe(3);
    expect(Number.isInteger(qrScale(57, 333))).toBe(true);
  });
  it('frame counter is one-based and clamped', () => {
    expect(frameCounterText(2, 9)).toBe('frame 3 of 9');
    expect(frameCounterText(20, 9)).toBe('frame 9 of 9');
  });
  it('have/total text and ratio', () => {
    expect(haveTotalText(4, 9)).toBe('4 of 9 frames');
    expect(ratio(4, 8)).toBe(0.5);
    expect(ratio(1, 0)).toBe(0);
    expect(ratio(9, 8)).toBe(1);
  });
  it('maps camera errors, unknown included', () => {
    expect(cameraErrorKey({ code: 'permission-denied' })).toBe('scanner.error.permission-denied');
    expect(cameraErrorKey({ code: 'insecure-context' })).toBe('scanner.error.insecure-context');
    expect(cameraErrorKey(new Error('x'))).toBe('scanner.error.unknown');
    expect(cameraErrorKey(null)).toBe('scanner.error.unknown');
  });
  it('counts kinds', () => {
    expect(countKinds(['safe', 'need', 'safe'])).toEqual([
      { kind: 'safe', count: 2 },
      { kind: 'need', count: 1 },
    ]);
  });
});
