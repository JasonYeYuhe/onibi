// Two Lanterns: two virtual phones in one tab. A pass runs the real path: frames -> QR pixels -> production
// decoder -> the other lantern's catcher. See exchange.ts.
import { useEffect, useId, useReducer, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { createGatewayClient, type GatewayClient } from '../../app/gatewayClient';
import { hrefFor } from '../../app/router';
import { syncLantern, syncMessage } from '../../app/sync';
import { loadNotices, type Notice } from '../board/model';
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
import { createBrowserIO, sharedDecoder } from './browserIO';
import { DEMO_PASSPHRASE, loadDemoDrill } from './demoDrill';
import { runExchange } from './exchange';
import { flameProgress, IDLE, other, reduce, type Phase, type Side } from './phase';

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

function QrView({ matrix, alt }: { matrix: QrMatrix; alt: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) drawToCanvas(ref.current, matrix, 4);
  }, [matrix]);
  return <canvas ref={ref} role="img" aria-label={alt} className="aspect-square w-full max-w-60 self-center rounded-lg bg-white" style={{ imageRendering: 'pixelated' }} />;
}

function KindIcon({ path }: { path: string }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0 fill-fire">
      <path d={path} />
    </svg>
  );
}

function ItemRow({ item, locale, fresh }: { item: LanternItem; locale: Locale; fresh: boolean }) {
  const kind = kindById(item.kind);
  const [opened, setOpened] = useState<string | null>(null);
  const text = item.sealed ? opened : item.text;
  return (
    <li className="flex gap-2 rounded-xl border border-white/10 p-2">
      {kind && <KindIcon path={kind.icon} />}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{kind ? kind.strings[locale].label : item.kind}</p>
        <p className="break-words text-sm">{text ?? t('lanterns.list.sealed')}</p>
        {text === null && <SealedUnlock id={item.id} onOpened={setOpened} />}
        <p className="mt-1 flex flex-wrap gap-x-2 font-mono text-xs text-bone/70">
          {fresh && <span className="text-fire">{t('lanterns.list.new')}</span>}
          {item.drill && <span>{t('lanterns.mode.drill')}</span>}
          <span>{item.mine ? t('lanterns.list.mine') : t('lanterns.list.carried')}</span>
          <span>{tn('lanterns.list.hops', item.hops)}</span>
          <span>{item.delivered ? t('lanterns.list.delivered') : t('lanterns.list.waiting')}</span>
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
    <div className="relative h-24 overflow-hidden rounded-xl border-2 border-dashed border-fire/60" aria-hidden="true">
      {!reduced && <div className="onibi-sweep absolute inset-x-0 top-0 h-1 bg-fire shadow-[0_0_12px_var(--color-fire)]" />}
    </div>
  );
}

function Phone({
  side, phase, shown, busy, onPass, locale, reduced, bothEmpty, primary,
}: {
  side: Side;
  phase: Phase;
  shown: QrMatrix | null;
  busy: boolean;
  onPass: (from: Side) => void;
  locale: Locale;
  reduced: boolean;
  bothEmpty: boolean;
  primary: boolean;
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

  return (
    <Card>
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold">{t(PHONES[side])}</h3>
          <ModeBadge drill={settings.drill} />
        </div>

        {sending && phase.kind === 'running' && (
          <div className="flex flex-col gap-2">
            {shown && <QrView matrix={shown} alt={t('lanterns.pass.qrAlt', { frame: phase.frame, frames: phase.frames })} />}
            <p role="status" className="text-center font-mono text-sm">
              {t('lanterns.pass.sending', { frame: phase.frame, frames: phase.frames })}
            </p>
          </div>
        )}
        {receiving && phase.kind === 'running' && (
          <div className="flex flex-col gap-2">
            <Viewfinder reduced={reduced} />
            <div className="flex items-center gap-3">
              <Flame progress={flameProgress(phase)} size={56} decorative />
              <p role="status" className="text-sm">
                {phase.total > 0 ? t('lanterns.pass.scanning', { have: phase.have, total: phase.total }) : t('lanterns.pass.scanningStart')}
              </p>
            </div>
          </div>
        )}
        {done && (
          <div className="flex items-center gap-3" role="status">
            <Flame progress={1} size={56} decorative />
            <p className="text-sm">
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

        <KindleForm locale={locale} />

        <Button
          variant={primary ? 'primary' : 'quiet'}
          disabled={running || busy || bothEmpty}
          aria-disabled={running || busy || bothEmpty}
          aria-describedby={bothEmpty ? `${hintId}` : undefined}
          onClick={() => onPass(side)}
        >
          {running || busy ? t('lanterns.pass.busy') : t(`lanterns.pass.to.${other(side)}`)}
        </Button>
        {bothEmpty && (
          <p id={hintId} className="text-sm text-bone/70">
            {t('lanterns.pass.nothing')}
          </p>
        )}

        <h4 className="text-sm font-semibold">{t('lanterns.list.title')}</h4>
        {items.length === 0 ? (
          <p className="text-sm text-bone/70">{t('lanterns.list.empty')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {items.map((i) => (
              <ItemRow key={i.id} item={i} locale={locale} fresh={fresh.has(i.id)} />
            ))}
          </ul>
        )}
      </div>
    </Card>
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
                  {kind && <KindIcon path={kind.icon} />}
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
  lanterns, client, onUnreachable, primary,
}: {
  lanterns: Record<Side, Lantern>;
  client: GatewayClient;
  onUnreachable: (v: boolean) => void;
  /** The gateway action is the next step, so Phone A's button is the primary one. */
  primary: boolean;
}) {
  const locale = useLocale();
  const [running, setRunning] = useState<Side | null>(null);
  const [status, setStatus] = useState<string>('');
  const [notices, setNotices] = useState<Notice[] | null>(null);

  async function findSignal(side: Side) {
    if (running) return;
    setRunning(side);
    try {
      const s = await syncLantern(lanterns[side], client);
      if (s.state === 'offline' || (s.state === 'error' && s.error.kind !== 'http')) {
        onUnreachable(true);
        setStatus(t('lanterns.real.unreachable'));
        return;
      }
      onUnreachable(false);
      const m = syncMessage(s);
      setStatus(t(m.key, m.vars));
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
        <Button key={side} variant={primary && side === 'a' ? 'primary' : 'quiet'} disabled={running !== null} aria-disabled={running !== null} onClick={() => void findSignal(side)}>
          {running === side ? t('lanterns.real.running') : t(`lanterns.real.find.${side}`)}
        </Button>
      ))}
      <p role="status" className="min-h-6 text-sm">{status}</p>
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        {t('lanterns.board.title')}
        <span className="rounded-md border border-fire/60 px-2 font-mono text-xs">{t('lanterns.board.real')}</span>
      </h3>
      {notices === null || notices.length === 0 ? (
        <p className="text-sm text-bone/70">{notices === null ? t('lanterns.real.boardUnknown') : t('lanterns.board.empty')}</p>
      ) : (
        <ul className="flex flex-col gap-2" data-testid="real-board">
          {notices.map((n) => {
            const kind = kindById(n.kind);
            return (
              <li key={n.id} className="flex gap-2 rounded-xl border border-white/10 p-2 text-sm">
                {kind && <KindIcon path={kind.icon} />}
                <span className="min-w-0 flex-1 break-words">
                  <span className="font-semibold">{kind ? kind.strings[locale].label : n.kind}</span> {n.text}
                  <span className="block font-mono text-xs text-bone/70">
                    {n.drill && `${t('lanterns.mode.drill')} · `}
                    {n.place}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <ButtonLink variant="quiet" href={hrefFor('board')}>{t('lanterns.real.openBoard')}</ButtonLink>
    </div>
  );
}

function GatewayStrip({
  lanterns, gateway, drill, client, primary,
}: {
  lanterns: Record<Side, Lantern>;
  gateway?: GatewayPort;
  drill: boolean;
  client: GatewayClient;
  primary: boolean;
}) {
  const real = drill && !gateway;
  const [unreachable, setUnreachable] = useState(false);
  return (
    <Card title={t('lanterns.gateway.title')}>
      <div className="flex flex-col gap-3">
        {real && <RealBody lanterns={lanterns} client={client} onUnreachable={setUnreachable} primary={primary} />}
        {(!real || unreachable) && <SimulatedBody lanterns={lanterns} gateway={gateway} />}
        {!gateway && (!real || unreachable) && <p className="text-sm">{t('lanterns.gateway.why')}</p>}
        {!gateway && !real && <ButtonLink variant="quiet" href={hrefFor('board')}>{t('lanterns.real.openBoard')}</ButtonLink>}
      </div>
    </Card>
  );
}

// ---- the section ----------------------------------------------------------------------------------------

const MOOD: Record<string, GhostMood> = { idle: 'calm', running: 'calm', done: 'happy', failed: 'worried', nothing: 'calm' };

/** True while neither phone holds any flame. */
function useBothEmpty(lanterns: Record<Side, Lantern> | null): boolean {
  return useSyncExternalStore(
    (cb) => {
      if (!lanterns) return () => {};
      const offs = [lanterns.a.subscribe(cb), lanterns.b.subscribe(cb)];
      return () => offs.forEach((off) => off());
    },
    () => (lanterns ? lanterns.a.items().length === 0 && lanterns.b.items().length === 0 : true),
    () => true,
  );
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
    setBusy(true);
    const ac = new AbortController();
    abort.current = ac;
    try {
      const decoder = await sharedDecoder();
      const io = createBrowserIO(decoder, setShown);
      await runExchange(lanterns[from], lanterns[other(from)], from, io, { dispatch, signal: ac.signal });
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

  const bothEmpty = useBothEmpty(lanterns);
  const [passed, setPassed] = useState(false);
  useEffect(() => {
    if (phase.kind === 'done') setPassed(true);
  }, [phase.kind]);
  // The one mint button follows the step: load data, then pass, then reach signal.
  const step: 'load' | 'pass' | 'signal' = bothEmpty ? 'load' : passed ? 'signal' : 'pass';
  const ghostKey = phase.kind === 'failed' && phase.reason === 'nothing' ? 'nothing' : phase.kind;

  return (
    // Breaks out of the shared max-w-xl column (centred, up to 64rem wide) so the two phones sit side by side.
    <div className="relative left-1/2 w-[min(64rem,calc(100vw-2rem))] -translate-x-1/2">
    <section className="@container flex flex-col gap-4" aria-labelledby="two-lanterns-h">
      <style>{`
        @keyframes onibi-sweep { from { top: 0 } to { top: calc(100% - 4px) } }
        .onibi-sweep { animation: onibi-sweep 1.2s linear infinite alternate; }
        @media (prefers-reduced-motion: reduce) { .onibi-sweep { animation: none; display: none; } }
      `}</style>
      {/* The intro keeps the page column's width and left edge; only the two phones use the wide block. */}
      <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
        <h2 id="two-lanterns-h" tabIndex={-1} className="text-2xl font-semibold">{t('lanterns.title')}</h2>
        <p>{t('lanterns.intro')}</p>
        <ol className="flex flex-col gap-1 font-mono text-sm">
          <li>{t('lanterns.step1')}</li>
          <li>{t('lanterns.step2')}</li>
          <li>{t('lanterns.step3')}</li>
        </ol>
        <Ghost mood={MOOD[ghostKey] ?? 'calm'} line={t(`lanterns.ghost.${ghostKey}`)} />
      </div>

      {loadError && <p role="alert">{t('lanterns.loadError')}</p>}
      {!lanterns && !loadError && <p role="status">{t('lanterns.loading')}</p>}
      {lanterns && (
        <>
          <div className="mx-auto flex w-full max-w-xl flex-col gap-2">
            <div className="flex flex-wrap items-center gap-x-4">
              <Button variant={step === 'load' ? 'primary' : 'quiet'} onClick={() => void loadDrill()}>{t('lanterns.drill.load')}</Button>
              <label htmlFor={drillId} className="flex min-h-12 items-center gap-3">
                <input id={drillId} type="checkbox" role="switch" className="size-6 accent-fire" checked={drill} onChange={(e) => void setBothDrill(e.target.checked)} />
                <span>{t('lanterns.drillSwitch')}</span>
              </label>
            </div>
            <p role="status" className="min-h-6 text-sm">{drillNote}</p>
            <p className="text-sm text-bone/70">
              {t('lanterns.drill.passphrase', { word: DEMO_PASSPHRASE })}
            </p>

          </div>
          <div className="grid grid-cols-1 gap-4 @2xl:grid-cols-2">
            {(['a', 'b'] as const).map((side) => (
              <LanternProvider key={side} lantern={lanterns[side]}>
                <Phone side={side} phase={phase} shown={shown} busy={busy} onPass={(s) => void pass(s)} locale={locale} reduced={reduced} bothEmpty={bothEmpty} primary={step === 'pass' && side === 'a'} />
              </LanternProvider>
            ))}
          </div>
          <GatewayStrip lanterns={lanterns} gateway={gateway} drill={drill} client={realClient} primary={step === 'signal'} />
        </>
      )}
    </section>
    </div>
  );
}
