import { useEffect, useRef } from 'react';
import { encodeFrame } from '../../transports/qr/encode';
import { drawToCanvas } from '../../transports/qr/render';
import { qrScale } from '../passcatch/helpers';

export interface QrViewProps {
  /** Frame text (base45). */
  text: string;
  /** Accessible name; the code itself cannot be read by assistive tech. */
  label: string;
  /** Largest side in CSS px. Defaults to the viewport width minus padding, capped at 480. */
  maxSize?: number;
}

function defaultMax(): number {
  const w = typeof window === 'undefined' ? 360 : window.innerWidth - 48;
  return Math.max(200, Math.min(480, w));
}

/** One QR frame on a canvas: black modules on white, quiet zone, integer module scale (min 3 px). */
export function QrView({ text, label, maxSize }: QrViewProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const m = encodeFrame(text);
    drawToCanvas(canvas, m, qrScale(m.size, maxSize ?? defaultMax()));
  }, [text, maxSize]);
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={label}
      className="mx-auto block max-w-full rounded-lg bg-white"
      style={{ imageRendering: 'pixelated' }}
    />
  );
}
