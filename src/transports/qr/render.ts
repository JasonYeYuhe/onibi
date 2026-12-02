import type { QrMatrix } from './encode';

export const QUIET_ZONE = 4;

export interface PixelImage {
  data: Uint8ClampedArray;
  width: number;
  height: number;
  colorSpace: 'srgb';
}

/** Matrix -> opaque black-on-white RGBA pixels with a quiet zone and an integer module scale. */
export function renderPixels(m: Pick<QrMatrix, 'matrix' | 'size'>, scale: number, quiet = QUIET_ZONE): PixelImage {
  if (!Number.isInteger(scale) || scale < 1) throw new RangeError('scale must be a positive integer');
  const side = (m.size + quiet * 2) * scale;
  const data = new Uint8ClampedArray(side * side * 4).fill(255);
  for (let y = 0; y < m.size; y++) {
    const row = m.matrix[y];
    if (!row) continue;
    for (let x = 0; x < m.size; x++) {
      if (!row[x]) continue;
      for (let dy = 0; dy < scale; dy++) {
        let i = (((y + quiet) * scale + dy) * side + (x + quiet) * scale) * 4;
        for (let dx = 0; dx < scale; dx++, i += 4) data[i] = data[i + 1] = data[i + 2] = 0;
      }
    }
  }
  return { data, width: side, height: side, colorSpace: 'srgb' };
}

/** Largest integer scale at which the QR (with quiet zone) fits a square of `available` CSS pixels. */
export function fitScale(size: number, available: number, quiet = QUIET_ZONE): number {
  return Math.max(1, Math.floor(available / (size + quiet * 2)));
}

/** Draw a matrix on a canvas, resizing it to the exact pixel size. Integer scale keeps modules crisp. */
export function drawToCanvas(canvas: HTMLCanvasElement, m: Pick<QrMatrix, 'matrix' | 'size'>, scale: number): void {
  const img = renderPixels(m, scale);
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2d canvas unavailable');
  ctx.putImageData(new ImageData(img.data as Uint8ClampedArray<ArrayBuffer>, img.width, img.height), 0, 0);
}
