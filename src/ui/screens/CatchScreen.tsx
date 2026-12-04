import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../../i18n';
import { useLocale } from '../../app/useLocale';
import { hrefFor } from '../../app/router';
import { useLantern } from '../../app/LanternContext';
import type { LanternItem, ReceivedSummary } from '../../app/engine.types';
import { familyFirst, isForMyFamily, ownFamilyTags } from '../lanternGroups';
import { kindById } from '../../kinds/registry';
import { Button, ButtonLink } from '../Button';
import { Card } from '../Card';
import { Flame } from '../Flame';
import { Ghost } from '../Ghost';
import { Scanner } from '../components/Scanner';
import { focusHeading } from '../focus';
import { haveTotalText, ratio } from '../passcatch/helpers';
import { DetailsPanel } from '../passcatch/DetailsPanel';
import { agoText, createScanStats, type ScanSnapshot } from '../passcatch/scanStats';
import { createThrottle } from '../passcatch/throttle';

type Phase =
  | { name: 'scanning'; have: number; total: number; notice: 'bad-frame' | 'foreign' | null }
  | { name: 'done'; received: ReceivedSummary };

const fresh: Phase = { name: 'scanning', have: 0, total: 0, notice: null };
/** The camera sees the same frame about 8 times a second; the screen redraws at most this often. */
const UI_UPDATE_MS = 250;

function ReceivedRow({ item, forFamily }: { item: LanternItem; forFamily: boolean }) {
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
          {forFamily && <span className="ml-2 rounded border border-fire/70 px-2 py-0.5 text-xs">{t('lantern.forFamily')}</span>}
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
  // Every frame reaches the reassembler; only the screen is throttled. Numbers for the details panel live in a ref.
  const stats = useRef(createScanStats());
  const [backend, setBackend] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [cameraFailed, setCameraFailed] = useState(false);
  const [snap, setSnap] = useState<ScanSnapshot | null>(null);
  const [clock, setClock] = useState(0);
  const throttle = useMemo(
    () =>
      createThrottle<Phase>(UI_UPDATE_MS, (next) =>
        setPhase((p) => {
          // Same numbers and notice as before: keep the old object so React skips the render.
          if (p.name === 'scanning' && next.name === 'scanning' && p.have === next.have && p.total === next.total && p.notice === next.notice) return p;
          return next;
        }),
      ),
    [],
  );
  useEffect(() => () => throttle.cancel(), [throttle]);
  const last = useRef<Phase>(fresh);

  const onText = useCallback(
    (text: string) => {
      session.current ??= lantern.startCatch();
      const ev = session.current.accept(text);
      stats.current.text(Date.now(), ev.status === 'ignored' ? 'ignored' : 'unique');
      const cur = last.current;
      if (ev.status === 'progress') {
        last.current = { name: 'scanning', have: ev.have, total: ev.total, notice: null };
        throttle.post(last.current);
      } else if (ev.status === 'ignored') {
        // Duplicates are the common case and change nothing on screen.
        if (ev.reason !== 'duplicate' && cur.name === 'scanning' && cur.notice !== ev.reason) {
          last.current = { ...cur, notice: ev.reason };
          throttle.post(last.current);
        }
      } else {
        last.current = { name: 'done', received: ev.received };
        throttle.flush(last.current);
      }
    },
    [lantern, throttle],
  );
  const onAttempt = useCallback(() => stats.current.attempt(Date.now()), []);

  // While the panel is open, refresh its numbers four times a second. Closed: no timer, no renders.
  useEffect(() => {
    if (!panelOpen) return;
    const tick = () => {
      setSnap(stats.current.snapshot(Date.now()));
      setClock(Date.now());
    };
    tick();
    const id = setInterval(tick, UI_UPDATE_MS);
    return () => clearInterval(id);
  }, [panelOpen]);

  const reset = () => {
    session.current?.reset();
    session.current = null;
    stats.current.reset();
    throttle.cancel();
    last.current = fresh;
    setPanelOpen(false);
    setPhase(fresh);
  };

  const heading = <h1 className="text-2xl font-semibold">{t('route.catch.title')}</h1>;

  if (phase.name === 'done') {
    const { added, known, rejected } = phase.received;
    const tags = ownFamilyTags(lantern.items());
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
              {familyFirst(added, tags).map((i) => (
                <ReceivedRow key={i.id} item={i} forFamily={isForMyFamily(i, tags)} />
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
          {phase.total > 0 ? haveTotalText(phase.have, phase.total) : cameraFailed ? '' : t('catch.waiting')}
        </p>
      </div>
      <Scanner onFailedChange={setCameraFailed} onText={onText} onAttempt={onAttempt} onDecoder={setBackend} />
      <DetailsPanel
        title={t('catch.details.title')}
        onToggle={setPanelOpen}
        rows={[
          [t('catch.details.decoder'), backend === null ? t('catch.details.decoder.none') : t(`catch.details.decoder.${backend}`)],
          [t('catch.details.attempts'), snap ? snap.attemptsPerSec.toFixed(1) : '-'],
          [
            t('catch.details.last'),
            snap ? agoText(snap.lastDecodeAt, clock, t('catch.details.never'), (x) => t('catch.details.ago', { s: x })) : '-',
          ],
          [t('catch.details.seen'), snap ? String(snap.seen) : '-'],
          [t('catch.details.unique'), snap ? String(snap.unique) : '-'],
          [t('catch.details.ignored'), snap ? String(snap.ignored) : '-'],
        ]}
      />
      {phase.total > 0 && (
        <Button variant="quiet" onClick={reset}>
          {t('catch.reset')}
        </Button>
      )}
    </div>
  );
}
