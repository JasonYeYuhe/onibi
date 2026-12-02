import { describe, expect, it } from 'vitest';
import { base45Decode } from '../core/bytes';
import { MAX_FRAMES } from '../core/framing';
import { memoryPersistence } from '../storage/memory';
import { createLantern, DEFAULT_SETTINGS, PASS_BUDGET } from './engine';
import type { LanternSettings } from './engine.types';
import { fakeEnv } from './engine.testkit';

const frameLen = (text: string): number => {
  const d = base45Decode(text);
  if (!d.ok) throw new Error('bad frame');
  return d.bytes.length;
};
const SIZES = [320, 480, 627] as const;

async function withMessages(size: LanternSettings['frameBytes'], count: number, body: string) {
  const l = await createLantern(fakeEnv(7), memoryPersistence(), { frameBytes: size });
  for (let i = 0; i < count; i++) await l.kindle({ kind: 'safe', body: `${i} ${body}`, name: `n${i}`, place: 'Hall' });
  return l;
}

describe('frameBytes setting', () => {
  it('defaults to 480', () => {
    expect(DEFAULT_SETTINGS.frameBytes).toBe(480);
  });

  it('migrates settings saved before the field existed', async () => {
    const p = memoryPersistence();
    const first = await createLantern(fakeEnv(1), p);
    await first.updateSettings({ fps: 5 });
    await first.flush();
    const saved = (await p.load())!;
    const old: Partial<LanternSettings> = { ...saved.settings };
    delete old.frameBytes;
    await p.save({ ...saved, settings: old as LanternSettings });
    const l = await createLantern(fakeEnv(1), p);
    expect(l.settings().frameBytes).toBe(480);
  });

  it('replaces a damaged stored or patched value with the default', async () => {
    const l = await createLantern(fakeEnv(1), memoryPersistence());
    await l.updateSettings({ frameBytes: 999 as never });
    expect(l.settings().frameBytes).toBe(480);
  });

  it('persists a chosen size', async () => {
    const p = memoryPersistence();
    const l = await createLantern(fakeEnv(1), p);
    await l.updateSettings({ frameBytes: 320 });
    await l.flush();
    expect((await createLantern(fakeEnv(1), p)).settings().frameBytes).toBe(320);
  });

  it.each(SIZES)('one short message is one frame at %i bytes, and no frame is longer', async (size) => {
    const l = await withMessages(size, 1, 'I am safe');
    const { frames } = l.preparePass();
    expect(frames).toHaveLength(1);
    expect(frameLen(frames[0]!)).toBeLessThanOrEqual(size);
  });

  it('a full Pass needs more frames at 320 than at 627, never exceeds the size, and still fits MAX_FRAMES', async () => {
    const body = Array.from({ length: 110 }, (_, i) => String.fromCodePoint(0x4e00 + i * 37)).join('');
    const small = (await withMessages(320, 40, body)).preparePass().frames;
    const big = (await withMessages(627, 40, body)).preparePass().frames;
    expect(small.length).toBeGreaterThan(big.length);
    expect(small.length).toBeLessThanOrEqual(MAX_FRAMES);
    for (const f of small) expect(frameLen(f)).toBeLessThanOrEqual(320);
    expect(Math.ceil(PASS_BUDGET / (320 - 13))).toBeLessThanOrEqual(MAX_FRAMES);
  });

  it('a maximum-length message needs several frames at 320 and arrives intact', async () => {
    // Distinct characters, so deflate cannot shrink the message below one 320-byte frame.
    const body = Array.from({ length: 118 }, (_, i) => String.fromCodePoint(0x4e00 + i * 37)).join('');
    const a = await withMessages(320, 1, body);
    const b = await createLantern(fakeEnv(8), memoryPersistence());
    const { frames } = a.preparePass();
    expect(frames.length).toBeGreaterThan(1);
    const c = b.startCatch();
    const last = frames.map((f) => c.accept(f)).at(-1);
    expect(last?.status).toBe('complete');
    expect(b.items()).toHaveLength(1);
  });

  it('a phone receives bundles sent at any size', async () => {
    for (const size of SIZES) {
      const a = await withMessages(size, 12, 'z'.repeat(150));
      const b = await createLantern(fakeEnv(9), memoryPersistence(), { frameBytes: 627 });
      const c = b.startCatch();
      expect(a.preparePass().frames.map((f) => c.accept(f).status).at(-1)).toBe('complete');
    }
  });
});
