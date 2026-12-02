// The Dengonban (伝言板): public notices by place, family lookup by passphrase, and a sealed reply.
// Everything from the network is untrusted: it is verified by core, rendered as text, and never as HTML.
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { encodeBundle } from '../../core';
import { createGatewayClient, type GatewayClient } from '../../app/gatewayClient';
import { useLantern, useLanternSettings } from '../../app/LanternContext';
import { useLocale } from '../../app/useLocale';
import { t } from '../../i18n';
import { kindById } from '../../kinds/registry';
import { kindLookup } from '../../kinds/lookup';
import { Button } from '../Button';
import { Card } from '../Card';
import { Ghost, type GhostMood } from '../Ghost';
import { isolate } from '../format';
import { ageKey, ageOf, loadNotices, lookupFamily, type FamilyItem, type FamilyResult, type Notice, type NoticesResult } from '../board/model';

type ReplyState = 'idle' | 'sending' | 'sent' | 'kept' | 'rejected' | 'empty' | 'tooLong' | 'failed';

const inputClass = 'min-h-12 w-full rounded-xl border border-bone/40 bg-night px-4 py-3 text-base text-bone placeholder:text-bone/60';

function kindLabel(kind: string, locale: 'en' | 'ja'): string {
  return kindById(kind)?.strings[locale].label ?? kind;
}

function Who({ name, place, createdAt, now }: { name: string | null; place: string | null; createdAt: number; now: number }) {
  const age = ageKey(ageOf(now, createdAt));
  return (
    <p className="font-mono text-sm text-bone/80">
      {t('board.from', { name: name ? isolate(name) : t('board.anon') })}
      {place ? ` · ${t('board.place.at', { place: isolate(place) })}` : ''} · {t(age.key, age.vars)}
    </p>
  );
}

function NoticeRow({ n, locale, now }: { n: Notice; locale: 'en' | 'ja'; now: number }) {
  return (
    <li className="rounded-xl border border-white/10 bg-white/5 p-3">
      <p className="mb-1 flex flex-wrap items-center gap-2 text-sm font-semibold">
        <span>{kindLabel(n.kind, locale)}</span>
        {n.drill && <span className="rounded border border-bone/60 px-2 py-0.5 font-mono text-xs">{t('board.drill')}</span>}
      </p>
      <p className="whitespace-pre-wrap break-words">{n.text}</p>
      <Who name={n.name} place={n.place} createdAt={n.createdAt} now={now} />
    </li>
  );
}

function FamilyRow({ m, locale, now }: { m: FamilyItem; locale: 'en' | 'ja'; now: number }) {
  return (
    <li className="rounded-xl border border-fire/40 bg-white/5 p-3">
      <p className="mb-1 text-sm font-semibold">{kindLabel(m.kind, locale)}</p>
      <p className="whitespace-pre-wrap break-words">{m.text}</p>
      <Who name={m.name} place={null} createdAt={m.createdAt} now={now} />
    </li>
  );
}

const unavailable = (r: { status: string }) => (r.status === 'offline' ? t('board.offline') : r.status === 'error' ? t('board.error') : null);

export function BoardScreen({ client: given }: { client?: GatewayClient } = {}) {
  const locale = useLocale();
  const lantern = useLantern();
  const settings = useLanternSettings();
  const client = useMemo(() => given ?? createGatewayClient(), [given]);
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));

  // Public notices
  const [placeInput, setPlaceInput] = useState('');
  const [place, setPlace] = useState('');
  const [reload, setReload] = useState(0);
  const [notices, setNotices] = useState<NoticesResult | null>(null);
  useEffect(() => {
    let live = true;
    setNotices(null);
    void loadNotices(client, place).then((r) => {
      if (!live) return;
      setNow(Math.floor(Date.now() / 1000));
      setNotices(r);
    });
    return () => {
      live = false;
    };
  }, [client, place, reload]);

  // Family lookup
  const [pass, setPass] = useState('');
  const [active, setActive] = useState<string | null>(null);
  const [family, setFamily] = useState<FamilyResult | null>(null);
  const [searching, setSearching] = useState(false);
  const search = useCallback(
    async (passphrase: string) => {
      setSearching(true);
      const r = await lookupFamily(client, passphrase);
      setNow(Math.floor(Date.now() / 1000));
      setFamily(r);
      setActive(r.status === 'found' || r.status === 'nothing' ? passphrase : null);
      setSearching(false);
    },
    [client],
  );

  // Reply
  const [text, setText] = useState('');
  const [reply, setReply] = useState<ReplyState>('idle');
  const sendReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!active) return;
    setReply('sending');
    const made = await lantern.kindle({ kind: 'reply', body: text, name: settings.name || undefined, place: settings.place || undefined, passphrase: active });
    if (!made.ok) {
      setReply(made.reason === 'empty' ? 'empty' : made.reason === 'too-long-bytes' || made.reason === 'too-long-chars' ? 'tooLong' : 'failed');
      return;
    }
    const id = made.message.id;
    const up = await client.upload(encodeBundle({ entries: [{ hops: 0, message: made.message }] }, kindLookup));
    // Only the gateway's own acknowledgement counts as delivered.
    if (up.ok && (up.value.accepted.includes(id) || up.value.duplicate.includes(id))) {
      await lantern.markDelivered([id]);
      setReply('sent');
      setText('');
      void search(active);
    } else {
      setReply(!up.ok && (up.error.kind === 'offline' || up.error.kind === 'timeout') ? 'kept' : 'rejected');
      setText('');
    }
  };

  const noticeProblem = notices ? unavailable(notices) : null;
  const familyProblem = family ? unavailable(family) : null;
  const mood: GhostMood = noticeProblem ? 'worried' : 'calm';

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t('route.board.title')}</h1>
      <Ghost mood={mood} line={t('ghost.board')} />

      <Card title={t('board.notices.title')}>
        <form
          className="mb-3 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            setPlace(placeInput.trim());
          }}
        >
          <label className="flex flex-col gap-1 text-sm">
            {t('board.place.label')}
            <input className={inputClass} value={placeInput} maxLength={48} placeholder={t('board.place.placeholder')} onChange={(e) => setPlaceInput(e.target.value)} />
          </label>
          <div className="flex gap-3">
            <Button type="submit" variant="quiet">{t('board.place.show')}</Button>
            <Button variant="quiet" onClick={() => setReload((n) => n + 1)}>{t('board.refresh')}</Button>
          </div>
        </form>
        <div aria-live="polite">
          {notices === null && <p>{t('board.loading')}</p>}
          {noticeProblem && <p role="status">{noticeProblem}</p>}
          {notices?.status === 'ok' && (
            <>
              <p className="mb-3 text-sm">{notices.drillOnly ? t('board.drillOnly') : t('board.realToo')}</p>
              {notices.notices.length === 0 ? (
                <p>{t('board.notices.empty')}</p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {notices.notices.map((n) => <NoticeRow key={n.id} n={n} locale={locale} now={now} />)}
                </ul>
              )}
              <p className="mt-3 text-sm text-bone/80">{t('board.sealed.note')}</p>
            </>
          )}
        </div>
      </Card>

      <Card title={t('board.family.title')}>
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            setReply('idle');
            void search(pass);
          }}
        >
          <p className="text-sm">{t('board.family.hint')}</p>
          <label className="flex flex-col gap-1 text-sm">
            {t('board.family.label')}
            <input className={inputClass} type="password" autoComplete="off" autoCapitalize="off" spellCheck={false} value={pass} onChange={(e) => setPass(e.target.value)} />
          </label>
          <div>
            <Button type="submit" disabled={searching}>{searching ? t('board.loading') : t('board.family.find')}</Button>
          </div>
        </form>
        <div className="mt-3" aria-live="polite">
          {familyProblem && <p role="status">{familyProblem}</p>}
          {family?.status === 'empty-passphrase' && <p role="status">{t('board.family.empty')}</p>}
          {family?.status === 'nothing' && <p role="status">{t('board.family.nothing')}</p>}
          {family?.status === 'found' && (
            <>
              <p className="mb-2 font-mono text-sm">{t('board.family.found', { n: family.items.length })}</p>
              <ul className="flex flex-col gap-3">
                {family.items.map((m) => <FamilyRow key={m.id} m={m} locale={locale} now={now} />)}
              </ul>
            </>
          )}
        </div>
      </Card>

      {active && (
        <Card title={t('board.reply.title')}>
          <form className="flex flex-col gap-3" onSubmit={(e) => void sendReply(e)}>
            <label className="flex flex-col gap-1 text-sm">
              {t('board.reply.label')}
              <textarea className={`${inputClass} min-h-28`} value={text} rows={3} onChange={(e) => setText(e.target.value)} />
            </label>
            <div>
              <Button type="submit" disabled={reply === 'sending'}>{reply === 'sending' ? t('board.reply.sending') : t('board.reply.send')}</Button>
            </div>
            <div aria-live="polite">{reply !== 'idle' && reply !== 'sending' && <p role="status">{t(`board.reply.${reply}`)}</p>}</div>
          </form>
        </Card>
      )}
    </div>
  );
}
