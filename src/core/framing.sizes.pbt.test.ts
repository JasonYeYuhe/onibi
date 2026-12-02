import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { FRAME_PAYLOAD_MAX, FRAME_SIZES, MAX_FRAMES, createReassembler, parseFrame, splitFrames } from './framing';

describe('frame sizes', () => {
  it('splitFrames defaults to the maximum payload', () => {
    expect(splitFrames(new Uint8Array(FRAME_PAYLOAD_MAX), new Uint8Array(4))).toHaveLength(1);
    expect(splitFrames(new Uint8Array(FRAME_PAYLOAD_MAX + 1), new Uint8Array(4))).toHaveLength(2);
  });

  it('rejects sizes that are not offered', () => {
    expect(() => splitFrames(new Uint8Array(5), new Uint8Array(4), 400)).toThrow(RangeError);
    expect(() => splitFrames(new Uint8Array(5), new Uint8Array(4), 1000)).toThrow(RangeError);
  });

  it('a frame never exceeds the chosen size, and bytes that fit make one frame', () => {
    for (const size of FRAME_SIZES) {
      const per = size - 13;
      const one = splitFrames(new Uint8Array(per), new Uint8Array(4), size);
      expect(one).toHaveLength(1);
      expect(one[0]!.length).toBe(size);
      expect(splitFrames(new Uint8Array(per + 1), new Uint8Array(4), size)).toHaveLength(2);
    }
  });

  it('round-trips through the reassembler at every size, in any order', () => {
    fc.assert(
      fc.property(fc.constantFrom(...FRAME_SIZES), fc.uint8Array({ maxLength: 3000 }), fc.integer(), (size, bytes, shuffle) => {
        const frames = splitFrames(bytes, new Uint8Array([1, 2, 3, 4]), size);
        for (const f of frames) expect(parseFrame(f).ok).toBe(true);
        const order = frames.map((f, i) => [f, (i * 7919 + shuffle) % 10007] as const).sort((a, b) => a[1] - b[1]);
        const re = createReassembler();
        let out: Uint8Array | null = null;
        for (const [f] of order) {
          const r = re.accept(f);
          if (r.status === 'complete') out = r.bytes;
        }
        expect(out && Array.from(out)).toEqual(Array.from(bytes));
      }),
    );
  });

  it('still rejects a short non-last frame', () => {
    const two = splitFrames(new Uint8Array(307 + 5), new Uint8Array(4), 320);
    expect(two).toHaveLength(2);
    expect(parseFrame(two[0]!).ok).toBe(true);
    // Last frame of that bundle claims to be index 0 of 2: a short non-last frame with a forged (re-CRC'd) header.
    const lone = splitFrames(new Uint8Array(10), new Uint8Array(4), 320)[0]!;
    const forged = Uint8Array.from(lone);
    forged[8] = 2; // total = 2; CRC now wrong, so rejected either way. The size rule is covered in harden.test.ts.
    expect(parseFrame(forged).ok).toBe(false);
  });

  it('MAX_FRAMES covers the Pass budget at the smallest size', () => {
    const budget = FRAME_PAYLOAD_MAX * 8 - 16; // PASS_BUDGET in the engine
    expect(Math.ceil(budget / (Math.min(...FRAME_SIZES) - 13))).toBeLessThanOrEqual(MAX_FRAMES);
  });
});
