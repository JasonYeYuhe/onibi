export const ZXING_WASM_URL = '/zxing/zxing_reader.wasm';

export interface QrDecoder {
  /** Decoded texts of every QR code found in the image. */
  decode(image: ImageData | HTMLVideoElement | HTMLCanvasElement | ImageBitmap): Promise<string[]>;
  readonly backend: 'native' | 'zxing';
}

export interface DecoderOptions {
  /** Node tests: the wasm bytes, instead of fetching ZXING_WASM_URL. */
  wasmBinary?: ArrayBuffer | Uint8Array;
  /** Force the WASM path even when BarcodeDetector exists. */
  forceWasm?: boolean;
}

interface NativeDetector {
  detect(src: unknown): Promise<{ rawValue: string }[]>;
}
type NativeCtor = new (o: { formats: string[] }) => NativeDetector;

function toImageData(src: unknown): ImageData {
  if ((src as { data?: unknown }).data instanceof Uint8ClampedArray) return src as ImageData; // ImageData or a Node look-alike
  // shortcut: video/canvas/bitmap frames go through a 2d canvas copy; upgrade to OffscreenCanvas if profiling asks.
  const s = src as { videoWidth?: number; videoHeight?: number; width?: number; height?: number };
  const w = s.videoWidth || s.width || 0;
  const h = s.videoHeight || s.height || 0;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2d canvas unavailable');
  ctx.drawImage(src as CanvasImageSource, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

export async function createDecoder(opts: DecoderOptions = {}): Promise<QrDecoder> {
  const Native = (globalThis as { BarcodeDetector?: NativeCtor }).BarcodeDetector;
  if (Native && !opts.forceWasm) {
    try {
      const det = new Native({ formats: ['qr_code'] });
      return {
        backend: 'native',
        async decode(image) {
          return (await det.detect(image)).map((r) => r.rawValue);
        },
      };
    } catch {
      // fall through to WASM
    }
  }
  // Loaded on demand so the ZXing glue stays out of the first-paint bundle; the .wasm is still precached by the service worker.
  const { prepareZXingModule, readBarcodes } = await import('zxing-wasm/reader');
  await prepareZXingModule({
    overrides: opts.wasmBinary
      ? { wasmBinary: opts.wasmBinary as ArrayBuffer }
      : { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? ZXING_WASM_URL : prefix + path) },
    fireImmediately: true,
  });
  return {
    backend: 'zxing',
    async decode(image) {
      const res = await readBarcodes(toImageData(image), { formats: ['QRCode'], tryHarder: true, maxNumberOfSymbols: 1 });
      return res.filter((r) => r.isValid).map((r) => r.text);
    },
  };
}
