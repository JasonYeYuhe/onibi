import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { createDecoder, type QrDecoder } from './decoder';
import { encodeFrame } from './encode';
import { renderPixels } from './render';

const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
const frameText = (min: number, max: number) =>
  fc.array(fc.constantFrom(...ALPHABET.split('')), { minLength: min, maxLength: max }).map((a) => a.join(''));

let decoder: QrDecoder;
beforeAll(async () => {
  decoder = await createDecoder({
    forceWasm: true,
    wasmBinary: readFileSync('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm'),
  });
});

const roundTrip = async (text: string) => {
  const img = renderPixels(encodeFrame(text), 4);
  return decoder.decode(img as unknown as ImageData);
};

describe('P14 real QR round trip', () => {
  it('random frames decode to the same text', async () => {
    await fc.assert(
      fc.asyncProperty(frameText(1, 860), async (text) => {
        // a lone trailing space is legal in alphanumeric mode but ZXing may trim it; frames never end in one
        const t = text.trimEnd() || 'A';
        expect(await roundTrip(t)).toEqual([t]);
      }),
      { numRuns: 25 },
    );
  }, 120_000);

  it('maximum-size frames (860 chars) decode', async () => {
    await fc.assert(
      fc.asyncProperty(frameText(860, 860), async (text) => {
        const t = text.trimEnd() || 'A';
        expect(await roundTrip(t)).toEqual([t]);
      }),
      { numRuns: 10 },
    );
  }, 120_000);
});
