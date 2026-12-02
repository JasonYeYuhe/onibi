// Pure helpers for the Pass, Catch and Scanner screens.
import { t } from '../../i18n';
import { encodeFrame } from '../../transports/qr/encode';
import { fitScale, QUIET_ZONE } from '../../transports/qr/render';

export const MIN_MODULE_PX = 3;

/** Integer module scale: as large as `available` CSS px allows, never below MIN_MODULE_PX. */
export function qrScale(size: number, available: number): number {
  return Math.max(MIN_MODULE_PX, fitScale(size, Math.max(0, available), QUIET_ZONE));
}

/** "frame 3 of 9" for a zero-based index. */
export function frameCounterText(index: number, total: number): string {
  return t('pass.frame', { n: Math.min(total, Math.max(0, index) + 1), total });
}

/** "4 of 9 frames". */
export function haveTotalText(have: number, total: number): string {
  return t('catch.progress', { have, total });
}

/** 0..1 fraction; 0 when the total is unknown. */
export function ratio(have: number, total: number): number {
  return total > 0 && Number.isFinite(have) ? Math.min(1, Math.max(0, have / total)) : 0;
}

/** i18n key for a camera failure; always a key, never a dead end. */
export function cameraErrorKey(e: unknown): string {
  const code = (e as { code?: string } | null)?.code;
  switch (code) {
    case 'permission-denied':
    case 'no-camera':
    case 'insecure-context':
      return `scanner.error.${code}`;
    default:
      return 'scanner.error.unknown';
  }
}

/** Count items per kind, in first-seen order. */
export function countKinds(kinds: readonly string[]): { kind: string; count: number }[] {
  const m = new Map<string, number>();
  for (const k of kinds) m.set(k, (m.get(k) ?? 0) + 1);
  return [...m].map(([kind, count]) => ({ kind, count }));
}

/** Default largest side of a QR on screen, in CSS px: the viewport width minus padding, between 200 and 480. */
export function defaultQrMax(viewportWidth: number = typeof window === 'undefined' ? 408 : window.innerWidth): number {
  return Math.max(200, Math.min(480, viewportWidth - 48));
}

export interface QrLayout {
  version: number;
  /** Modules per side, without the quiet zone. */
  modules: number;
  /** CSS pixels per module. */
  scale: number;
  /** Side of the drawn canvas in CSS px, quiet zone included. */
  px: number;
}

/** How a frame text will be drawn: QR version, module count and the integer module size in CSS px. */
export function qrLayout(text: string, available: number = defaultQrMax()): QrLayout {
  const m = encodeFrame(text);
  const scale = qrScale(m.size, available);
  return { version: m.version, modules: m.size, scale, px: (m.size + QUIET_ZONE * 2) * scale };
}

/** Bytes carried by a base45 text: every 3 characters carry 2 bytes, a leftover pair carries 1. */
export function base45Bytes(text: string): number {
  return Math.floor(text.length / 3) * 2 + (text.length % 3 === 2 ? 1 : 0);
}
