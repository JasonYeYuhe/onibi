import { useEffect, useRef } from 'react';
import { encodeFrame } from '../../transports/qr/encode';
import { drawToCanvas } from '../../transports/qr/render';
import { defaultQrMax, qrScale } from '../passcatch/helpers';

export interface QrViewProps {
  /** Frame text (base45). */
  text: string;
  /** Accessible name; the code itself cannot be read by assistive tech. */
  label: string;
  /** Largest side in CSS px. Defaults to the viewport width minus padding, capped at 480. */
  maxSize?: number;
}

/** One QR frame on a canvas: black modules on white, quiet zone, integer module scale (min 3 px). */
export function QrView({ text, label, maxSize }: QrViewProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const m = encodeFrame(text);
    drawToCanvas(canvas, m, qrScale(m.size, maxSize ?? defaultQrMax()));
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
