import { t } from '../i18n';

export interface FlameProps {
  /** 0..1. Scales the flame; 0 is an ember, 1 is full. Values are clamped. */
  progress?: number;
  /** Pixel height at progress 1. */
  size?: number;
  /** Hide from assistive tech when a text label sits next to it. */
  decorative?: boolean;
}

export function clampProgress(p: number): number {
  return Number.isFinite(p) ? Math.min(1, Math.max(0, p)) : 0;
}

export function Flame({ progress = 1, size = 96, decorative = false }: FlameProps) {
  const p = clampProgress(progress);
  const scale = 0.3 + 0.7 * p;
  const percent = Math.round(p * 100);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : t('flame.label', { percent })}
      aria-hidden={decorative ? true : undefined}
    >
      <g transform={`translate(32 60) scale(${scale}) translate(-32 -60)`}>
        <g className="onibi-flicker">
          <path
            d="M32 4c3 12 18 18 18 36a18 18 0 01-36 0c0-8 4-12 7-16 0 6 3 10 7 10-2-9-1-19 4-30z"
            fill="#7fe0c8"
            opacity="0.9"
          />
          <path d="M32 30c2 6 9 9 9 17a9 9 0 01-18 0c0-5 3-7 5-10 0 3 1 5 3 5-1-4-1-8 1-12z" fill="#e8e4d8" />
        </g>
      </g>
    </svg>
  );
}
