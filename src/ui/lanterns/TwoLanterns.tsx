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
import { drawToCanvas, fitScale } from '../../transports/qr/render';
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
    <span className="rounded-md border border-bone/40 px-1.5 font-mono text-[11px] leading-5">
      {drill ? t('lanterns.mode.drill') : t('lanterns.mode.real')}
    </span>
  );
}

/** The frame the sender shows. Display only (the decoder reads its own offscreen copy); modules stay whole pixels. */
function QrView({ matrix, alt }: { matrix: QrMatrix; alt: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [px, setPx] = useState(0);
  useEffect(() => {
    const c = ref.current;
    const b = box.current;
    if (!c || !b) return;
    drawToCanvas(c, matrix, 1);
    const fit = () => setPx(fitScale(matrix.size, b.clientWidth) * c.width);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(b);
    return () => ro.disconnect();
  }, [matrix]);
  return (
    <div ref={box} className="flex w-full justify-center">
      <canvas
        ref={ref}
        role="img"
        aria-label={alt}
        className="rounded-sm bg-white shadow-[0_0_32px_rgba(232,228,216,0.35)]"
        style={{ imageRendering: 'pixelated', width: px || undefined, height: px || undefined }}
      />
    </div>
  );
}

/** Ember is for urgent needs only; the label beside the icon says the same in words. */
function KindIcon({ path, urgent = false, size = 24 }: { path: string; urgent?: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={`shrink-0 ${urgent ? 'fill-ember' : 'fill-fire'}`}>
      <path d={path} />
    </svg>
  );
}

function ItemRow({ item, locale, fresh }: { item: LanternItem; locale: Locale; fresh: boolean }) {
  const kind = kindById(item.kind);
  const urgent = item.kind === 'need';
  const [opened, setOpened] = useState<string | null>(null);
  const text = item.sealed ? opened : item.text;
  return (
    <li className={`flex gap-1.5 rounded-lg border p-1.5 ${urgent ? 'border-ember/60' : fresh ? 'border-fire/60' : 'border-white/10'}`}>
      {kind && <KindIcon path={kind.icon} urgent={urgent} size={18} />}
      <div className="min-w-0 flex-1">
        <p className={`text-xs font-semibold leading-4 ${urgent ? 'text-ember' : ''}`}>{kind ? kind.strings[locale].label : item.kind}</p>
        <p className="line-clamp-2 break-words text-xs leading-4">{text ?? t('lanterns.list.sealed')}</p>
        {text === null && <SealedUnlock id={item.id} onOpened={setOpened} />}
        <p className="mt-0.5 flex flex-wrap gap-x-1.5 font-mono text-[10px] leading-4 text-bone/75">
          {fresh && <span className="text-fire">{t('lanterns.list.new')}</span>}
          <span>{tn('lanterns.list.hops', item.hops)}</span>
          <span>{item.mine ? t('lanterns.list.mine') : t('lanterns.list.carried')}</span>
          {/* The phone header already says DRILL; a narrow phone keeps only what changes. */}
          {item.drill && <span className="hidden @2xl:inline">{t('lanterns.mode.drill')}</span>}
          <span className={item.delivered ? '' : 'hidden @2xl:inline'}>{item.delivered ? t('lanterns.list.delivered') : t('lanterns.list.waiting')}</span>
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

  const field = 'min-h-12 w-full rounded-lg border border-bone/40 bg-night px-2 text-base text-bone placeholder:text-bone/60';
  return (
    <form onSubmit={submit} className="flex flex-col gap-1.5">
      <label htmlFor={`${id}-k`} className="text-xs">{t('lanterns.form.kind')}</label>
      <select id={`${id}-k`} className={field} value={kind} onChange={(e) => setKind(e.target.value)}>
        {WRITABLE.map((k) => (
          <option key={k.id} value={k.id}>{k.strings[locale].label}</option>
        ))}
      </select>
      {def && <p className="text-xs text-bone/75">{def.strings[locale].hint}</p>}
      <label htmlFor={`${id}-t`} className="text-xs">{t('lanterns.form.text')}</label>
      <input id={`${id}-t`} className={field} value={body} placeholder={t('lanterns.form.textPlaceholder')} onChange={(e) => setBody(e.target.value)} autoComplete="off" />
      <label htmlFor={`${id}-p`} className="text-xs">{t('lanterns.form.passphrase')}</label>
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
      {!sealable && <p id={`${id}-pn`} className="text-xs text-bone/75">{t('lanterns.form.passphraseOff')}</p>}
      <Button type="submit" variant="quiet" className="px-2">{t('lanterns.form.kindle')}</Button>
      <p role="status" className="min-h-5 text-xs">{msg?.text}</p>
    </form>
  );
}

function Viewfinder({ reduced }: { reduced: boolean }) {
  return (
    <div className="relative h-20 overflow-hidden rounded-lg border-2 border-dashed border-fire/60" aria-hidden="true">
      {!reduced && <div className="onibi-sweep absolute inset-x-0 top-0 h-1 bg-fire shadow-[0_0_12px_var(--color-fire)]" />}
    </div>
  );
}

/** Crossed bars: this phone has no signal. Also said in words for screen readers. */
function NoSignal() {
  return (
    <span className="flex items-center gap-1 text-bone/75">
      <svg width="14" height="12" viewBox="0 0 14 12" aria-hidden="true" className="fill-current">
        <rect x="0" y="8" width="2.5" height="4" rx="0.5" opacity="0.5" />
        <rect x="3.5" y="5.5" width="2.5" height="6.5" rx="0.5" opacity="0.5" />
        <rect x="7" y="3" width="2.5" height="9" rx="0.5" opacity="0.5" />
        <rect x="10.5" y="0.5" width="2.5" height="11.5" rx="0.5" opacity="0.5" />
        <path d="M1 1l12 10" stroke="currentColor" strokeWidth="1.5" />
      </svg>
      <span className="sr-only">{t('lanterns.gateway.off')}</span>
    </span>
  );
}

function Phone({
  side, address, phase, shown, busy, onPass, locale, reduced, bothEmpty, primary,
}: {
  side: Side;
  address: string;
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
  const [writing, setWriting] = useState(false);
  const hintId = useId();
  const formId = useId();
  const lit = items.length > 0;

  return (
    <section className="relative flex flex-col items-stretch gap-2" aria-labelledby={`${formId}-h`}>
      {/* Lantern light: the phone glows when it carries flames. */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -inset-4 rounded-[3rem] transition-opacity duration-700 ${lit ? 'opacity-100' : 'opacity-30'}`}
        style={{ background: 'radial-gradient(closest-side, rgba(127,224,200,0.16), transparent)' }}
      />
      <div className="relative rounded-[1.75rem] border border-bone/25 bg-[#151a21] p-1.5 shadow-[0_10px_30px_rgba(0,0,0,0.6)]">
        <div className="flex min-h-36 flex-col gap-2 overflow-hidden rounded-[1.35rem] bg-night px-2 pb-2 pt-1.5 @2xl:min-h-60 @2xl:px-3">
          <div className="mx-auto h-1.5 w-12 rounded-full bg-white/10" aria-hidden="true" />
          <div className="flex items-center justify-between gap-1">
            <h3 id={`${formId}-h`} className="text-sm font-semibold">{t(PHONES[side])}</h3>
            <div className="flex items-center gap-1.5">
              <NoSignal />
              <ModeBadge drill={settings.drill} />
            </div>
          </div>
          <p className="-mt-1 font-mono text-[11px] text-fire/90" aria-label={t('lanterns.node', { address })}>
            {address}
          </p>

          {sending && phase.kind === 'running' && (
            <div className="flex flex-col gap-2">
              {shown && <QrView matrix={shown} alt={t('lanterns.pass.qrAlt', { frame: phase.frame, frames: phase.frames })} />}
              <p role="status" className="text-center font-mono text-xs">
                {t('lanterns.pass.sending', { frame: phase.frame, frames: phase.frames })}
              </p>
            </div>
          )}
          {receiving && phase.kind === 'running' && (
            <div className="flex flex-col gap-2">
              <Viewfinder reduced={reduced} />
              <div className="flex items-center gap-2">
                <Flame progress={flameProgress(phase)} size={40} decorative />
                <p role="status" className="text-xs">
                  {phase.total > 0 ? t('lanterns.pass.scanning', { have: phase.have, total: phase.total }) : t('lanterns.pass.scanningStart')}
                </p>
              </div>
            </div>
          )}
          {done && (
            <div className="flex items-center gap-2 rounded-lg bg-fire/10 p-1.5" role="status">
              <Flame progress={1} size={40} decorative />
              <p className="text-xs">
                {tn('lanterns.pass.caught', done.added)}
                {done.known > 0 && ` ${t('lanterns.pass.known', { n: done.known })}`}
                {done.rejected > 0 && ` ${tn('lanterns.pass.rejected', done.rejected)}`}
              </p>
            </div>
          )}
          {failed && (
            <p role="status" className="rounded-lg border border-bone/60 p-1.5 text-xs">
              {failed.reason === 'nothing' ? t('lanterns.pass.nothing') : t('lanterns.pass.failed')}
            </p>
          )}

          {writing && (
            <div id={formId}>
              <KindleForm locale={locale} />
            </div>
          )}

          {!sending && (
            <>
              <h4 className="sr-only">{t('lanterns.list.title')}</h4>
              {items.length === 0 ? (
                !receiving && <p className="text-xs text-bone/75">{t('lanterns.list.empty')}</p>
              ) : (
                <ul className="flex max-h-44 flex-col gap-1.5 overflow-y-auto pr-0.5 @2xl:max-h-52">
                  {items.map((i) => (
                    <ItemRow key={i.id} item={i} locale={locale} fresh={fresh.has(i.id)} />
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </div>

      <Button
        variant={primary ? 'primary' : 'quiet'}
        className={`px-2 leading-tight ${primary ? 'shadow-[0_0_24px_rgba(127,224,200,0.45)]' : ''}`}
        disabled={running || busy || bothEmpty}
        aria-disabled={running || busy || bothEmpty}
        aria-describedby={bothEmpty && side === 'a' ? hintId : undefined}
        onClick={() => onPass(side)}
      >
        {running || busy ? t('lanterns.pass.busy') : t(`lanterns.pass.to.${other(side)}`)}
      </Button>
      {bothEmpty && side === 'a' && (
        <p id={hintId} className="text-xs text-bone/75">
          {t('lanterns.pass.nothing')}
        </p>
      )}
      <Button variant="quiet" className="px-2 text-sm" aria-expanded={writing} aria-controls={writing ? formId : undefined} onClick={() => setWriting((w) => !w)}>
        {writing ? t('lanterns.write.close') : t('lanterns.write')}
      </Button>
    </section>
  );
}

/** Point on the road's curve, in percent of the road box. t = 0 at Phone A, 1 at Phone B. */
const ROAD = { p: [[25, 82], [38, 6], [62, 6], [75, 82]] as const };
/** The road as an SVG path in pixels for a box of w x h; reversed runs from Phone B to Phone A. */
function roadPath(w: number, h: number, reversed: boolean): string {
  const pts = (reversed ? [...ROAD.p].reverse() : ROAD.p).map(([x, y]) => `${(x * w) / 100} ${(y * h) / 100}`);
  return `M${pts[0]} C${pts[1]} ${pts[2]} ${pts[3]}`;
}
function roadPoint(tt: number): [number, number] {
  const u = 1 - tt;
  const [p0, p1, p2, p3] = ROAD.p;
  const at = (i: 0 | 1) => u * u * u * p0[i] + 3 * u * u * tt * p1[i] + 3 * u * tt * tt * p2[i] + tt * tt * tt * p3[i];
  return [at(0), at(1)];
}

/**
 * The night road between the two nodes. The flame's place on it follows the pieces actually caught, so it never runs
 * ahead of the real pass. With reduced motion it does not travel: it is at one node or the other, and the caption says where.
 */
function Road({ phase, reduced, addr }: { phase: Phase; reduced: boolean; addr: Record<Side, string> }) {
  let along: number | null = null;
  let caption = t('lanterns.road.idle');
  let hops = 0;
  if (phase.kind === 'running') {
    const p = reduced ? 0 : 0.05 + 0.9 * flameProgress(phase);
    along = phase.from === 'a' ? p : 1 - p;
    caption = phase.total > 0 ? t('lanterns.road.running', { have: phase.have, total: phase.total }) : t('lanterns.road.leaving', { from: addr[phase.from] });
  } else if (phase.kind === 'done') {
    along = phase.from === 'a' ? 1 : 0;
    hops = 1;
    caption = t('lanterns.road.done', { to: addr[other(phase.from)] });
  } else if (phase.kind === 'failed' && phase.reason !== 'nothing') {
    caption = t('lanterns.road.failed');
  }
  const lit = along === null ? 0 : phase.kind !== 'idle' && phase.from === 'b' ? 1 - along : along;
  const box = useRef<HTMLDivElement>(null);
  const [[w, h], setSize] = useState<[number, number]>([400, 100]);
  useEffect(() => {
    const b = box.current;
    if (!b) return;
    const fit = () => setSize([b.clientWidth || 400, b.clientHeight || 100]);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(b);
    return () => ro.disconnect();
  }, []);
  const pos = along === null ? null : roadPoint(along);
  const reverse = phase.kind !== 'idle' && phase.from === 'b';
  return (
    <div ref={box} className="relative mx-auto h-24 w-full max-w-3xl @2xl:h-28" aria-hidden="true">
      {/* Drawn in real pixels (not a stretched viewBox) so dots stay round and the lit length is exact. */}
      <svg viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 size-full overflow-visible">
        <path d={roadPath(w, h, false)} fill="none" stroke="#e8e4d8" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" strokeDasharray="0.1 7" />
        {lit > 0 && (
          <path
            d={roadPath(w, h, reverse)}
            pathLength={1}
            fill="none"
            stroke="#7fe0c8"
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray={`${lit} 2`}
            className={reduced ? '' : 'transition-[stroke-dasharray] duration-500 ease-out'}
            style={{ filter: 'drop-shadow(0 0 4px #7fe0c8)' }}
          />
        )}
      </svg>
      {(['a', 'b'] as const).map((s) => (
        <div key={s} className="absolute" style={{ left: s === 'a' ? '25%' : '75%', top: '82%' }}>
          <span className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-fire bg-night shadow-[0_0_10px_#7fe0c8]" />
          <span className={`absolute -translate-y-1/2 whitespace-nowrap font-mono text-[11px] text-bone/80 ${s === 'a' ? 'right-3' : 'left-3'}`}>{addr[s]}</span>
        </div>
      ))}
      <div className="absolute left-1/2 top-[30%] flex w-[44%] -translate-x-1/2 flex-col items-center gap-1 text-center">
        <span key={hops} className={`rounded-md border px-2 font-mono text-[11px] leading-5 ${hops ? 'onibi-tick border-fire text-fire' : 'border-bone/30 text-bone/75'}`}>
          {t('lanterns.road.hop', { n: hops })}
        </span>
        <span className="font-mono text-[11px] leading-4 text-bone/80">{caption}</span>
      </div>
      {pos && (
        <div
          className={`absolute -translate-x-1/2 -translate-y-[85%] ${reduced ? '' : 'transition-[left,top] duration-500 ease-out'}`}
          style={{ left: `${pos[0]}%`, top: `${pos[1]}%`, filter: 'drop-shadow(0 0 10px #7fe0c8)' }}
        >
          <Flame size={30} decorative />
        </div>
      )}
    </div>
  );
}

/** An abstract street map at night: roads, blocks and a river. No tiles, no place names, decoration only. */
function NightMap() {
  return (
    <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
      <path d="M-20 230 C80 200 140 260 230 228 S360 190 430 214" fill="none" stroke="#7fe0c8" strokeOpacity="0.05" strokeWidth="22" />
      <g stroke="#e8e4d8" strokeOpacity="0.07" fill="none">
        <path d="M0 60h400M0 140h400M0 270h400M70 0v300M190 0v300M320 0v300" strokeWidth="5" />
        <path d="M-10 10 L160 300M260 -10 L410 120M0 100h70M190 40h130M320 180h80M70 190h120" strokeWidth="2" />
      </g>
      <g fill="#e8e4d8" fillOpacity="0.025">
        <rect x="80" y="70" width="100" height="60" rx="3" />
        <rect x="200" y="70" width="110" height="60" rx="3" />
        <rect x="200" y="150" width="50" height="40" rx="3" />
        <rect x="330" y="70" width="60" height="60" rx="3" />
        <rect x="10" y="150" width="50" height="40" rx="3" />
      </g>
    </svg>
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
                  {kind && <KindIcon path={kind.icon} urgent={kind.id === 'need'} />}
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
                {kind && <KindIcon path={kind.icon} urgent={kind.id === 'need'} />}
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

const MOOD: Record<string, GhostMood> = { idle: 'calm', load: 'calm', pass: 'happy', running: 'calm', done: 'happy', failed: 'worried', nothing: 'calm' };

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
  // The guide speaks to the step until a pass has started, then to the pass itself.
  const ghostKey =
    phase.kind === 'failed' && phase.reason === 'nothing' ? 'nothing' : phase.kind === 'idle' ? (step === 'load' ? 'load' : 'pass') : phase.kind;
  const addr: Record<Side, string> = { a: lanterns?.a.identity.address ?? '…', b: lanterns?.b.identity.address ?? '…' };

  return (
    // Breaks out of the shared max-w-xl column (centred, up to 72rem wide) so the night map can hold both phones.
    <div className="relative left-1/2 w-[min(72rem,calc(100vw-1rem))] -translate-x-1/2">
      <section
        className="@container relative overflow-hidden rounded-3xl border border-white/10 bg-[#070a0e]"
        aria-labelledby="two-lanterns-h"
      >
        <style>{`
          @keyframes onibi-sweep { from { top: 0 } to { top: calc(100% - 4px) } }
          .onibi-sweep { animation: onibi-sweep 1.2s linear infinite alternate; }
          @keyframes onibi-tick { from { transform: translateY(-4px); opacity: 0.2 } to { transform: none; opacity: 1 } }
          .onibi-tick { animation: onibi-tick 0.5s ease-out; }
          @media (prefers-reduced-motion: reduce) { .onibi-sweep { animation: none; display: none; } .onibi-tick { animation: none; } }
        `}</style>
        <NightMap />
        <div className="relative flex flex-col gap-2 p-2 pt-3 @2xl:gap-3 @2xl:p-5">
          <div className="flex flex-col gap-2 px-1 @2xl:flex-row @2xl:items-end @2xl:justify-between">
            <div className="flex flex-col gap-1">
              <h2 id="two-lanterns-h" tabIndex={-1} className="flex items-baseline gap-2 text-lg font-semibold @2xl:text-xl">
                {t('lanterns.title')}
                <span className="font-mono text-[11px] font-normal text-fire/90">{t('lanterns.offline')}</span>
              </h2>
              <Ghost compact mood={MOOD[ghostKey] ?? 'calm'} line={t(`lanterns.ghost.${ghostKey}`)} />
            </div>
            {lanterns && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Button variant={step === 'load' ? 'primary' : 'quiet'} className={step === 'load' ? 'shadow-[0_0_24px_rgba(127,224,200,0.45)]' : ''} onClick={() => void loadDrill()}>
                  {t('lanterns.drill.load')}
                </Button>
                <p role="status" className="text-xs text-bone/80 empty:hidden">{drillNote}</p>
              </div>
            )}
          </div>

          {loadError && <p role="alert">{t('lanterns.loadError')}</p>}
          {!lanterns && !loadError && <p role="status">{t('lanterns.loading')}</p>}
          {lanterns && (
            <div className="grid grid-cols-1 gap-4 @5xl:grid-cols-[minmax(0,1fr)_18rem]">
              <div className="flex flex-col">
                <Road phase={phase} reduced={reduced} addr={addr} />
                <div className="mx-auto grid w-full max-w-3xl grid-cols-2 gap-3 @2xl:gap-16 @2xl:px-6">
                  {(['a', 'b'] as const).map((side) => (
                    <LanternProvider key={side} lantern={lanterns[side]}>
                      <Phone
                        side={side}
                        address={addr[side]}
                        phase={phase}
                        shown={shown}
                        busy={busy}
                        onPass={(s) => void pass(s)}
                        locale={locale}
                        reduced={reduced}
                        bothEmpty={bothEmpty}
                        primary={step === 'pass' && side === 'a'}
                      />
                    </LanternProvider>
                  ))}
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <GatewayStrip lanterns={lanterns} gateway={gateway} drill={drill} client={realClient} primary={step === 'signal'} />
                <label htmlFor={drillId} className="flex min-h-12 items-center gap-3 px-1 text-sm">
                  <input id={drillId} type="checkbox" role="switch" className="size-6 accent-fire" checked={drill} onChange={(e) => void setBothDrill(e.target.checked)} />
                  <span>{t('lanterns.drillSwitch')}</span>
                </label>
                <p className="px-1 text-xs text-bone/75">{t('lanterns.drill.passphrase', { word: DEMO_PASSPHRASE })}</p>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
