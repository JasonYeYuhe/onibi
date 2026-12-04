import { t } from '../../i18n';
import { useLocale } from '../../app/useLocale';
import { useLanternItems } from '../../app/LanternContext';
import { hrefFor } from '../../app/router';
import { useId, useState } from 'react';
import { installCardSeen, markInstallCardSeen, useInstallMode } from '../../app/install';
import { InstallPrompt } from '../InstallPrompt';
import { Card } from '../Card';
import { Button, ButtonLink } from '../Button';
import { Ghost } from '../Ghost';
import { FlameCard } from '../components/FlameCard';
import type { LanternItem } from '../../app/engine.types';

/**
 * Sealed flames written elsewhere are carried for other families and cannot be read here. They fold into one row,
 * so a phone that has picked up dozens of them still shows its own flames first. What is carried does not change.
 */
const forOthers = (i: LanternItem) => i.sealed && !i.mine;

function Section({ title, items, now }: { title: string; items: LanternItem[]; now: number }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const own = items.filter((i) => !forOthers(i));
  const others = items.filter(forOthers);
  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      {own.length > 0 && (
        <ul className="flex flex-col gap-3">
          {own.map((i) => (
            <li key={i.id}>
              <FlameCard item={i} now={now} />
            </li>
          ))}
        </ul>
      )}
      {others.length > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-bone/30 p-4">
          <p>{others.length === 1 ? t('lantern.others.one') : t('lantern.others', { n: others.length })}</p>
          <p className="text-sm text-bone/80">{t('lantern.others.why')}</p>
          <Button variant="quiet" className="self-start" aria-expanded={open} aria-controls={listId} onClick={() => setOpen((v) => !v)}>
            {open ? t('lantern.others.hide') : t('lantern.others.show')}
          </Button>
          {open && (
            <ul id={listId} className="flex flex-col gap-3">
              {others.map((i) => (
                <li key={i.id}>
                  <FlameCard item={i} now={now} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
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
