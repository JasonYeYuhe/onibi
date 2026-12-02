import type { QrDecoder } from './decoder';

export type CameraErrorCode = 'permission-denied' | 'no-camera' | 'insecure-context' | 'unknown';

export class CameraError extends Error {
  constructor(readonly code: CameraErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'CameraError';
  }
}

/** Must be called from a user gesture (a tap handler). */
export async function openCamera(video: HTMLVideoElement, nav: Navigator = navigator): Promise<MediaStream> {
  if (typeof isSecureContext !== 'undefined' && !isSecureContext) throw new CameraError('insecure-context');
  if (!nav.mediaDevices?.getUserMedia) throw new CameraError('insecure-context', 'mediaDevices unavailable');
  let stream: MediaStream;
  try {
    stream = await nav.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
    });
  } catch (e) {
    const name = (e as { name?: string }).name;
    if (name === 'NotAllowedError' || name === 'SecurityError') throw new CameraError('permission-denied');
    if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'NotReadableError') throw new CameraError('no-camera');
    throw new CameraError('unknown', String(e));
  }
  video.muted = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('muted', '');
  video.srcObject = stream;
  await video.play();
  return stream;
}

export function stopCamera(stream: MediaStream | null | undefined): void {
  stream?.getTracks().forEach((t) => t.stop());
}

export interface ScanLoop {
  stop(): void;
}

/** Decode the video at ~intervalMs; one decode in flight at a time. */
export function startScanLoop(
  video: HTMLVideoElement,
  decoder: QrDecoder,
  onText: (text: string) => void,
  intervalMs = 120,
): ScanLoop {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tick = async () => {
    if (stopped) return;
    if (video.readyState >= 2 && video.videoWidth > 0) {
      try {
        for (const t of await decoder.decode(video)) onText(t);
      } catch {
        // a failed frame is just a missed frame
      }
    }
    if (!stopped) timer = setTimeout(tick, intervalMs);
  };
  timer = setTimeout(tick, 0);
  return {
    stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
    },
  };
}

export interface WakeHandle {
  release(): Promise<void>;
}

/** Keep the screen on during a transfer. Resolves to a no-op handle where unsupported. */
export async function acquireWakeLock(nav: Navigator = navigator): Promise<WakeHandle> {
  try {
    const lock = await nav.wakeLock?.request('screen');
    if (lock) return { release: () => lock.release() };
  } catch {
    // denied (low battery, hidden tab): carry on without it
  }
  return { release: async () => {} };
}
