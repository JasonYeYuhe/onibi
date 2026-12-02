import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { FRAME_PAYLOAD_MAX, MAX_FRAMES, createReassembler, frameToText, splitFrames, textToFrame } from './framing';
import { LIMITS } from './types';

const idArb = fc.uint8Array({ minLength: 4, maxLength: 4 });
const bundleArb = fc.uint8Array({ maxLength: FRAME_PAYLOAD_MAX * 5 });

function feed(frames: Uint8Array[]) {
  const r = createReassembler();
  let out: Uint8Array | null = null;
  for (const f of frames) {
    const res = r.accept(f);
    if (res.status === 'complete') out = out ?? res.bytes;
  }
  return { r, out };
}

describe('framing', () => {
  it('frames stay within the size limit and encode to text and back', () => {
    fc.assert(
      fc.property(bundleArb, idArb, (b, id) => {
        for (const f of splitFrames(b, id)) {
          expect(f.length).toBeLessThanOrEqual(LIMITS.frameBytes);
          const t = textToFrame(frameToText(f));
          expect(t.ok).toBe(true);
        }
      }),
    );
  });

  it('P6 any permutation with duplication reassembles the original', () => {
    fc.assert(
      fc.property(bundleArb, idArb, fc.infiniteStream(fc.nat()), (b, id, rnd) => {
        const frames = splitFrames(b, id);
        const seq = [...frames];
        const it = rnd[Symbol.iterator]();
        for (let i = 0; i < frames.length; i++) seq.push(frames[it.next().value as number % frames.length]!);
        seq.sort(() => ((it.next().value as number) % 3) - 1);
        const { r, out } = feed(seq);
        expect(out).toEqual(b);
        expect(r.progress().have).toBe(frames.length);
      }),
    );
  });

  it('P6 frames of two bundles never complete a different bundle', () => {
    fc.assert(
      fc.property(bundleArb, bundleArb, idArb, idArb, fc.infiniteStream(fc.nat()), (a, b, ia, ib, rnd) => {
        fc.pre(ia.some((x, i) => x !== ib[i]));
        const fa = splitFrames(a, ia);
        const fb = splitFrames(b, ib);
        const all = [...fa, ...fb];
        const it = rnd[Symbol.iterator]();
        all.sort(() => ((it.next().value as number) % 3) - 1);
        const { out } = feed(all);
        const first = textToFrame(frameToText(all[0]!));
        const lockedA = first.ok && first.frame.bundleId.every((x, i) => x === ia[i]);
        if (out) expect(out).toEqual(lockedA ? a : b);
      }),
    );
  });

  it('P7 a single corrupted byte is rejected and never alters an assembled bundle', () => {
    fc.assert(
      fc.property(bundleArb, idArb, fc.nat(), fc.integer({ min: 1, max: 255 }), (b, id, pos, x) => {
        const frames = splitFrames(b, id);
        const k = pos % frames.length;
        const bad = frames[k]!.slice();
        const p = pos % bad.length;
        bad[p] = (bad[p]! ^ x) & 0xff;
        const r = createReassembler();
        expect(r.accept(bad).status).toBe('rejected');
        let out: Uint8Array | null = null;
        for (const f of frames) {
          const res = r.accept(f);
          if (res.status === 'complete') out = res.bytes;
        }
        expect(out).toEqual(b);
      }),
    );
  });

  it('hostile frames never throw', () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 800 }), fc.string({ maxLength: 1000 }), (bytes, text) => {
        const r = createReassembler();
        r.accept(bytes);
        r.acceptText(text);
        r.progress();
      }),
    );
  });

  it('rejects a frame count above the cap and an out-of-range index', () => {
    expect(() => splitFrames(new Uint8Array(FRAME_PAYLOAD_MAX * MAX_FRAMES + 1), new Uint8Array(4))).toThrow(RangeError);
    const f = splitFrames(new Uint8Array(10), new Uint8Array(4))[0]!;
    // index 1 of total 1, with a valid CRC, must be rejected
    const bad = f.slice();
    bad[6] = 1;
    expect(createReassembler().accept(bad).status).toBe('rejected');
  });
});
