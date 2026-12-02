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
  /** Called once per decode attempt, whether or not a code was found (diagnostics). */
  onAttempt?: () => void,
): ScanLoop {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tick = async () => {
    if (stopped) return;
    if (video.readyState >= 2 && video.videoWidth > 0) {
      onAttempt?.();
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

/** What the camera track offers beyond the basics. Torch and zoom are not in the DOM lib types. */
export interface TrackControls {
  torch: boolean;
  zoom: { min: number; max: number; step: number } | null;
}

/** Pure: read a MediaTrackCapabilities-like object defensively. Missing or odd values mean "not offered". */
export function readTrackControls(caps: unknown): TrackControls {
  const c = (caps ?? {}) as { torch?: unknown; zoom?: { min?: unknown; max?: unknown; step?: unknown } };
  const z = c.zoom;
  const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  const zoom =
    z && num(z.min) && num(z.max) && z.max > z.min ? { min: z.min, max: z.max, step: num(z.step) && z.step > 0 ? z.step : 0.1 } : null;
  return { torch: c.torch === true, zoom };
}

/** Controls for the first video track of a stream; nothing offered where getCapabilities is missing. */
export function streamControls(stream: MediaStream | null | undefined): TrackControls {
  const track = stream?.getVideoTracks()[0];
  return readTrackControls(typeof track?.getCapabilities === 'function' ? track.getCapabilities() : null);
}

/** Apply torch and/or zoom to the first video track. Resolves false when the browser refuses. */
export async function applyTrackSettings(
  stream: MediaStream | null | undefined,
  settings: { torch?: boolean; zoom?: number },
): Promise<boolean> {
  const track = stream?.getVideoTracks()[0];
  if (!track) return false;
  try {
    // `advanced` constraints with torch/zoom are not in the DOM lib types.
    await track.applyConstraints({ advanced: [settings] } as unknown as MediaTrackConstraints);
    return true;
  } catch {
    return false;
  }
}
