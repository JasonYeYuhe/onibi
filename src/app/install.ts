// "Add to home screen": the app has to be on the phone before the blackout. Chromium/Android hands us a
// `beforeinstallprompt` event that we keep until the user taps our own button. iOS Safari never fires it,
// so there we show the manual steps. After `appinstalled`, or when running standalone, nothing is shown.
import { useSyncExternalStore } from 'react';

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type InstallMode = 'prompt' | 'ios' | 'none';

let deferred: InstallEvent | null = null;
let installed = false;
let started = false;
let snapshot: InstallMode = 'none';
const listeners = new Set<() => void>();

const isStandalone = (): boolean =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches === true || (navigator as { standalone?: boolean }).standalone === true);

const isIos = (): boolean =>
  typeof navigator !== 'undefined' &&
  (/iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1));

export function computeMode(): InstallMode {
  if (installed || isStandalone()) return 'none';
  if (deferred) return 'prompt';
  return isIos() ? 'ios' : 'none';
}

function update() {
  const next = computeMode();
  if (next === snapshot) return;
  snapshot = next;
  listeners.forEach((l) => l());
}

/** Call once, as early as possible: the browser may fire the event before React renders. */
export function startInstallWatch(win: Window = window): void {
  if (started) return;
  started = true;
  win.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
    update();
  });
  win.addEventListener('appinstalled', () => {
    installed = true;
    deferred = null;
    update();
  });
  snapshot = computeMode();
}

export async function promptInstall(): Promise<void> {
  const e = deferred;
  if (!e) return;
  deferred = null;
  await e.prompt();
  const choice = await e.userChoice.catch(() => null);
  if (choice?.outcome === 'accepted') installed = true;
  update();
}

export function useInstallMode(): InstallMode {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => snapshot,
    () => 'none',
  );
}

const SEEN_KEY = 'onibi.installCardSeen';
export const installCardSeen = (): boolean => {
  try {
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
};
export const markInstallCardSeen = (): void => {
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* private mode: the card may show again next visit */
  }
};
