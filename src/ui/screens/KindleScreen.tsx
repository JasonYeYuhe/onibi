import { useState, type FormEvent } from 'react';
import { t, getLocale } from '../../i18n';
import { useLocale } from '../../app/useLocale';
import { useLantern, useLanternSettings } from '../../app/LanternContext';
import { hrefFor } from '../../app/router';
import type { KindleResult, LanternItem } from '../../app/engine.types';
import { LIMITS } from '../../core/types';
import { KINDS, kindById } from '../../kinds/registry';
import { Button, ButtonLink } from '../Button';
import { Ghost } from '../Ghost';
import { FlameCard, KindIcon } from '../components/FlameCard';
import { byteCount, charCount, counterLevel } from '../format';
import { focusHeading } from '../focus';

type Failure = Extract<KindleResult, { ok: false }>['reason'];

function Meter({ id, label, used, limit }: { id: string; label: string; used: number; limit: number }) {
  const level = counterLevel(used, limit);
  return (
    <span id={id} className="font-mono text-sm tabular-nums">
      {label} {used}/{limit}
      {/* The level text sits in a polite live region so a change to "near" or "over" is announced. */}
      <strong aria-live="polite">
        {level !== 'ok' && (
          <>
            {' '}
            <span aria-hidden="true">{level === 'over' ? '✗ ' : '! '}</span>
            {level === 'over' ? t('kindle.over') : t('kindle.near')}
          </>
        )}
      </strong>
    </span>
  );
}

export function KindleScreen() {
  useLocale();
  const lantern = useLantern();
  const settings = useLanternSettings();
  const loc = getLocale();
  const kinds = KINDS.filter((k) => k.id !== 'reply');
  const [kind, setKind] = useState(kinds.find((k) => k.id === 'safe')?.id ?? kinds[0]?.id ?? '');
  const [body, setBody] = useState('');
  const [name, setName] = useState(settings.name);
  const [place, setPlace] = useState(settings.place);
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<Failure | null>(null);
  const [lit, setLit] = useState<LanternItem | null>(null);
  const [returned, setReturned] = useState(false);

  const def = kindById(kind);
  const bytes = byteCount(body);
  const chars = charCount(body);
  const empty = body.trim().length === 0;
  const tooLong = bytes > LIMITS.bodyBytes || chars > LIMITS.bodyChars;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFail(null);
    try {
      const sealed = def?.allowSealed && pass.length > 0;
      const res = await lantern.kindle({
        kind,
        body,
        name: name.trim() || undefined,
        place: place.trim() || undefined,
        passphrase: sealed ? pass : undefined,
      });
      if (!res.ok) {
        setFail(res.reason);
        return;
      }
      await lantern.updateSettings({ name: name.trim(), place: place.trim() });
      setLit(lantern.items().find((i) => i.id === res.message.id) ?? null);
      // The result card starts at the top, not wherever the form was scrolled to.
      window.scrollTo({ top: 0 });
      setBody('');
      setPass('');
    } finally {
      setBusy(false);
    }
  };

  if (lit) {
    return (
      <div className="flex flex-col gap-6">
        <h1 ref={focusHeading} className="text-2xl font-semibold">
          {t('kindle.lit.title')}
        </h1>
        {/* A need is not happy news: the guide stays calm for it. */}
        <Ghost mood={lit.kind === 'need' ? 'calm' : 'happy'} line={t(lit.kind === 'need' ? 'kindle.lit.ghost.need' : 'kindle.lit.ghost')} />
        {settings.drill && <p className="font-mono">{t('lantern.drill.badge')}</p>}
        <FlameCard item={lit} now={Math.floor(Date.now() / 1000)} />
        <ButtonLink href={hrefFor('pass')}>{t('kindle.lit.pass')}</ButtonLink>
        <ButtonLink href={hrefFor('lantern')} variant="quiet">
          {t('kindle.lit.see')}
        </ButtonLink>
        <Button
          variant="quiet"
          onClick={() => {
            setReturned(true);
            setLit(null);
          }}
        >
          {t('kindle.lit.another')}
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <h1 ref={returned ? focusHeading : undefined} className="text-2xl font-semibold">
        {t('route.kindle.title')}
      </h1>
      <Ghost mood={fail ? 'worried' : 'calm'} line={fail ? t(`kindle.fail.${fail}`) : t('ghost.kindle')} size="small" />
      {settings.drill && (
        <p className="rounded border border-bone/60 px-3 py-2 font-mono">
          {t('lantern.drill.badge')} · {t('kindle.drill.note')}
        </p>
      )}

      {/* Compact: one tap target per kind, two per row, so the message box and the button stay near. */}
      <fieldset className="flex flex-col gap-2" aria-describedby="kindle-kind-hint">
        <legend className="mb-2 text-lg font-semibold">{t('kindle.kind')}</legend>
        <div className="grid grid-cols-2 gap-2">
          {kinds.map((k) => {
            const urgent = k.id === 'need';
            const on = kind === k.id;
            return (
              <label
                key={k.id}
                className={`flex min-h-14 cursor-pointer items-center gap-2 rounded-2xl border px-3 py-2 ${
                  on ? (urgent ? 'border-2 border-ember bg-white/10' : 'border-2 border-bone bg-white/10') : 'border-white/20'
                }`}
              >
                <input type="radio" name="kind" value={k.id} checked={on} onChange={() => setKind(k.id)} className="h-5 w-5 shrink-0" />
                <KindIcon path={k.icon} className={`h-6 w-6 shrink-0 ${urgent ? 'text-ember' : 'text-fire'}`} />
                <span className="min-w-0 font-semibold leading-tight">
                  {k.strings[loc].label}
                  {on && <span className="sr-only"> ({t('kindle.selected')})</span>}
                </span>
              </label>
            );
          })}
        </div>
        {def && <p id="kindle-kind-hint" className="text-sm text-bone/80">{def.strings[loc].hint}</p>}
      </fieldset>

      <div className="flex flex-col gap-2">
        {/* The counters sit above the box, so the button that stays in view never covers them. */}
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <label htmlFor="kindle-body" className="text-lg font-semibold">
            {t('kindle.body')}
          </label>
          <div className="flex flex-wrap gap-x-4">
            <Meter id="kindle-chars" label={t('kindle.chars')} used={chars} limit={LIMITS.bodyChars} />
            <Meter id="kindle-bytes" label={t('kindle.bytes')} used={bytes} limit={LIMITS.bodyBytes} />
          </div>
        </div>
        <textarea
          id="kindle-body"
          rows={3}
          value={body}
          placeholder={t('kindle.body.placeholder')}
          onChange={(e) => setBody(e.target.value)}
          aria-describedby="kindle-bytes kindle-chars"
          aria-invalid={tooLong}
          className="rounded-xl border border-bone/40 bg-night p-3 text-base"
        />
        {/* The byte note matters only near the limit (Japanese counts three bytes a character). */}
        {counterLevel(bytes, LIMITS.bodyBytes) !== 'ok' && <p className="text-sm text-bone/70">{t('kindle.bytes.note')}</p>}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span>{t('kindle.name')}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" className="min-h-12 rounded-xl border border-bone/40 bg-night px-3" />
        </label>
        <label className="flex flex-col gap-1">
          <span>{t('kindle.place')}</span>
          <input value={place} onChange={(e) => setPlace(e.target.value)} autoComplete="off" className="min-h-12 rounded-xl border border-bone/40 bg-night px-3" />
        </label>
      </div>

      {def?.allowSealed && (
        <div className="flex flex-col gap-1">
          <label htmlFor="kindle-pass" className="font-semibold">
            {t('kindle.pass')}
          </label>
          <input
            id="kindle-pass"
            type="password"
            autoComplete="off"
            value={pass}
            onChange={(e) => setPass(e.target.value)}
            aria-describedby="kindle-pass-help"
            className="min-h-12 rounded-xl border border-bone/40 bg-night px-3"
          />
          <p id="kindle-pass-help" className="text-sm text-bone/70">
            {t('kindle.pass.help')}
          </p>
        </div>
      )}

      {fail && (
        <p role="alert" className="rounded border border-bone/60 px-3 py-2">
          {t(`kindle.fail.${fail}`)}
        </p>
      )}

      {/* Kept in view above the tab bar, so the one action is never two screens down. */}
      <div className="sticky bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-10 -mx-4 flex flex-col gap-1 bg-night/95 px-4 py-3 backdrop-blur">
        <Button type="submit" disabled={busy || empty} aria-describedby={empty ? 'kindle-submit-hint' : undefined}>
          {t('kindle.submit')}
        </Button>
        {empty && (
          <p id="kindle-submit-hint" className="text-sm text-bone/70">
            {t('kindle.submit.hint')}
          </p>
        )}
      </div>
    </form>
  );
}
