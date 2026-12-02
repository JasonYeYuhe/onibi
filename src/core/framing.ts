// Framing: split a bundle into QR-sized frames, text codec (base45), and a reassembler.
// Frame: [ver 1B][bundleId 4B][index u16][total u16][payload][crc32 u32], all big-endian.
import { base45Decode, base45Encode, crc32 } from './bytes';
import { LIMITS } from './types';

export const FRAME_VERSION = 1;
const HEADER = 9;
const CRC = 4;
export const FRAME_PAYLOAD_MAX = LIMITS.frameBytes - HEADER - CRC;
/** Cap on frames per bundle (bundleBytes / payload, rounded up with headroom for the wrapper byte). */
export const MAX_FRAMES = 256;
/** Frame sizes a sender may choose (total bytes per frame, header and CRC included). */
export const FRAME_SIZES = [320, 480, 627] as const;
const FRAME_OVERHEAD = HEADER + CRC;
/** Non-last frames must carry exactly one of these payload sizes: a short one is foreign or forged. */
const FULL_PAYLOADS: readonly number[] = [...FRAME_SIZES.map((n) => n - FRAME_OVERHEAD), FRAME_PAYLOAD_MAX];

export type FrameError = 'size' | 'version' | 'crc' | 'index' | 'text';
export interface Frame {
  bundleId: Uint8Array;
  index: number;
  total: number;
  payload: Uint8Array;
}
export type FrameResult = { ok: true; frame: Frame } | { ok: false; error: FrameError };

/** Throws RangeError on caller misuse (bad bundle id length, or input needing more than MAX_FRAMES frames). */
export function splitFrames(
  bundleBytes: Uint8Array,
  bundleId4: Uint8Array,
  maxFrameBytes: number = LIMITS.frameBytes,
): Uint8Array[] {
  if (bundleId4.length !== 4) throw new RangeError('bundleId must be 4 bytes');
  const per = maxFrameBytes - FRAME_OVERHEAD;
  if (!Number.isInteger(maxFrameBytes) || per < 1 || maxFrameBytes > LIMITS.frameBytes) throw new RangeError('bad frame size');
  if (maxFrameBytes !== LIMITS.frameBytes && !FRAME_SIZES.includes(maxFrameBytes as never)) throw new RangeError('bad frame size');
  const total = Math.max(1, Math.ceil(bundleBytes.length / per));
  if (total > MAX_FRAMES) throw new RangeError('bundle too large');
  const frames: Uint8Array[] = [];
  for (let i = 0; i < total; i++) {
    frames.push(encodeFrame({ bundleId: bundleId4, index: i, total, payload: bundleBytes.subarray(i * per, (i + 1) * per) }));
  }
  return frames;
}

export function frameToText(frame: Uint8Array): string {
  return base45Encode(frame);
}

export function parseFrame(bytes: Uint8Array): FrameResult {
  if (bytes.length < HEADER + CRC || bytes.length > LIMITS.frameBytes) return { ok: false, error: 'size' };
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = bytes.length - CRC;
  if (v.getUint32(end) !== crc32(bytes.subarray(0, end))) return { ok: false, error: 'crc' };
  if (bytes[0] !== FRAME_VERSION) return { ok: false, error: 'version' };
  const index = v.getUint16(5);
  const total = v.getUint16(7);
  if (total < 1 || total > MAX_FRAMES || index >= total) return { ok: false, error: 'index' };
  // Every frame but the last is full at one of the sender's chosen sizes; a short one is foreign or forged.
  if (index < total - 1 && !FULL_PAYLOADS.includes(end - HEADER)) return { ok: false, error: 'size' };
  return {
    ok: true,
    frame: { bundleId: bytes.slice(1, 5), index, total, payload: bytes.slice(HEADER, end) },
  };
}

export function textToFrame(text: string): FrameResult {
  if (text.length > Math.ceil((LIMITS.frameBytes * 3) / 2) + 2) return { ok: false, error: 'text' };
  const d = base45Decode(text);
  return d.ok ? parseFrame(d.bytes) : { ok: false, error: 'text' };
}

export type AcceptResult =
  | { status: 'accepted' | 'duplicate' | 'foreign' }
  | { status: 'complete'; bytes: Uint8Array }
  | { status: 'rejected'; error: FrameError };

export interface Progress {
  have: number;
  total: number;
  bundleId: Uint8Array | null;
}

export interface Reassembler {
  accept(frame: Uint8Array): AcceptResult;
  acceptText(text: string): AcceptResult;
  progress(): Progress;
  reset(): void;
}

export function createReassembler(): Reassembler {
  let bundleId: Uint8Array | null = null;
  let total = 0;
  let parts = new Map<number, Uint8Array>();
  let done = false;

  const sameId = (a: Uint8Array, b: Uint8Array) => a.every((x, i) => x === b[i]);

  function accept(bytes: Uint8Array): AcceptResult {
    const r = parseFrame(bytes);
    if (!r.ok) return { status: 'rejected', error: r.error };
    const f = r.frame;
    if (bundleId === null) {
      bundleId = f.bundleId;
      total = f.total;
    } else if (!sameId(bundleId, f.bundleId) || f.total !== total) {
      return { status: 'foreign' };
    }
    if (done || parts.has(f.index)) return { status: 'duplicate' };
    parts.set(f.index, f.payload);
    if (parts.size < total) return { status: 'accepted' };
    let len = 0;
    for (const p of parts.values()) len += p.length;
    const out = new Uint8Array(len);
    let o = 0;
    for (let i = 0; i < total; i++) {
      const p = parts.get(i) as Uint8Array;
      out.set(p, o);
      o += p.length;
    }
    done = true;
    return { status: 'complete', bytes: out };
  }

  return {
    accept,
    acceptText(text) {
      const r = textToFrame(text);
      return r.ok ? accept(encodeFrame(r.frame)) : { status: 'rejected', error: r.error };
    },
    progress: () => ({ have: parts.size, total, bundleId }),
    reset() {
      bundleId = null;
      total = 0;
      parts = new Map();
      done = false;
    },
  };
}

function encodeFrame(f: Frame): Uint8Array {
  const out = new Uint8Array(HEADER + f.payload.length + CRC);
  const v = new DataView(out.buffer);
  out[0] = FRAME_VERSION;
  out.set(f.bundleId, 1);
  v.setUint16(5, f.index);
  v.setUint16(7, f.total);
  out.set(f.payload, HEADER);
  v.setUint32(HEADER + f.payload.length, crc32(out.subarray(0, HEADER + f.payload.length)));
  return out;
}
