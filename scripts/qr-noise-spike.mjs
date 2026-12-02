// Phone-like decode trials: scale 2/3/4 px per module, 1 px box blur, 10% pixel noise.
import { readFileSync } from 'node:fs';
import { encode } from 'uqr';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';

await prepareZXingModule({
  overrides: { wasmBinary: readFileSync('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm') },
  fireImmediately: true,
});
const ALNUM = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
const rnd = (n) => Array.from({ length: n }, () => ALNUM[Math.floor(Math.random() * 45)]).join('');

function render(matrix, scale, quiet = 4) {
  const n = matrix.length, size = (n + quiet * 2) * scale;
  const data = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (matrix[y][x])
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      const i = (((y + quiet) * scale + dy) * size + (x + quiet) * scale + dx) * 4;
      data[i] = data[i + 1] = data[i + 2] = 0;
    }
  return { data, width: size, height: size, colorSpace: 'srgb' };
}
function blur(img) { // 3x3 box blur (1 px radius)
  const { data, width: w, height: h } = img, out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0, c = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      s += data[(yy * w + xx) * 4]; c++;
    }
    const i = (y * w + x) * 4; out[i] = out[i + 1] = out[i + 2] = s / c; out[i + 3] = 255;
  }
  return { ...img, data: out };
}
function noise(img, p) { // 10% of pixels replaced by random gray
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) if (Math.random() < p) d[i] = d[i + 1] = d[i + 2] = Math.floor(Math.random() * 256);
  return img;
}

function additive(img, amp) { // every pixel shifted by uniform noise in [-amp, amp]
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, d[i] + (Math.random() * 2 - 1) * amp));
  return img;
}
const MODELS = {
  'salt10%': (img) => noise(img, 0.1),
  'add+-60': (img) => additive(img, 60),
  'add+-100': (img) => additive(img, 100),
};
const TRIALS = Number(process.env.TRIALS ?? 50);
for (const [name, model] of Object.entries(MODELS)) {
  console.log(`noise model ${name}, 1 px blur first`);
  for (const chars of [400, 600, 860]) {
    const q = encode(rnd(chars), { ecc: 'M', border: 0 });
    const row = [`chars=${chars} version=${q.version} modules=${q.size}`];
    for (const scale of [2, 3, 4]) {
      let ok = 0;
      for (let t = 0; t < TRIALS; t++) {
        const s = rnd(chars);
        const m = encode(s, { ecc: 'M', border: 0 }).data;
        const res = await readBarcodes(model(blur(render(m, scale))), { formats: ['QRCode'], tryHarder: true });
        if (res[0]?.text === s) ok++;
      }
      row.push(`${scale}px=${ok}/${TRIALS}`);
    }
    console.log(row.join('  '));
  }
}
