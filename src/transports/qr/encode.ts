import { encode } from 'uqr';

export interface QrMatrix {
  /** matrix[y][x] is true for a dark module. No quiet zone. */
  matrix: boolean[][];
  /** Modules per side. */
  size: number;
  version: number;
}

/**
 * Frame text -> QR matrix, ECC M. Text drawn from the base45 alphabet is encoded
 * by uqr in alphanumeric mode (5.5 bits per character).
 */
export function encodeFrame(text: string): QrMatrix {
  const q = encode(text, { ecc: 'M', border: 0 });
  return { matrix: q.data, size: q.size, version: q.version };
}
