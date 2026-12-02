// Browser side of the exchange: render each frame to an offscreen canvas, read the pixels back and
// decode them with the production decoder (the one the Catch screen uses). Nothing is passed as text directly.
import { createDecoder, type QrDecoder } from '../../transports/qr/decoder';
import { encodeFrame, type QrMatrix } from '../../transports/qr/encode';
import { drawToCanvas, fitScale } from '../../transports/qr/render';
import type { ExchangeIO } from './exchange';

let decoderPromise: Promise<QrDecoder> | null = null;
/** One decoder for the page. A failed load is not cached, so a retry can succeed. */
export function sharedDecoder(): Promise<QrDecoder> {
  decoderPromise ??= createDecoder().catch((e: unknown) => {
    decoderPromise = null;
    throw e;
  });
  return decoderPromise;
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (ms <= 0 || signal?.aborted) return resolve();
    const id = setTimeout(done, ms);
    function done() {
      clearTimeout(id);
      signal?.removeEventListener('abort', done);
      resolve();
    }
    signal?.addEventListener('abort', done, { once: true });
  });

/** `onShow` receives the matrix being displayed so the sender panel can draw the same QR code. */
export function createBrowserIO(decoder: QrDecoder, onShow: (m: QrMatrix) => void): ExchangeIO {
  const canvas = document.createElement('canvas');
  return {
    async showAndRead(text) {
      const m = encodeFrame(text);
      onShow(m);
      // At least 3 px per module (see the PWA spike results); 404 px gives 4 px at version 19.
      drawToCanvas(canvas, m, Math.max(3, fitScale(m.size, 404)));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('2d canvas unavailable');
      return decoder.decode(ctx.getImageData(0, 0, canvas.width, canvas.height));
    },
    sleep,
    now: () => performance.now(),
  };
}
