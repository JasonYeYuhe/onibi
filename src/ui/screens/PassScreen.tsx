import { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../../i18n';
import { useLocale } from '../../app/useLocale';
import { hrefFor } from '../../app/router';
import { useLantern, useLanternItems, useLanternSettings } from '../../app/LanternContext';
import { kindById } from '../../kinds/registry';
import { acquireWakeLock } from '../../transports/qr/camera';
import { Button, ButtonLink } from '../Button';
import { Card } from '../Card';
import { Ghost } from '../Ghost';
import { QrLoop } from '../components/QrLoop';
import { QrView } from '../components/QrView';
import { base45Bytes, countKinds, qrLayout } from '../passcatch/helpers';
import { DetailsPanel } from '../passcatch/DetailsPanel';

/** Pass: show the bundle as one static QR or a looping animation. */
export function PassScreen() {
  const lantern = useLantern();
  const items = useLanternItems();
  const { fps, frameBytes } = useLanternSettings();
  const locale = useLocale();
  const [showing, setShowing] = useState(true);
  // Stop and Start swap places; move focus to whichever appears, but not on first render.
  const swapped = useRef(false);
  const focusSwapped = (el: HTMLElement | null) => {
    if (el && swapped.current) el.focus();
  };
  const toggle = (on: boolean) => {
    swapped.current = true;
    setShowing(on);
  };

  // Rebuilt when the items change, so a new message is picked up.
  const plan = useMemo(() => lantern.preparePass(), [lantern, items]);
  const frames = plan.frames;
  const active = showing && frames.length > 0;

  useEffect(() => {
    if (!active) return;
    let released = false;
    const wake = acquireWakeLock();
    return () => {
      released = true;
      void wake.then((w) => (released ? w.release() : undefined));
    };
  }, [active]);

  const kinds = useMemo(() => {
    const ids = new Set(plan.messageIds);
    return countKinds(items.filter((i) => ids.has(i.id)).map((i) => i.kind));
  }, [items, plan.messageIds]);

  // Largest frame (the first is always full unless there is only one): its QR size is the hardest one to read.
  const layout = useMemo(() => (frames.length > 0 ? qrLayout(frames[0] as string) : null), [frames]);

  const heading = <h1 className="text-2xl font-semibold">{t('route.pass.title')}</h1>;

  if (frames.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        {heading}
        <Ghost mood="sleepy" line={t('pass.empty')} />
        <ButtonLink href={hrefFor('kindle')}>{t('pass.empty.kindle')}</ButtonLink>
      </div>
    );
  }

  const one = frames.length === 1;
  return (
    <div className="flex flex-col gap-6">
      {heading}
      <Ghost mood="calm" line={t(one ? 'pass.hold.one' : 'pass.hold.many')} />
      <Card>
        <p className="mb-2 font-semibold">
          {plan.messageCount === 1 ? t('pass.carrying.one') : t('pass.carrying', { count: plan.messageCount })}
        </p>
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
          {kinds.map(({ kind, count }) => {
            const def = kindById(kind);
            return (
              <li key={kind} className="flex items-center gap-2">
                {def && (
                  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
                    <path d={def.icon} />
                  </svg>
                )}
                <span>{def ? def.strings[locale].label : kind}</span>
                <span className="font-mono tabular-nums">× {count}</span>
              </li>
            );
          })}
        </ul>
      </Card>
      {showing ? (
        <>
          {one ? <QrView text={frames[0] as string} label={t('pass.qr.label.one')} /> : <QrLoop frames={frames} fps={fps} />}
          {!one && <p className="text-center">{t('pass.brightness')}</p>}
          {!one && fps > 4 && <p className="text-center text-sm text-bone/80">{t('pass.flash')}</p>}
          {layout && (
            <DetailsPanel
              title={t('pass.details.title')}
              rows={[
                [t('pass.details.frames'), String(frames.length)],
                [t('pass.details.bytes'), `${base45Bytes(frames[0] as string)} / ${frameBytes}`],
                [t('pass.details.fps'), one ? '-' : String(fps)],
                [t('pass.details.version'), String(layout.version)],
                [t('pass.details.modules'), `${layout.modules} × ${layout.modules}`],
                [t('pass.details.scale'), `${layout.scale} px (${layout.px} px)`],
                [t('pass.details.dpr'), String(typeof window === 'undefined' ? 1 : window.devicePixelRatio)],
              ]}
            />
          )}
          <Button variant="quiet" ref={focusSwapped} onClick={() => toggle(false)}>
            {t('pass.stop')}
          </Button>
        </>
      ) : (
        <>
          <p role="status">{t('pass.stopped')}</p>
          <Button ref={focusSwapped} onClick={() => toggle(true)}>{t('pass.start')}</Button>
        </>
      )}
    </div>
  );
}
