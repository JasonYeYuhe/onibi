import { useCallback, useEffect, useRef, useState } from 'react';
import { t } from '../../i18n';
import { acquireWakeLock, openCamera, startScanLoop, stopCamera, type ScanLoop, type WakeHandle } from '../../transports/qr/camera';
import { createDecoder, type QrDecoder } from '../../transports/qr/decoder';
import { Button } from '../Button';
import { cameraErrorKey } from '../passcatch/helpers';

export interface ScannerProps {
  /** Called with every decoded QR text. May fire many times for the same code. */
  onText: (text: string) => void;
  /** Reports whether the camera is running, so a screen can adapt. */
  onActiveChange?: (active: boolean) => void;
}

/** Camera view with an explicit Start button (a user gesture), recovery messages and wake lock. */
export function Scanner({ onText, onActiveChange }: ScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const loopRef = useRef<ScanLoop | null>(null);
  const wakeRef = useRef<WakeHandle | null>(null);
  const decoderRef = useRef<QrDecoder | null>(null);
  const textRef = useRef(onText);
  textRef.current = onText;
  const [state, setState] = useState<'idle' | 'starting' | 'running'>('idle');
  const [error, setError] = useState<string | null>(null);

  const stop = useCallback(() => {
    loopRef.current?.stop();
    loopRef.current = null;
    stopCamera(streamRef.current);
    streamRef.current = null;
    void wakeRef.current?.release();
    wakeRef.current = null;
    setState('idle');
  }, []);

  useEffect(() => () => stop(), [stop]);
  useEffect(() => onActiveChange?.(state === 'running'), [state, onActiveChange]);

  const start = async () => {
    const video = videoRef.current;
    if (!video || state !== 'idle') return;
    setError(null);
    setState('starting');
    try {
      // The camera is opened first, inside the tap, so the browser accepts it as a user gesture.
      streamRef.current = await openCamera(video);
    } catch (e) {
      setError(cameraErrorKey(e));
      setState('idle');
      return;
    }
    try {
      decoderRef.current ??= await createDecoder();
    } catch {
      stopCamera(streamRef.current);
      streamRef.current = null;
      setError('scanner.decoder.error');
      setState('idle');
      return;
    }
    wakeRef.current = await acquireWakeLock();
    loopRef.current = startScanLoop(video, decoderRef.current, (text) => textRef.current(text));
    setState('running');
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-black">
        <video
          ref={videoRef}
          playsInline
          muted
          aria-label={t('scanner.video.label')}
          className={`aspect-square w-full object-cover ${state === 'running' ? '' : 'hidden'}`}
        />
      </div>
      {error && (
        <p role="alert" className="rounded-xl border border-fire/40 bg-white/5 px-4 py-3">
          {t(error)}
        </p>
      )}
      {state === 'starting' && <p role="status">{t('scanner.loading')}</p>}
      {state === 'running' && <p role="status">{t('scanner.running')}</p>}
      {state === 'running' ? (
        <Button variant="quiet" onClick={stop}>
          {t('scanner.stop')}
        </Button>
      ) : (
        <Button onClick={() => void start()} disabled={state === 'starting'}>
          {t('scanner.start')}
        </Button>
      )}
    </div>
  );
}
