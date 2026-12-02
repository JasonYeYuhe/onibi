import { useCallback, useRef, useState } from 'react';
import { t } from '../../i18n';
import { useLocale } from '../../app/useLocale';
import { hrefFor } from '../../app/router';
import { useLantern } from '../../app/LanternContext';
import type { LanternItem, ReceivedSummary } from '../../app/engine.types';
import { kindById } from '../../kinds/registry';
import { Button, ButtonLink } from '../Button';
import { Card } from '../Card';
import { Flame } from '../Flame';
import { Ghost } from '../Ghost';
import { Scanner } from '../components/Scanner';
import { focusHeading } from '../focus';
import { haveTotalText, ratio } from '../passcatch/helpers';

type Phase =
  | { name: 'scanning'; have: number; total: number; notice: 'bad-frame' | 'foreign' | null }
  | { name: 'done'; received: ReceivedSummary };

const fresh: Phase = { name: 'scanning', have: 0, total: 0, notice: null };

function ReceivedRow({ item }: { item: LanternItem }) {
  const locale = useLocale();
  const def = kindById(item.kind);
  return (
    <li className="flex items-start gap-3 rounded-xl border border-white/10 p-3">
      {def && (
        <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" className="mt-0.5 shrink-0">
          <path d={def.icon} />
        </svg>
      )}
      <div className="min-w-0">
        <p className="font-semibold">
          {def ? def.strings[locale].label : item.kind}
          {item.drill && <span className="ml-2 rounded border border-bone/60 px-2 py-0.5 font-mono text-xs">{t('catch.item.drill')}</span>}
        </p>
        <p className="break-words">{item.sealed || item.text === null ? t('catch.item.sealed') : item.text}</p>
        <p className="font-mono text-sm text-bone/70">{item.hops === 1 ? t('catch.item.hops.one') : t('catch.item.hops', { hops: item.hops })}</p>
      </div>
    </li>
  );
}

/** Catch: scan another phone's animated QR until the bundle is complete. */
export function CatchScreen() {
  const lantern = useLantern();
  const [phase, setPhase] = useState<Phase>(fresh);
  const session = useRef<ReturnType<typeof lantern.startCatch> | null>(null);
  // Ignored frames (duplicates mostly) are counted but not shown.
  const ignored = useRef(0);

  const onText = useCallback(
    (text: string) => {
      session.current ??= lantern.startCatch();
      const ev = session.current.accept(text);
      if (ev.status === 'progress') {
        setPhase({ name: 'scanning', have: ev.have, total: ev.total, notice: null });
      } else if (ev.status === 'ignored') {
        ignored.current += 1;
        const reason = ev.reason;
        if (reason !== 'duplicate') {
          setPhase((p) => (p.name === 'scanning' ? { ...p, notice: reason } : p));
        }
      } else {
        setPhase({ name: 'done', received: ev.received });
      }
    },
    [lantern],
  );

  const reset = () => {
    session.current?.reset();
    session.current = null;
    ignored.current = 0;
    setPhase(fresh);
  };

  const heading = <h1 className="text-2xl font-semibold">{t('route.catch.title')}</h1>;

  if (phase.name === 'done') {
    const { added, known, rejected } = phase.received;
    return (
      <div className="flex flex-col gap-6">
        <h1 ref={focusHeading} className="text-2xl font-semibold">
          {t('route.catch.title')}
        </h1>
        <Ghost mood="happy" line={t('catch.done.ghost')} />
        <Card title={t('catch.done.title')}>
          <p className="mb-3 font-mono">
            {added.length > 0 ? t('catch.done.added', { count: added.length }) : t('catch.done.none')}
            {known > 0 && <span className="block">{t('catch.done.known', { count: known })}</span>}
            {rejected > 0 && <span className="block">{rejected === 1 ? t('catch.done.rejected.one') : t('catch.done.rejected', { count: rejected })}</span>}
          </p>
          {added.length > 0 && (
            <ul className="flex flex-col gap-2">
              {added.map((i) => (
                <ReceivedRow key={i.id} item={i} />
              ))}
            </ul>
          )}
        </Card>
        <ButtonLink href={hrefFor('lantern')}>{t('catch.see')}</ButtonLink>
        <Button variant="quiet" onClick={reset}>
          {t('catch.again')}
        </Button>
      </div>
    );
  }

  const progress = ratio(phase.have, phase.total);
  return (
    <div className="flex flex-col gap-6">
      {heading}
      <Ghost mood={phase.notice ? 'worried' : 'calm'} line={phase.notice ? t(`catch.error.${phase.notice}`) : t('catch.intro')} live />
      <div className="flex items-center gap-4">
        <Flame progress={progress} size={72} decorative />
        <p className="font-mono text-lg tabular-nums" role="status">
          <span className="sr-only">{t('catch.flame')}: </span>
          {phase.total > 0 ? haveTotalText(phase.have, phase.total) : t('catch.waiting')}
        </p>
      </div>
      <Scanner onText={onText} />
      {phase.total > 0 && (
        <Button variant="quiet" onClick={reset}>
          {t('catch.reset')}
        </Button>
      )}
    </div>
  );
}
