// Two Lanterns: two virtual phones in one tab. A pass runs the real path: frames -> QR pixels -> production
// decoder -> the other lantern's catcher. See exchange.ts.
import { useEffect, useId, useReducer, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode, type RefObject } from 'react';
import { createGatewayClient, type GatewayClient } from '../../app/gatewayClient';
import { hrefFor } from '../../app/router';
import { syncLantern, syncMessage } from '../../app/sync';
import { groupSame, loadNotices, scriptOf, type Notice } from '../board/model';
import { createLantern } from '../../app/engine';
import type { Lantern, LanternItem } from '../../app/engine.types';
import { LanternProvider, useLantern, useLanternItems, useLanternSettings } from '../../app/LanternContext';
import { useLocale } from '../../app/useLocale';
import { t, type Locale } from '../../i18n';
import { KINDS, kindById } from '../../kinds/registry';
import { memoryPersistence } from '../../storage/memory';
import type { QrMatrix } from '../../transports/qr/encode';
import { drawToCanvas } from '../../transports/qr/render';
import { Button, ButtonLink } from '../Button';
import { Card } from '../Card';
import { Flame } from '../Flame';
import { SealedUnlock } from '../components/FlameCard';
import { Ghost, type GhostMood } from '../Ghost';
import { LanternArt, NightTown, Road } from './LanternArt';
import { createBrowserIO, sharedDecoder } from './browserIO';
import { DEMO_PASSPHRASE, loadDemoDrill } from './demoDrill';
import { runExchange } from './exchange';
import { MIN_TOTAL_MS } from './pacing';
import { flameProgress, IDLE, other, reduce, type Phase, type PhaseEvent, type Side } from './phase';

export interface GatewayPort {
  /** Upload this lantern's pending messages and mark them delivered on success. */
  upload(lantern: Lantern): Promise<void>;
}

const PHONES: Record<Side, string> = { a: 'lanterns.phone.a', b: 'lanterns.phone.b' };

/** Kinds you can write by hand here: a reply needs a message to answer. */
const WRITABLE = KINDS.filter((k) => k.id !== 'reply');

function makeEnv() {
  return {
    now: () => Math.floor(Date.now() / 1000),
    random: (n: number) => crypto.getRandomValues(new Uint8Array(n)),
  };
}

const reducedQuery = '(prefers-reduced-motion: reduce)';
function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(reducedQuery);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => window.matchMedia(reducedQuery).matches,
    () => false,
  );
}

interface BoardEntry {
  id: string;
  kind: string;
  text: string | null;
  drill: boolean;
  via: Side;
}

/** One/other plural: `<key>.one` for exactly 1, `<key>` otherwise. */
const tn = (key: string, n: number) => t(n === 1 ? `${key}.one` : key, { n });

// ---- pieces -------------------------------------------------------------------------------------------

function ModeBadge({ drill }: { drill: boolean }) {
  return (
    <span className="rounded-md border border-bone/40 px-2 font-mono text-xs">
      {drill ? t('lanterns.mode.drill') : t('lanterns.mode.real')}
    </span>
  );
}

/** Drawn at the same module scale as before (4 px); shown as big as the phone allows, a whole number of CSS px per module. */
function QrView({ matrix, alt }: { matrix: QrMatrix; alt: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number | undefined>(undefined);
  useEffect(() => {
    const canvas = ref.current;
    const wrap = box.current;
    if (!canvas || !wrap) return;
    drawToCanvas(canvas, matrix, 4);
    const modules = canvas.width / 4;
    const fit = () => setWidth(Math.max(1, Math.floor(wrap.clientWidth / modules)) * modules);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [matrix]);
  return (
    <div ref={box} className="flex w-full justify-center">
      <canvas ref={ref} role="img" aria-label={alt} className="rounded-md bg-white shadow-[0_0_32px_rgba(242,227,194,0.25)]" style={{ imageRendering: 'pixelated', width }} />
    </div>
  );
}

/** Urgent needs are drawn in ember; every kind also has its own shape and a text label. */
function KindIcon({ path, kind }: { path: string; kind: string }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" className={`shrink-0 ${kind === 'need' ? 'fill-ember' : 'fill-fire'}`}>
      <path d={path} />
    </svg>
  );
}

/** `pulled`: the row came off the board by a sync, so it is on the board, neither simulated nor delivered from here. */
function ItemRow({ item, locale, fresh, real, pulled = false }: { item: LanternItem; locale: Locale; fresh: boolean; real: boolean; pulled?: boolean }) {
  const kind = kindById(item.kind);
  const [opened, setOpened] = useState<string | null>(null);
  const text = item.sealed ? opened : item.text;
  return (
    <li className={`flex gap-2 rounded-xl border p-2 ${item.kind === 'need' ? 'border-ember/60' : 'border-white/10'}`}>
      {kind && <KindIcon path={kind.icon} kind={kind.id} />}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{kind ? kind.strings[locale].label : item.kind}</p>
        <p className="break-words text-sm">{text ?? t('lanterns.list.sealed')}</p>
        {text === null && <SealedUnlock id={item.id} onOpened={setOpened} />}
        <p className="mt-1 flex flex-wrap gap-x-2 font-mono text-xs text-bone/70">
          {fresh && <span className="text-fire">{t('lanterns.list.new')}</span>}
          {item.drill && <span>{t('lanterns.mode.drill')}</span>}
          {/* On a narrow phone the line keeps what changes in a pass (new, hops); the rest stays for screen readers. */}
          <span className="max-sm:sr-only">{item.mine ? t('lanterns.list.mine') : t('lanterns.list.carried')}</span>
          <span>{tn('lanterns.list.hops', item.hops)}</span>
          <span className="max-sm:sr-only">{pulled ? t('lantern.delivered') : item.delivered ? t(real ? 'lanterns.list.deliveredReal' : 'lanterns.list.delivered') : t('lanterns.list.waiting')}</span>
        </p>
      </div>
    </li>
  );
}

function KindleForm({ locale }: { locale: Locale }) {
  const lantern = useLantern();
  const id = useId();
  const [kind, setKind] = useState(WRITABLE[0]?.id ?? 'safe');
  const [body, setBody] = useState('');
  const [pass, setPass] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const def = kindById(kind);
  const sealable = def?.allowSealed ?? false;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const r = await lantern.kindle({ kind, body, passphrase: sealable && pass ? pass : undefined });
    if (r.ok) {
      setBody('');
      setMsg({ ok: true, text: t('lanterns.form.kindled') });
    } else setMsg({ ok: false, text: t(`lanterns.error.${r.reason}`) });
  }

  const field = 'min-h-12 w-full rounded-xl border border-bone/40 bg-night px-3 text-base text-bone placeholder:text-bone/60';
  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <label htmlFor={`${id}-k`} className="text-sm">{t('lanterns.form.kind')}</label>
      <select id={`${id}-k`} className={field} value={kind} onChange={(e) => setKind(e.target.value)}>
        {WRITABLE.map((k) => (
          <option key={k.id} value={k.id}>{k.strings[locale].label}</option>
        ))}
      </select>
      {def && <p className="text-sm text-bone/70">{def.strings[locale].hint}</p>}
      <label htmlFor={`${id}-t`} className="text-sm">{t('lanterns.form.text')}</label>
      <input id={`${id}-t`} className={field} value={body} placeholder={t('lanterns.form.textPlaceholder')} onChange={(e) => setBody(e.target.value)} autoComplete="off" />
      <label htmlFor={`${id}-p`} className="text-sm">{t('lanterns.form.passphrase')}</label>
      <input
        id={`${id}-p`}
        type="password"
        className={field}
        value={pass}
        onChange={(e) => setPass(e.target.value)}
        disabled={!sealable}
        aria-describedby={sealable ? undefined : `${id}-pn`}
        autoComplete="off"
      />
      {!sealable && <p id={`${id}-pn`} className="text-sm text-bone/70">{t('lanterns.form.passphraseOff')}</p>}
      <Button type="submit" variant="quiet">{t('lanterns.form.kindle')}</Button>
      <p role="status" className="min-h-6 text-sm">{msg?.text}</p>
    </form>
  );
}

function Viewfinder({ reduced }: { reduced: boolean }) {
  return (
    <div className="relative h-16 overflow-hidden sm:h-24 rounded-xl border-2 border-dashed border-fire/60" aria-hidden="true">
      {!reduced && <div className="onibi-sweep absolute inset-x-0 top-0 h-1 bg-fire shadow-[0_0_12px_var(--color-fire)]" />}
    </div>
  );
}

function Phone({
  side, address, phase, shown, busy, onPass, locale, reduced, bothEmpty, primary, anchor, realIds, caughtIds,
}: {
  /** Flames that reached this phone by a pass in this demo. Anything else not written here came off the live board. */
  caughtIds: ReadonlySet<string>;
  side: Side;
  address: string;
  /** Flames this phone really delivered to the live board (not the simulated strip). */
  realIds: ReadonlySet<string>;
  phase: Phase;
  shown: QrMatrix | null;
  busy: boolean;
  onPass: (from: Side) => void;
  locale: Locale;
  reduced: boolean;
  bothEmpty: boolean;
  primary: boolean;
  anchor: RefObject<HTMLDivElement | null>;
}) {
  const settings = useLanternSettings();
  const all = useLanternItems();
  const items = all.filter((i) => i.drill === settings.drill);
  const sending = phase.kind === 'running' && phase.from === side;
  const receiving = phase.kind === 'running' && phase.from !== side;
  const done = phase.kind === 'done' && phase.from !== side ? phase : null;
  const failed = phase.kind === 'failed' && phase.from === side ? phase : null;
  const fresh = new Set(done?.addedIds ?? []);
  const running = phase.kind === 'running';
  const hintId = useId();
  const formId = useId();
  const headId = useId();
  const [writing, setWriting] = useState(false);
  // While a pass is arriving, the phone keeps what it held until the flame has crossed: nothing looks delivered early.
  const [held, setHeld] = useState<LanternItem[] | null>(null);
  useEffect(() => setHeld(receiving ? (h) => h ?? items : null), [receiving, items]);
  const listed = held ?? items;
  const lit = listed.length > 0;
  // What the demo put on this phone, apart from what it only carries for strangers.
  // Taken off the board by a sync: neither written here nor caught by a pass. Known at once, even mid-sync.
  const fromBoard = (i: LanternItem) => !i.mine && !caughtIds.has(i.id);
  const shownItems = listed.filter((i) => !fromBoard(i));
  const carried = listed.length - shownItems.length;
  const [showCarried, setShowCarried] = useState(false);
  const carriedId = useId();

  return (
    // A phone: a dark body with a speaker slot; its screen is lit only by the lantern at the top.
    <section aria-labelledby={headId} className={`relative min-w-0 rounded-[1.75rem] border-2 border-[#262c34] bg-[#0d1116] p-1 shadow-[0_20px_60px_rgba(0,0,0,0.6)] sm:rounded-[2rem] sm:p-2.5 ${receiving ? 'onibi-rx' : ''}`}>
      <div className="mx-auto mb-1 mt-1 h-1.5 w-10 rounded-full bg-[#262c34]" aria-hidden="true" />
      <div
        className="flex min-w-0 flex-col gap-2 rounded-[1.5rem] px-2 pb-3 pt-1 transition-[background] duration-700 sm:gap-3 sm:px-3 sm:pt-2"
        style={{ background: lit ? 'radial-gradient(ellipse 90% 45% at 50% 8%, rgba(242,227,194,0.16), rgba(11,15,20,0) 70%), #0a0d12' : '#0a0d12' }}
      >
        <LanternArt ref={anchor} lit={lit} side={side} />
        <div className="flex flex-col items-center text-center">
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
            <h3 id={headId} className="text-lg font-semibold leading-tight">{t(PHONES[side])}</h3>
            <ModeBadge drill={settings.drill} />
          </div>
          {/* A FidoNet-style node address, as on a 1980s BBS. Flavour only, never used for trust. */}
          <p className="font-mono text-xs text-fire/90">
            <span className="sr-only">{t('lanterns.node')} </span>
            {address}
          </p>
        </div>

        {sending && phase.kind === 'running' && (
          <div className="flex flex-col gap-2">
            {/* Uses the screen's side padding too, so the code gets one more whole pixel per module on a phone. */}
            <div className="-mx-2 sm:mx-0">
              {shown && <QrView matrix={shown} alt={t('lanterns.pass.qrAlt', { frame: phase.frame, frames: phase.frames })} />}
            </div>
            <p role="status" className="text-center font-mono text-sm">
              {t('lanterns.pass.sending', { frame: phase.frame, frames: phase.frames })}
            </p>
          </div>
        )}
        {receiving && phase.kind === 'running' && (
          <div className="flex flex-col gap-2">
            <Viewfinder reduced={reduced} />
            <div className="flex flex-wrap items-center justify-center gap-x-2">
              <Flame progress={flameProgress(phase)} size={32} decorative />
              <p role="status" className="min-w-0 text-center text-sm">
                {/* The full sentence for screen readers and wide screens; a short count where the phone is narrow. */}
                <span className="max-sm:sr-only">
                  {phase.total > 0 ? t('lanterns.pass.scanning', { have: phase.have, total: phase.total }) : t('lanterns.pass.scanningStart')}
                </span>
                <span className="font-mono text-base sm:hidden" aria-hidden="true">
                  {phase.total > 0 ? t('lanterns.pass.scanningShort', { have: phase.have, total: phase.total }) : '…'}
                </span>
                {reduced && <span className="block">{t('lanterns.crossing', { phone: t(PHONES[side]) })}</span>}
              </p>
            </div>
          </div>
        )}
        {done && (
          <div className="flex items-center gap-2 rounded-xl border border-fire/40 px-2 py-1" role="status">
            <span className="max-sm:hidden"><Flame progress={1} size={28} decorative /></span>
            <p className="min-w-0 text-sm leading-snug">
              {tn('lanterns.pass.caught', done.added)}
              {done.known > 0 && ` ${t('lanterns.pass.known', { n: done.known })}`}
              {done.rejected > 0 && ` ${tn('lanterns.pass.rejected', done.rejected)}`}
            </p>
          </div>
        )}
        {failed && (
          <p role="status" className="rounded-xl border border-bone/60 p-2 text-sm">
            {failed.reason === 'nothing' ? t('lanterns.pass.nothing') : t('lanterns.pass.failed')}
          </p>
        )}

        <Button
          variant={primary ? 'primary' : 'quiet'}
          className={`onibi-rx-hide px-2! leading-tight max-sm:text-sm ${primary ? 'shadow-[0_0_24px_rgba(127,224,200,0.35)]' : ''}`}
          disabled={running || busy || bothEmpty}
          aria-disabled={running || busy || bothEmpty}
          aria-describedby={bothEmpty && side === 'a' ? hintId : undefined}
          onClick={() => onPass(side)}
        >
          {running || busy ? t('lanterns.pass.busy') : t(`lanterns.pass.to.${other(side)}`)}
        </Button>
        {bothEmpty && side === 'a' && (
          <p id={hintId} className="text-sm text-bone/70">
            {t('lanterns.pass.nothing')}
          </p>
        )}

        {/* The flames come right after the one action, so what a phone holds is on the first screen. */}
        <div className="onibi-rx-hide flex flex-col gap-2">
          <h4 className="text-sm font-semibold">{tn('lanterns.list.titleCount', shownItems.length)}</h4>
          {shownItems.length === 0 ? (
            <p className="text-sm text-bone/70">{t('lanterns.list.empty')}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {shownItems.map((i) => (
                <ItemRow key={i.id} item={i} locale={locale} fresh={fresh.has(i.id)} real={realIds.has(i.id)} />
              ))}
            </ul>
          )}
          {carried > 0 && (
            <div className="flex flex-col gap-2 rounded-xl border border-dashed border-bone/30 p-2">
              <p className="text-sm">{tn('lanterns.list.carriedOthers', carried)}</p>
              <Button variant="quiet" className="px-2! text-sm" aria-expanded={showCarried} aria-controls={carriedId} onClick={() => setShowCarried((v) => !v)}>
                {showCarried ? t('lanterns.list.carriedHide') : t('lanterns.list.carriedShow')}
              </Button>
              {showCarried && (
                <ul id={carriedId} className="flex flex-col gap-2">
                  {listed.filter(fromBoard).map((i) => (
                    <ItemRow key={i.id} item={i} locale={locale} fresh={false} real={false} pulled />
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <Button variant="quiet" className="onibi-rx-hide px-2! text-sm" aria-expanded={writing} aria-controls={formId} onClick={() => setWriting((w) => !w)}>
          {writing ? t('lanterns.write.close') : t('lanterns.write.open')}
        </Button>
        <div id={formId} hidden={!writing}>
          {writing && <KindleForm locale={locale} />}
        </div>
      </div>
    </section>
  );
}

function SignalToggle({
  side, lantern, gateway, onDelivered,
}: {
  side: Side;
  lantern: Lantern;
  gateway?: GatewayPort;
  onDelivered: (side: Side, ids: string[]) => void;
}) {
  const [on, setOn] = useState(false);
  const [err, setErr] = useState(false);
  const id = useId();

  useEffect(() => {
    if (!on) return;
    let busy = false;
    const run = async () => {
      if (busy) return;
      busy = true;
      try {
        const p = lantern.pendingUpload();
        if (!p) return;
        if (gateway) await gateway.upload(lantern);
        else await lantern.markDelivered(p.ids);
        setErr(false);
        onDelivered(side, p.ids);
      } catch {
        setErr(true);
      } finally {
        busy = false;
      }
    };
    void run();
    return lantern.subscribe(() => void run());
  }, [on, lantern, gateway, side, onDelivered]);

  return (
    <div className="flex flex-col">
      <label htmlFor={id} className="flex min-h-12 items-center gap-3">
        <input id={id} type="checkbox" role="switch" className="size-6 accent-fire" checked={on} onChange={(e) => setOn(e.target.checked)} />
        <span>{t(`lanterns.gateway.toggle.${side}`)}</span>
        <span className="font-mono text-xs text-bone/70">{on ? t('lanterns.gateway.on') : t('lanterns.gateway.off')}</span>
      </label>
      {err && <p role="status" className="text-sm">{t('lanterns.gateway.error')}</p>}
    </div>
  );
}

function SimulatedBody({ lanterns, gateway }: { lanterns: Record<Side, Lantern>; gateway?: GatewayPort }) {
  const [board, setBoard] = useState<BoardEntry[]>([]);
  const locale = useLocale();
  // Stable identity so SignalToggle's effect does not restart on every render.
  const lanternsRef = useRef(lanterns);
  const [onDelivered] = useState(() => (side: Side, ids: string[]) => {
    const items = lanternsRef.current[side].items().filter((i) => ids.includes(i.id) && (!gateway || i.delivered));
    setBoard((prev) => {
      const seen = new Set(prev.map((b) => b.id));
      const fresh = items.filter((i) => !seen.has(i.id)).map((i): BoardEntry => ({ id: i.id, kind: i.kind, text: i.sealed ? null : i.text, drill: i.drill, via: side }));
      return fresh.length ? [...fresh, ...prev] : prev;
    });
  });

  return (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-bone/70">{gateway ? t('lanterns.gateway.noteReal') : t('lanterns.gateway.note')}</p>
        <SignalToggle side="a" lantern={lanterns.a} gateway={gateway} onDelivered={onDelivered} />
        <SignalToggle side="b" lantern={lanterns.b} gateway={gateway} onDelivered={onDelivered} />
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          {t('lanterns.board.title')}
          {!gateway && <span className="rounded-md border border-bone/60 px-2 font-mono text-xs">{t('lanterns.board.simulated')}</span>}
        </h3>
        {board.length === 0 ? (
          <p className="text-sm text-bone/70">{t('lanterns.board.empty')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {board.map((b) => {
              const kind = kindById(b.kind);
              return (
                <li key={b.id} className="flex gap-2 rounded-xl border border-white/10 p-2 text-sm">
                  {kind && <KindIcon path={kind.icon} kind={kind.id} />}
                  <span className="min-w-0 flex-1 break-words">
                    <span className="font-semibold">{kind ? kind.strings[locale].label : b.kind}</span>{' '}
                    {b.text ?? t('lanterns.list.sealed')}
                    <span className="block font-mono text-xs text-bone/70">
                      {b.drill && `${t('lanterns.mode.drill')} · `}
                      {t('lanterns.board.from', { phone: t(PHONES[b.via]) })}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
  );
}

/** One press, one upload: a phone "finds signal" and syncs its pending DRILL flames with the real gateway. */
function RealBody({
  lanterns, client, onUnreachable, primary, onBoard,
}: {
  lanterns: Record<Side, Lantern>;
  client: GatewayClient;
  onUnreachable: (v: boolean) => void;
  /** Called after an upload the board acknowledged, with the ids it newly marked delivered. */
  onBoard: (ids: string[]) => void;
  /** The gateway action is the next step, so Phone A's button is the primary one. */
  primary: boolean;
}) {
  const locale = useLocale();
  const [running, setRunning] = useState<Side | null>(null);
  const [status, setStatus] = useState<string>('');
  const [notices, setNotices] = useState<Notice[] | null>(null);
  const [synced, setSynced] = useState(false);

  async function findSignal(side: Side) {
    if (running) return;
    setRunning(side);
    try {
      const lantern = lanterns[side];
      const held = lantern.items();
      const before = new Set(held.filter((i) => i.delivered).map((i) => i.id));
      // Pulled messages count as delivered too (they are on the board); only flames this phone held before the
      // sync can be ones it just delivered.
      const heldIds = new Set(held.map((i) => i.id));
      const s = await syncLantern(lantern, client);
      if (s.state === 'offline' || (s.state === 'error' && s.error.kind !== 'http')) {
        onUnreachable(true);
        setStatus(t('lanterns.real.unreachable'));
        return;
      }
      onUnreachable(false);
      const m = syncMessage(s);
      setStatus(t(m.key, m.vars));
      onBoard(lantern.items().filter((i) => i.delivered && !before.has(i.id) && heldIds.has(i.id)).map((i) => i.id));
      // The upload is done: free the buttons now. Reading the board back can take a moment on a full board.
      setRunning(null);
      setSynced(true);
      const board = await loadNotices(client);
      if (board.status === 'ok') setNotices(board.notices);
      else if (board.status === 'offline') {
        onUnreachable(true);
        setStatus(t('lanterns.real.unreachable'));
      } else setStatus(t('lanterns.real.boardError'));
    } catch {
      onUnreachable(true);
      setStatus(t('lanterns.real.unreachable'));
    } finally {
      setRunning(null);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-bone/70">{t('lanterns.real.note')}</p>
      {(['a', 'b'] as const).map((side) => (
        <Button key={side} variant={primary && !synced && side === 'a' ? 'primary' : 'quiet'} disabled={running !== null} aria-disabled={running !== null} onClick={() => void findSignal(side)}>
          {running === side ? t('lanterns.real.running') : t(`lanterns.real.find.${side}`)}
        </Button>
      ))}
      <p role="status" className="min-h-6 text-sm">{status}</p>
      {synced && <ButtonLink variant={primary ? 'primary' : 'quiet'} href={hrefFor('board')}>{t('lanterns.real.openBoard')}</ButtonLink>}
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        {t('lanterns.board.title')}
        <span className="rounded-md border border-fire/60 px-2 font-mono text-xs">{t('lanterns.board.real')}</span>
      </h3>
      {notices === null || notices.length === 0 ? (
        <p className="text-sm text-bone/70">{notices === null ? t('lanterns.real.boardUnknown') : t('lanterns.board.empty')}</p>
      ) : (
        <ul className="flex flex-col gap-2" data-testid="real-board">
          {/* A preview: identical copies as one row, the reader's language first, at most four. The board has the rest. */}
          {groupSame(notices)
            .sort((x, y) => Number(scriptOf(y.item.text) === locale) - Number(scriptOf(x.item.text) === locale))
            .slice(0, 4)
            .map(({ item: n, count }) => {
            const kind = kindById(n.kind);
            return (
              <li key={n.id} className="flex gap-2 rounded-xl border border-white/10 p-2 text-sm">
                {kind && <KindIcon path={kind.icon} kind={kind.id} />}
                <span className="min-w-0 flex-1 break-words">
                  <span className="font-semibold">{kind ? kind.strings[locale].label : n.kind}</span> {n.text}
                  <span className="block font-mono text-xs text-bone/70">
                    {n.drill && `${t('lanterns.mode.drill')} · `}
                    {n.place}
                    {count > 1 && ` · ×${count}`}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {!synced && <ButtonLink variant="quiet" href={hrefFor('board')}>{t('lanterns.real.openBoard')}</ButtonLink>}
    </div>
  );
}

function GatewayStrip({
  lanterns, gateway, drill, client, primary, onBoard, drillSwitch,
}: {
  lanterns: Record<Side, Lantern>;
  gateway?: GatewayPort;
  drill: boolean;
  client: GatewayClient;
  primary: boolean;
  onBoard: (ids: string[]) => void;
  drillSwitch: ReactNode;
}) {
  const real = drill && !gateway;
  const [unreachable, setUnreachable] = useState(false);
  return (
    <Card title={t('lanterns.gateway.title')}>
      <div className="flex flex-col gap-3">
        {drillSwitch}
        {real && <RealBody lanterns={lanterns} client={client} onUnreachable={setUnreachable} primary={primary} onBoard={onBoard} />}
        {(!real || unreachable) && <SimulatedBody lanterns={lanterns} gateway={gateway} />}
        {!gateway && (!real || unreachable) && <p className="text-sm">{t('lanterns.gateway.why')}</p>}
        {!gateway && !real && <ButtonLink variant="quiet" href={hrefFor('board')}>{t('lanterns.real.openBoard')}</ButtonLink>}
        {drill && <p className="text-sm text-bone/80">{t('lanterns.drill.passphrase', { word: DEMO_PASSPHRASE })}</p>}
      </div>
    </Card>
  );
}

// ---- the section ----------------------------------------------------------------------------------------

const MOOD: Record<string, GhostMood> = { running: 'calm', done: 'happy', doneSignal: 'happy', board: 'happy', failed: 'worried' };

/** How many flames each phone holds, and the most hops any flame has walked. As a string so the snapshot is stable. */
function useCounts(lanterns: Record<Side, Lantern> | null): { a: number; b: number; hops: number } {
  const key = useSyncExternalStore(
    (cb) => {
      if (!lanterns) return () => {};
      const offs = [lanterns.a.subscribe(cb), lanterns.b.subscribe(cb)];
      return () => offs.forEach((off) => off());
    },
    () => {
      if (!lanterns) return '0 0 0';
      const [a, b] = [lanterns.a.items(), lanterns.b.items()];
      return `${a.length} ${b.length} ${Math.max(0, ...a.map((i) => i.hops), ...b.map((i) => i.hops))}`;
    },
    () => '0 0 0',
  );
  const [a = 0, b = 0, hops = 0] = key.split(' ').map(Number);
  return { a, b, hops };
}

export function TwoLanternsSection({ gateway, client }: { gateway?: GatewayPort; client?: GatewayClient }) {
  const locale = useLocale();
  const reduced = useReducedMotion();
  const [lanterns, setLanterns] = useState<Record<Side, Lantern> | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [phase, dispatch] = useReducer(reduce, IDLE);
  const [shown, setShown] = useState<QrMatrix | null>(null);
  const [busy, setBusy] = useState(false);
  const [drill, setDrill] = useState(false);
  const [drillNote, setDrillNote] = useState('');
  const abort = useRef<AbortController | null>(null);
  const drillId = useId();
  const [realClient] = useState(() => client ?? createGatewayClient());

  useEffect(() => {
    let alive = true;
    Promise.all([createLantern(makeEnv(), memoryPersistence()), createLantern(makeEnv(), memoryPersistence())])
      .then(([a, b]) => alive && setLanterns({ a, b }))
      .catch(() => alive && setLoadError(true));
    return () => {
      alive = false;
      abort.current?.abort();
    };
  }, []);

  async function pass(from: Side) {
    if (!lanterns || busy || phase.kind === 'running') return;
    setOnBoard(false);
    setBusy(true);
    const ac = new AbortController();
    abort.current = ac;
    try {
      const decoder = await sharedDecoder();
      const io = createBrowserIO(decoder, setShown);
      // A short pass completes on its first frame. Hold the end so the QR code and the crossing can be seen
      // (the pacing target in pacing.ts); with reduced motion the result shows at once.
      const t0 = performance.now();
      let end: PhaseEvent | null = null;
      const paced = (e: PhaseEvent) => (!reduced && (e.type === 'complete' || e.type === 'fail') ? (end = e) : dispatch(e));
      await runExchange(lanterns[from], lanterns[other(from)], from, io, { dispatch: paced, signal: ac.signal });
      const wait = MIN_TOTAL_MS - (performance.now() - t0);
      if (end && wait > 0) await new Promise((r) => setTimeout(r, wait));
      if (end) dispatch(end);
    } catch {
      dispatch({ type: 'start', from, frames: 0 });
      dispatch({ type: 'fail', reason: 'error' });
    } finally {
      setShown(null);
      setBusy(false);
    }
  }

  async function setBothDrill(on: boolean) {
    if (!lanterns) return;
    await Promise.all([lanterns.a.updateSettings({ drill: on }), lanterns.b.updateSettings({ drill: on })]);
    setDrill(on);
  }

  async function loadDrill() {
    if (!lanterns) return;
    const n = await loadDemoDrill(lanterns.a);
    await setBothDrill(true);
    setDrillNote(tn('lanterns.drill.loaded', n));
  }

  const counts = useCounts(lanterns);
  const bothEmpty = counts.a === 0 && counts.b === 0;
  // The phone that holds flames is the one to pass from (Phone A unless only B has any).
  const holder: Side = counts.a === 0 && counts.b > 0 ? 'b' : 'a';
  const [passed, setPassed] = useState(false);
  const [onBoard, setOnBoard] = useState(false);
  const [realIds, setRealIds] = useState<ReadonlySet<string>>(() => new Set());
  const [caught, setCaught] = useState<Record<Side, ReadonlySet<string>>>(() => ({ a: new Set(), b: new Set() }));
  useEffect(() => {
    if (phase.kind !== 'done' || phase.addedIds.length === 0) return;
    const to = other(phase.from);
    setCaught((prev) => ({ ...prev, [to]: new Set([...prev[to], ...phase.addedIds]) }));
  }, [phase]);
  useEffect(() => {
    if (phase.kind === 'done') setPassed(true);
  }, [phase.kind]);
  // The HOP counter ticks only once the flame has landed, never while it is still on the road.
  const [hops, setHops] = useState(0);
  useEffect(() => {
    if (phase.kind !== 'running') setHops(counts.hops);
  }, [phase.kind, counts.hops]);
  // The one mint button follows the step: load data, then pass, then reach signal.
  const step: 'load' | 'pass' | 'signal' = bothEmpty ? 'load' : passed ? 'signal' : 'pass';
  // The guide says the next step in one line, whatever the step.
  const ghostKey =
    phase.kind === 'running' ? 'running'
    : phase.kind === 'failed' ? (phase.reason === 'nothing' ? 'nothing' : 'failed')
    : onBoard ? 'board'
    : phase.kind === 'done' ? (drill && !gateway ? 'doneSignal' : 'done')
    : bothEmpty ? 'load'
    : holder === 'a' ? 'pass' : 'passB';
  const ghostVars = phase.kind === 'done' ? { phone: t(PHONES[other(phase.from)]) } : undefined;

  const stage = useRef<HTMLDivElement>(null);
  const anchorA = useRef<HTMLDivElement>(null);
  const anchorB = useRef<HTMLDivElement>(null);
  const [anchors] = useState(() => ({ a: anchorA, b: anchorB }));
  const sendingSide = phase.kind === 'running' ? phase.from : undefined;
  const showNext = step === 'signal' && !onBoard && drill && !gateway;

  return (
    <section className="flex flex-col gap-3" aria-labelledby="two-lanterns-h">
      <style>{`
        @keyframes onibi-sweep { from { top: 0 } to { top: calc(100% - 4px) } }
        .onibi-sweep { animation: onibi-sweep 1.2s linear infinite alternate; }
        @media (prefers-reduced-motion: reduce) { .onibi-sweep { animation: none; display: none; } }
      `}</style>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between lg:gap-8">
        <div className="flex flex-col gap-1 lg:max-w-md">
          <h2 id="two-lanterns-h" tabIndex={-1} className="text-xl font-semibold">{t('lanterns.title')}</h2>
          <p className="text-sm text-bone/80">{t('lanterns.intro')}</p>
        </div>
        <div className="lg:flex-1">
          <Ghost mood={MOOD[ghostKey] ?? 'calm'} line={t(`lanterns.ghost.${ghostKey}`, ghostVars)} size="small" live />
        </div>
      </div>

      {loadError && <p role="alert">{t('lanterns.loadError')}</p>}
      {!lanterns && !loadError && <p role="status">{t('lanterns.loading')}</p>}
      {lanterns && (
        <>
          {/* On a narrow screen the signal panel sits below both phones. At that step the Load row becomes a jump to it,
              in the same place, so nothing below moves. */}
          <div className="flex items-center gap-x-4">
            <Button variant={step === 'load' ? 'primary' : 'quiet'} className={`shrink-0 ${step === 'load' ? 'shadow-[0_0_24px_rgba(127,224,200,0.35)]' : ''} ${showNext ? 'max-lg:hidden' : ''}`} onClick={() => void loadDrill()}>{t('lanterns.drill.load')}</Button>
            <p role="status" className={`min-w-0 text-sm text-bone/90 ${showNext ? 'max-lg:sr-only' : ''}`}>{drillNote}</p>
            {showNext && (
              <Button
                className="shadow-[0_0_24px_rgba(127,224,200,0.35)] lg:hidden"
                onClick={() => {
                  const el = document.getElementById('signal-strip');
                  const reducedNow = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                  el?.scrollIntoView({ behavior: reducedNow ? 'auto' : 'smooth', block: 'start' });
                  el?.querySelector<HTMLButtonElement>('button:not([disabled])')?.focus({ preventScroll: true });
                }}
              >
                {t('lanterns.next.signal')}
              </Button>
            )}
          </div>
          {/* Top padding leaves room for the road's crest and the HOP counter above the phones. */}
          <div ref={stage} data-sending={sendingSide} className="onibi-stage relative grid items-start gap-x-3 gap-y-4 pt-16 sm:gap-x-10 sm:pt-24 lg:gap-x-20">
            <NightTown />
            {(['a', 'b'] as const).map((side) => (
              <LanternProvider key={side} lantern={lanterns[side]}>
                <Phone side={side} address={lanterns[side].identity.address} phase={phase} shown={shown} busy={busy} onPass={(s) => void pass(s)} locale={locale} reduced={reduced} bothEmpty={bothEmpty} primary={step === 'pass' && side === holder} anchor={anchors[side]} realIds={realIds} caughtIds={caught[side]} />
              </LanternProvider>
            ))}
            <div id="signal-strip" className="relative col-span-2 min-w-0 scroll-mt-4 rounded-2xl bg-night lg:col-span-1">
              <GatewayStrip
                lanterns={lanterns}
                gateway={gateway}
                drill={drill}
                client={realClient}
                primary={step === 'signal'}
                onBoard={(ids) => {
                  setOnBoard(true);
                  if (ids.length) setRealIds((prev) => new Set([...prev, ...ids]));
                }}
                drillSwitch={
                  <label htmlFor={drillId} className="flex min-h-12 items-center gap-3 text-sm">
                    <input id={drillId} type="checkbox" role="switch" className="size-6 shrink-0 accent-fire" checked={drill} onChange={(e) => void setBothDrill(e.target.checked)} />
                    <span>{t('lanterns.drillSwitch')}</span>
                  </label>
                }
              />
            </div>
            <Road phase={phase} anchors={anchors} stage={stage} hops={hops} reduced={reduced} label={t('lanterns.road.hop', { n: hops })} />
          </div>
        </>
      )}
    </section>
  );
}
