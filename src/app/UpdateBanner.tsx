import { useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { t } from '../i18n';
import { useLocale } from './useLocale';

/**
 * Registers the service worker and offers a new version instead of swapping it in silently.
 * Reloading on its own would be wrong here: it could cut a QR transfer in half. The user decides.
 */
export function UpdateBanner() {
  const [update, setUpdate] = useState<null | (() => Promise<void>)>(null);
  const [offlineReady, setOfflineReady] = useState(false);
  useLocale();

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh: () => setUpdate(() => () => updateSW(true)),
      onOfflineReady: () => setOfflineReady(true),
      onRegisteredSW: (_url, reg) => {
        // A lantern may stay open for days; look for a new version every hour while online.
        if (reg) setInterval(() => { if (navigator.onLine) void reg.update(); }, 60 * 60 * 1000);
      },
    });
  }, []);

  if (update) {
    return (
      <div role="status" className="fixed inset-x-0 top-0 z-50 border-b border-fire/40 bg-night/95 px-4 py-3">
        <div className="mx-auto flex max-w-xl flex-wrap items-center gap-3">
          <p className="flex-1">{t('update.ready')}</p>
          <button type="button" className="min-h-12 rounded-lg bg-fire px-4 font-semibold text-night" onClick={() => void update()}>
            {t('update.reload')}
          </button>
          <button type="button" className="min-h-12 px-3 underline underline-offset-4" onClick={() => setUpdate(null)}>
            {t('update.later')}
          </button>
        </div>
      </div>
    );
  }
  if (offlineReady) {
    return (
      <p role="status" className="sr-only">
        {t('update.offlineReady')}
      </p>
    );
  }
  return null;
}
