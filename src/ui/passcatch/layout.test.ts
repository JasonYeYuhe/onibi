import { describe, expect, it } from 'vitest';
import { base45Bytes, defaultQrMax, qrLayout } from './helpers';

describe('qrLayout and base45Bytes', () => {
  it('reports version, modules and an integer scale', () => {
    const l = qrLayout('HELLO WORLD', 300);
    expect(l.modules).toBe(17 + 4 * l.version);
    expect(Number.isInteger(l.scale)).toBe(true);
    expect(l.px).toBe((l.modules + 8) * l.scale);
  });
  it('counts base45 bytes', () => {
    expect(base45Bytes('ABC')).toBe(2);
    expect(base45Bytes('ABCDE')).toBe(3);
    expect(base45Bytes('ABCD')).toBe(2);
  });
  it('bounds the default QR size', () => {
    expect(defaultQrMax(1000)).toBe(480);
    expect(defaultQrMax(100)).toBe(200);
  });
});
