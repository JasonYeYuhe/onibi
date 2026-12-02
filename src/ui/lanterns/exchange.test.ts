import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { createLantern } from '../../app/engine';
import type { Env, Lantern } from '../../app/engine.types';
import { memoryPersistence } from '../../storage/memory';
import { createDecoder, type QrDecoder } from '../../transports/qr/decoder';
import { encodeFrame } from '../../transports/qr/encode';
import { renderPixels } from '../../transports/qr/render';
import { runExchange, type ExchangeIO } from './exchange';
import { frameDwellMs, MAX_TOTAL_MS, MIN_TOTAL_MS } from './pacing';
import { IDLE, reduce, type Phase, type PhaseEvent } from './phase';

let decoder: QrDecoder;
beforeAll(async () => {
  decoder = await createDecoder({
    forceWasm: true,
    wasmBinary: readFileSync('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm'),
  });
});

let counter = 0;
const env = (): Env => ({
  now: () => 1_800_000_000,
  random: (n) => Uint8Array.from({ length: n }, (_, i) => (i * 7 + ++counter) & 255),
});
const make = (): Promise<Lantern> => createLantern(env(), memoryPersistence());

/** Same path as the browser: encode, render pixels, decode with ZXing, no shortcut through the text. */
const nodeIO = (log: string[]): ExchangeIO => ({
  async showAndRead(text) {
    const out = await decoder.decode(renderPixels(encodeFrame(text), 4) as unknown as ImageData);
    log.push(...out);
    return out;
  },
  sleep: async () => {},
  now: () => 0,
});

describe('Two Lanterns exchange with the real QR decoder', () => {
  it('passes a flame from A to B through rendered QR pixels', async () => {
    const a = await make();
    const b = await make();
    const k = await a.kindle({ kind: 'safe', body: 'We are safe. 無事です。', name: 'A', place: 'Hall' });
    expect(k.ok).toBe(true);
    let phase: Phase = IDLE;
    const seen: string[] = [];
    const ok = await runExchange(a, b, 'a', nodeIO(seen), { dispatch: (e: PhaseEvent) => (phase = reduce(phase, e)) });
    expect(ok).toBe(true);
    expect(seen.length).toBeGreaterThan(0);
    expect(phase).toMatchObject({ kind: 'done', addedIds: [k.ok ? k.message.id : ''] });
    expect(phase).toMatchObject({ kind: 'done', added: 1, rejected: 0 });
    expect(b.items().map((i) => i.text)).toEqual(['We are safe. 無事です。']);
    expect(b.items()[0]?.signatureValid).toBe(true);
    expect(b.items()[0]?.mine).toBe(false);
  }, 60_000);

  it('passes back the other way and sealed text stays sealed', async () => {
    const a = await make();
    const b = await make();
    await b.kindle({ kind: 'safe', body: 'secret', passphrase: 'ume 合言葉' });
    const ok = await runExchange(b, a, 'b', nodeIO([]), { dispatch: () => {} });
    expect(ok).toBe(true);
    const item = a.items()[0];
    expect(item?.sealed).toBe(true);
    expect(item?.text).toBeNull();
    expect(await a.openSealed(item!.id, 'ume 合言葉')).not.toBeNull();
  }, 60_000);

  it('fails kindly when there is nothing to pass', async () => {
    const a = await make();
    const b = await make();
    let phase: Phase = IDLE;
    const ok = await runExchange(a, b, 'a', nodeIO([]), { dispatch: (e) => (phase = reduce(phase, e)) });
    expect(ok).toBe(false);
    expect(phase).toEqual({ kind: 'failed', from: 'a', reason: 'nothing' });
  });

  it('fails as incomplete when the decoder sees nothing', async () => {
    const a = await make();
    const b = await make();
    await a.kindle({ kind: 'safe', body: 'x' });
    let phase: Phase = IDLE;
    const blind: ExchangeIO = { ...nodeIO([]), showAndRead: async () => [] };
    expect(await runExchange(a, b, 'a', blind, { dispatch: (e) => (phase = reduce(phase, e)), maxRounds: 1 })).toBe(false);
    expect(phase).toMatchObject({ kind: 'failed', reason: 'incomplete' });
    expect(b.items()).toHaveLength(0);
  });
});

describe('pacing', () => {
  it('keeps the whole pass between 3 and 6 seconds for common frame counts', () => {
    for (let n = 1; n <= 40; n++) {
      const total = n * frameDwellMs(n);
      expect(total).toBeGreaterThanOrEqual(MIN_TOTAL_MS - n);
      expect(total).toBeLessThanOrEqual(MAX_TOTAL_MS + n);
    }
  });
  it('never returns less than the floor, even for silly input', () => {
    expect(frameDwellMs(0)).toBeGreaterThan(0);
    expect(frameDwellMs(10_000)).toBe(100);
  });
});

describe('phase machine', () => {
  it('ignores progress events when idle and resets', () => {
    expect(reduce(IDLE, { type: 'progress', have: 1, total: 2 })).toBe(IDLE);
    const p = reduce(IDLE, { type: 'start', from: 'a', frames: 3 });
    expect(reduce(reduce(p, { type: 'fail', reason: 'error' }), { type: 'reset' })).toBe(IDLE);
  });
});
