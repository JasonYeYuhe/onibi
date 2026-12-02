import { t } from '../../i18n';
import { useLocale } from '../../app/useLocale';
import { useLanternItems } from '../../app/LanternContext';
import { hrefFor } from '../../app/router';
import { useState } from 'react';
import { installCardSeen, markInstallCardSeen, useInstallMode } from '../../app/install';
import { InstallPrompt } from '../InstallPrompt';
import { Card } from '../Card';
import { ButtonLink } from '../Button';
import { Ghost } from '../Ghost';
import { FlameCard } from '../components/FlameCard';
import type { LanternItem } from '../../app/engine.types';

function Section({ title, items, now }: { title: string; items: LanternItem[]; now: number }) {
  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      <ul className="flex flex-col gap-3">
        {items.map((i) => (
          <li key={i.id}>
            <FlameCard item={i} now={now} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function LanternScreen() {
  useLocale();
  const items = useLanternItems();
  const installMode = useInstallMode();
  const [cardGone, setCardGone] = useState(installCardSeen);
  const hideCard = () => {
    markInstallCardSeen();
    setCardGone(true);
  };
  const now = Math.floor(Date.now() / 1000);
  const sorted = [...items].sort((a, b) => b.receivedAt - a.receivedAt || b.createdAt - a.createdAt);
  const real = sorted.filter((i) => !i.drill);
  const drill = sorted.filter((i) => i.drill);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t('route.lantern.title')}</h1>
      <Ghost mood={items.length ? 'calm' : 'sleepy'} line={t(items.length ? 'ghost.lantern' : 'lantern.empty.ghost')} />
      {items.length === 0 && (
        <div className="flex flex-col items-start gap-3">
          <p>{t('lantern.empty')}</p>
          <ButtonLink href={hrefFor('kindle')}>{t('lantern.empty.action')}</ButtonLink>
        </div>
      )}
      {items.length > 0 && installMode !== 'none' && !cardGone && (
        <Card title={t('install.title')}>
          <InstallPrompt onDone={hideCard} onDismiss={hideCard} />
        </Card>
      )}
      {real.length > 0 && <Section title={t('lantern.section.real')} items={real} now={now} />}
      {drill.length > 0 && <Section title={t('lantern.section.drill')} items={drill} now={now} />}
    </div>
  );
}
