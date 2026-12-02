import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { playFrames } from '../../transports/qr/player';
import { frameCounterText } from '../passcatch/helpers';
import { QrView } from './QrView';

export interface QrLoopProps {
  frames: readonly string[];
  fps: number;
  maxSize?: number;
}

/** Plays frames in a loop with a visible "frame n of N" counter and a progress bar. */
export function QrLoop({ frames, fps, maxSize }: QrLoopProps) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (frames.length === 0) return;
    setIndex(0);
    const player = playFrames(frames, fps, (_text, i) => setIndex(i));
    return () => player.stop();
  }, [frames, fps]);

  const total = frames.length;
  if (total === 0) return null;
  const i = Math.min(index, total - 1);
  const counter = frameCounterText(i, total);
  return (
    <div className="flex flex-col gap-3">
      <QrView text={frames[i] as string} label={t('pass.qr.label', { frame: counter })} maxSize={maxSize} />
      <p className="text-center font-mono text-lg tabular-nums" aria-live="off">
        {counter}
      </p>
      <div
        role="progressbar"
        aria-label={t('pass.progress')}
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={i + 1}
        aria-valuetext={counter}
        className="h-2 w-full overflow-hidden rounded-full bg-white/15"
      >
        <div className="h-full bg-fire" style={{ width: `${((i + 1) / total) * 100}%` }} />
      </div>
    </div>
  );
}
