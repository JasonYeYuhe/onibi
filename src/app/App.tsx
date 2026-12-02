import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppShell } from './AppShell';
import { LanternProvider } from './LanternContext';
import { bootLantern } from './boot';
import { AutoSync, syncMessage } from './sync';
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

function SyncLine({ sync }: { sync: AutoSync }) {
  const status = useSyncExternalStore(sync.subscribe, sync.getStatus);
  useLocale();
  const m = syncMessage(status);
  return (
    <p className="text-sm text-bone/70" role="status" data-testid="sync-status">
      {t(m.key, m.vars)}
    </p>
  );
}
