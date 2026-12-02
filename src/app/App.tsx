import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppShell } from './AppShell';
import { LanternProvider } from './LanternContext';
import { bootLantern } from './boot';
import { AutoSync, reportMessage } from './sync';
import { useRoute } from './router';
import { createGatewayClient } from './gatewayClient';
import type { Lantern } from './engine.types';
import { t } from '../i18n';
import { useLocale } from './useLocale';

/** Boots this phone's Lantern from IndexedDB, then starts syncing with the gateway when online. */
export function App() {
  const [lantern, setLantern] = useState<Lantern | null>(null);
  const [sync, setSync] = useState<AutoSync | null>(null);
  const [failed, setFailed] = useState(false);
  useLocale();

  useEffect(() => {
    let auto: AutoSync | null = null;
    let cancelled = false;
    bootLantern().then(
      (l) => {
        if (cancelled) return;
        setLantern(l);
        auto = new AutoSync({ lantern: l, client: createGatewayClient() });
        auto.start();
        setSync(auto);
      },
      () => setFailed(true),
    );
    return () => {
      cancelled = true;
      auto?.stop();
    };
  }, []);

  if (failed) return <p className="p-6" role="alert">{t('app.bootFailed')}</p>;
  if (!lantern) return <p className="p-6" role="status">{t('app.loading')}</p>;
  return (
    <LanternProvider lantern={lantern}>
      <AppShell syncSlot={sync ? <SyncLine sync={sync} /> : null} />
    </LanternProvider>
  );
}

/**
 * Shown only on Lantern and Board. "Offline" appears on Lantern alone. A delivery line appears only after a
 * sync in this session that really delivered or picked up something, with the time it happened.
 */
function SyncLine({ sync }: { sync: AutoSync }) {
  const status = useSyncExternalStore(sync.subscribe, sync.getStatus);
  const report = useSyncExternalStore(sync.subscribe, sync.getReport);
  const route = useRoute();
  const locale = useLocale();
  if (route !== 'lantern' && route !== 'board') return null;
  let text: string | null = null;
  if (status.state === 'offline' && route === 'lantern') text = t('sync.offline');
  else if (report) {
    const m = reportMessage(report);
    const time = new Date(report.at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false });
    text = t('sync.at', { message: t(m.key, m.vars), time });
  }
  if (!text) return null;
  return (
    <p className="mt-6 text-sm text-bone/70" role="status" data-testid="sync-status">
      {text}
    </p>
  );
}
