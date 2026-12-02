// M0 spike: pixel-level QR round trip with the production decoder (zxing-wasm).
import { readFileSync } from 'node:fs';
import { encode } from 'uqr';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';

await prepareZXingModule({
  overrides: { wasmBinary: readFileSync('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm') },
  fireImmediately: true,
});

const ALNUM = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
const rnd = (n) => Array.from({ length: n }, () => ALNUM[Math.floor(Math.random() * 45)]).join('');

function render(matrix, scale, quiet) {
  const n = matrix.length, size = (n + quiet * 2) * scale;
  const data = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (matrix[y][x])
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      const i = (((y + quiet) * scale + dy) * size + (x + quiet) * scale + dx) * 4;
      data[i] = data[i + 1] = data[i + 2] = 0;
    }
  return { data, width: size, height: size, colorSpace: 'srgb' };
}

for (const ecc of ['L', 'M', 'Q']) {
  for (const chars of [300, 600, 900, 1200, 1800, 2400]) {
    const s = rnd(chars);
    const q = encode(s, { ecc, border: 0 });
    const m = q.data, n = q.size, version = q.version;
    const img = render(m, 4, 4);
    const t = performance.now();
    const res = await readBarcodes(img, { formats: ['QRCode'], tryHarder: true });
    const ms = (performance.now() - t).toFixed(0);
    console.log(`ecc=${ecc} chars=${chars} ~bytes=${Math.floor(chars * 11 / 8)} version=${version} modules=${n} ok=${res[0]?.text === s} ${ms}ms`);
  }
}
