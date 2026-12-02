import { useCallback, useEffect, useRef, useState } from 'react';
import { t } from '../../i18n';
import {
  acquireWakeLock, applyTrackSettings, openCamera, startScanLoop, stopCamera, streamControls,
  type ScanLoop, type TrackControls, type WakeHandle,
} from '../../transports/qr/camera';
import { createDecoder, type QrDecoder } from '../../transports/qr/decoder';
import { Button } from '../Button';
import { cameraErrorKey } from '../passcatch/helpers';

export interface ScannerProps {
  /** Called with every decoded QR text. May fire many times for the same code. */
  onText: (text: string) => void;
  /** Reports whether the camera is running, so a screen can adapt. */
  onActiveChange?: (active: boolean) => void;
  /** Which decoder is in use, once it is loaded (diagnostics). */
  onDecoder?: (backend: QrDecoder['backend']) => void;
  /** Called on every decode attempt (diagnostics). Must be cheap. */
  onAttempt?: () => void;
  /** True while a camera or decoder error is showing, so a screen can drop its "waiting" text. */
  onFailedChange?: (failed: boolean) => void;
}

/** Camera view with an explicit Start button (a user gesture), recovery messages and wake lock. */
export function Scanner({ onText, onActiveChange, onDecoder, onAttempt, onFailedChange }: ScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const loopRef = useRef<ScanLoop | null>(null);
  const wakeRef = useRef<WakeHandle | null>(null);
  const decoderRef = useRef<QrDecoder | null>(null);
  const textRef = useRef(onText);
  textRef.current = onText;
  const attemptRef = useRef(onAttempt);
  attemptRef.current = onAttempt;
  const [controls, setControls] = useState<TrackControls>({ torch: false, zoom: null });
  const [torchOn, setTorchOn] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [state, setState] = useState<'idle' | 'starting' | 'running'>('idle');
  const [error, setError] = useState<string | null>(null);

  const stop = useCallback(() => {
    loopRef.current?.stop();
    loopRef.current = null;
    stopCamera(streamRef.current);
    streamRef.current = null;
    void wakeRef.current?.release();
    wakeRef.current = null;
    setControls({ torch: false, zoom: null });
    setTorchOn(false);
    setState('idle');
  }, []);

  useEffect(() => () => stop(), [stop]);
  useEffect(() => onActiveChange?.(state === 'running'), [state, onActiveChange]);
  useEffect(() => onFailedChange?.(error !== null), [error, onFailedChange]);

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
    onDecoder?.(decoderRef.current.backend);
    wakeRef.current = await acquireWakeLock();
    loopRef.current = startScanLoop(video, decoderRef.current, (text) => textRef.current(text), 120, () => attemptRef.current?.());
    const caps = streamControls(streamRef.current);
    setControls(caps);
    if (caps.zoom) setZoom(caps.zoom.min);
    setState('running');
  };

  const toggleTorch = async () => {
    const next = !torchOn;
    if (await applyTrackSettings(streamRef.current, { torch: next })) setTorchOn(next);
  };
  const changeZoom = async (v: number) => {
    setZoom(v);
    await applyTrackSettings(streamRef.current, { zoom: v });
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
      {state === 'running' && controls.torch && (
        <Button variant="quiet" aria-pressed={torchOn} onClick={() => void toggleTorch()}>
          {t('scanner.torch')}: {torchOn ? t('settings.on') : t('settings.off')}
        </Button>
      )}
      {state === 'running' && controls.zoom && (
        <label className="flex flex-col gap-2">
          <span className="font-mono">{t('scanner.zoom', { n: zoom.toFixed(1) })}</span>
          <input
            type="range"
            min={controls.zoom.min}
            max={controls.zoom.max}
            step={controls.zoom.step}
            value={zoom}
            onChange={(e) => void changeZoom(Number(e.target.value))}
            className="h-12 w-full"
          />
        </label>
      )}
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
