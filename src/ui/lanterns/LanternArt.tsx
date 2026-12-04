// The lantern drawn at the top of each phone, the road between the two lanterns, and the flame that walks it.
// All decorative: every state they show is also said in text next to them.
import { forwardRef, useEffect, useRef, useState, type RefObject } from 'react';
import { t } from '../../i18n';
import { MIN_TOTAL_MS } from './pacing';
import { other, type Phase, type Side } from './phase';

const FLAME = 'M32 4c3 12 18 18 18 36a18 18 0 01-36 0c0-8 4-12 7-16 0 6 3 10 7 10-2-9-1-19 4-30z';
const CORE = 'M32 30c2 6 9 9 9 17a9 9 0 01-18 0c0-5 3-7 5-10 0 3 1 5 3 5-1-4-1-8 1-12z';

/** A chōchin: lacquered caps, ribbed paper. Lit (paper glows, a flame inside) when the phone carries any flame. */
export const LanternArt = forwardRef<HTMLDivElement, { lit: boolean; side: Side }>(function LanternArt({ lit, side }, ref) {
  const paper = `paper-${side}`;
  const clip = `clip-${side}`;
  return (
    <div className="relative mx-auto flex h-16 w-14 items-start justify-center sm:h-32 sm:w-28" aria-hidden="true">
      {/* The light the lantern throws on the dark around it. */}
      <div className={`onibi-glow pointer-events-none absolute -inset-14 rounded-full transition-opacity duration-700 sm:-inset-16 ${lit ? 'opacity-100' : 'opacity-0'}`} style={{ background: 'radial-gradient(circle at 50% 45%, rgba(242,227,194,0.30), rgba(242,227,194,0.08) 38%, transparent 68%)' }} />
      <svg viewBox="0 0 80 100" className="relative h-16 w-14 sm:h-32 sm:w-28">
        <defs>
          <radialGradient id={paper} cx="50%" cy="52%" r="60%">
            <stop offset="0%" stopColor={lit ? '#fff7e2' : '#2b3139'} />
            <stop offset="55%" stopColor={lit ? '#f2e3c2' : '#222830'} />
            <stop offset="100%" stopColor={lit ? '#b89e70' : '#171b21'} />
          </radialGradient>
          <clipPath id={clip}>
            <path d="M24 18C6 30 6 70 24 82h32c18-12 18-52 0-64z" />
          </clipPath>
        </defs>
        <path d="M40 0v10" stroke="#e8e4d8" strokeOpacity="0.5" strokeWidth="2" />
        <rect x="25" y="9" width="30" height="9" rx="2" fill="#15110d" stroke="#e8e4d8" strokeOpacity="0.25" />
        <path d="M24 18C6 30 6 70 24 82h32c18-12 18-52 0-64z" fill={`url(#${paper})`} stroke={lit ? 'none' : '#e8e4d8'} strokeOpacity="0.25" />
        <g clipPath={`url(#${clip})`} stroke={lit ? '#7a5f3a' : '#e8e4d8'} strokeOpacity={lit ? 0.35 : 0.12} strokeWidth="1.4" fill="none">
          {[26, 34, 42, 50, 58, 66, 74].map((y) => (
            <path key={y} d={`M0 ${y}Q40 ${y + 3} 80 ${y}`} />
          ))}
        </g>
        {lit && (
          <g transform="translate(26 30) scale(0.44)" opacity="0.85">
            <g className="onibi-flicker">
              <path d={FLAME} fill="#7fe0c8" opacity="0.75" />
              <path d={CORE} fill="#fffaf0" />
            </g>
          </g>
        )}
        <rect x="27" y="82" width="26" height="8" rx="2" fill="#15110d" stroke="#e8e4d8" strokeOpacity="0.25" />
      </svg>
      {/* The road and the travelling flame are measured from here. */}
      <div ref={ref} className="absolute left-1/2 top-1/2 size-0" />
    </div>
  );
});

type Point = [number, number];
type Flight = { from: Side; target: number; end: 'fly' | 'land' | 'fade'; start: number };

/** The road starts at the top of a lantern, where the flame rises out. */
function endOf(stage: HTMLElement, anchor: HTMLElement | null): Point | null {
  const lantern = anchor?.parentElement;
  if (!lantern) return null;
  const box = stage.getBoundingClientRect();
  const r = lantern.getBoundingClientRect();
  return [r.left + r.width / 2 - box.left, r.top + r.height * 0.1 - box.top];
}

/** Point at e (0..1) on the arc from p to q: it rises over the gap between the phones. */
function along(p: Point, q: Point, e: number): Point {
  const arc = Math.min(72, Math.max(40, Math.abs(q[0] - p[0]) * 0.2));
  return [p[0] + (q[0] - p[0]) * e, p[1] + (q[1] - p[1]) * e - arc * Math.sin(Math.PI * e)];
}

function pathD(p: Point, q: Point): string {
  return Array.from({ length: 33 }, (_, i) => along(p, q, i / 32))
    .map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join('');
}

/**
 * The road between the two lanterns, a HOP counter at its crest, and the flame that lifts out of the sending lantern,
 * walks the road (lighting it behind) and settles into the other one. The flame's place follows the real progress of
 * the pass; the last stretch plays after the pass is complete. With prefers-reduced-motion nothing travels: the road
 * is lit at once when the pass is done, and the text status in each phone says the same thing.
 */
export function Road({
  phase, anchors, stage, hops, reduced, label,
}: {
  phase: Phase;
  anchors: Record<Side, RefObject<HTMLDivElement | null>>;
  stage: RefObject<HTMLDivElement | null>;
  hops: number;
  reduced: boolean;
  /** Text for the HOP counter, for screen readers. */
  label: string;
}) {
  const [flight, setFlight] = useState<Flight | null>(null);
  const [settled, setSettled] = useState(false);
  const flame = useRef<HTMLDivElement>(null);
  const road = useRef<SVGPathElement>(null);
  const lit = useRef<SVGPathElement>(null);
  const badge = useRef<HTMLDivElement>(null);
  const tRef = useRef(0);
  const fromRef = useRef<Side>('a');
  const flightRef = useRef<Flight | null>(null);
  flightRef.current = flight;
  const done = phase.kind === 'done';
  if (phase.kind !== 'idle') fromRef.current = phase.from;

  /** Redraw the road, the lit stretch, the badge and the flame from where the lanterns are now. */
  const draw = useRef<(now: number) => void>(() => {});
  draw.current = (now: number) => {
    const st = stage.current;
    if (!st) return;
    const from = fromRef.current;
    const p = endOf(st, anchors[from].current);
    const q = endOf(st, anchors[other(from)].current);
    if (!p || !q) return;
    const d = pathD(p, q);
    road.current?.setAttribute('d', d);
    lit.current?.setAttribute('d', d);
    const e = flightRef.current ? tRef.current : done ? 1 : 0;
    lit.current?.setAttribute('stroke-dasharray', `${e} 2`);
    const [mx, my] = along(p, q, 0.5);
    if (badge.current) badge.current.style.transform = `translate(${mx}px, ${my}px) translate(-50%, calc(-100% - 34px))`;
    if (flame.current && flightRef.current) {
      const [x, y] = along(p, q, tRef.current);
      flame.current.style.transform = `translate(${x + Math.sin(now / 420) * 2}px, ${y}px) translate(-50%, -70%)`;
    }
  };

  useEffect(() => {
    if (reduced) return setFlight(null);
    if (phase.kind === 'running') {
      const p = phase.total > 0 ? phase.have / phase.total : 0;
      setFlight((f) => {
        const fresh = !f || f.from !== phase.from || f.end !== 'fly';
        if (fresh) tRef.current = 0;
        return { from: phase.from, target: 0.15 + 0.7 * p, end: 'fly', start: fresh ? performance.now() : f.start };
      });
      setSettled(false);
    } else if (phase.kind === 'done') {
      setFlight((f) => (f ? { ...f, target: 1, end: 'land' } : f));
    } else if (phase.kind === 'failed') {
      setFlight((f) => (f ? { ...f, end: 'fade' } : f));
    } else setFlight(null);
  }, [phase, reduced]);

  // Keep the road on the lanterns when the layout moves: a resize, or the phones changing width during a pass.
  useEffect(() => {
    const st = stage.current;
    if (!st) return;
    const ro = new ResizeObserver(() => draw.current(performance.now()));
    ro.observe(st);
    for (const s of ['a', 'b'] as const) {
      const phone = anchors[s].current?.closest('section');
      if (phone) ro.observe(phone);
    }
    // The column change is a 0.5 s transition: follow it for a moment after each phase change.
    let raf = 0;
    const until = performance.now() + 700;
    const follow = (now: number) => {
      draw.current(now);
      if (now < until) raf = requestAnimationFrame(follow);
    };
    raf = requestAnimationFrame(follow);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [stage, anchors, phase.kind]);

  useEffect(() => {
    if (!flight) return;
    let raf = 0;
    let last = performance.now();
    const step = () => {
      const now = performance.now();
      const dt = now - last;
      last = now;
      const t = tRef.current;
      // While in flight it also drifts on with time (a pass reads in about MIN_TOTAL_MS), never past 85%.
      const target = flight.end === 'fly' ? Math.max(flight.target, Math.min(0.85, 0.15 + (0.7 * (now - flight.start)) / MIN_TOTAL_MS)) : flight.target;
      // At most about 1.6 s for the whole road: slow enough to follow with the eye.
      if (flight.end !== 'fade') tRef.current = t < target ? Math.min(target, t + dt / 1600) : t;
      draw.current(now);
      if (flight.end === 'land' && tRef.current >= 1) {
        setSettled(true);
        return;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [flight]);

  // Once it has settled (or flickered out), let that animation play, then remove the flame. The road stays lit.
  const fading = flight?.end === 'fade';
  useEffect(() => {
    if (!settled && !fading) return;
    const id = setTimeout(() => {
      setFlight(null);
      setSettled(false);
    }, 900);
    return () => clearTimeout(id);
  }, [settled, fading]);

  useEffect(() => {
    draw.current(performance.now());
  });

  const cls = settled ? 'onibi-settle' : fading ? 'onibi-fade' : '';
  return (
    <>
      <svg className="pointer-events-none absolute inset-0 z-10 size-full overflow-visible" aria-hidden="true">
        <path ref={road} fill="none" stroke="#e8e4d8" strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="0.1 8" />
        <path ref={lit} pathLength={1} fill="none" stroke="#7fe0c8" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="0 2" style={{ filter: 'drop-shadow(0 0 4px #7fe0c8)' }} />
      </svg>
      {/* The counter changes only after a flame has landed. */}
      <div ref={badge} className="pointer-events-none absolute left-0 top-0 z-10">
        <span key={hops} className={`block whitespace-nowrap rounded-md border bg-night px-2 font-mono text-xs leading-6 ${hops > 0 ? 'onibi-tick border-fire text-fire' : 'border-bone/40 text-bone/80'}`}>
          <span className="sr-only">{label}</span>
          <span aria-hidden="true">{t('lanterns.road.badge', { n: hops })}</span>
        </span>
      </div>
      {flight && (
        <div ref={flame} className="pointer-events-none absolute left-0 top-0 z-20 will-change-transform" aria-hidden="true" data-testid="crossing-flame">
          <div className={cls}>
            <div className="relative">
              <div className="absolute -inset-10 rounded-full" style={{ background: 'radial-gradient(circle, rgba(127,224,200,0.45), rgba(242,227,194,0.12) 45%, transparent 70%)' }} />
              <svg width="44" height="44" viewBox="0 0 64 64" className="relative">
                <g className="onibi-flicker">
                  <path d={FLAME} fill="#7fe0c8" />
                  <path d={CORE} fill="#fffaf0" />
                </g>
              </svg>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** Roofs of a sleeping town, unlit: they only show where the lanterns light them. */
export function NightTown() {
  return (
    <svg viewBox="0 0 1200 120" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 top-16 h-28 w-full sm:top-24 sm:h-36" aria-hidden="true">
      <defs>
        <linearGradient id="town" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1e2630" />
          <stop offset="100%" stopColor="#0b0f14" />
        </linearGradient>
      </defs>
      <path d="M0 120V68L8 68L35 50L62 68L70 68V110H94V80L100 80L119 62L138 80L144 80V110H168V68L179 68L213 54L247 68L258 68V44L268 44L298 30L328 44L338 44V44L344 44L363 30L382 44L388 44V110H412V80L419 80L442 58L465 80L472 80V104H496V68L502 68L521 54L540 68L546 68V110H570V44L578 44L605 30L632 44L640 44V110H664V56L675 56L709 34L743 56L754 56V110H778V68L784 68L803 50L822 68L828 68V80L839 80L873 58L907 80L918 80V68L929 68L963 50L997 68L1008 68V104H1032V44L1040 44L1067 22L1094 44L1102 44V104H1112V68L1120 68L1147 54L1174 68L1182 68V110H1206V120Z" fill="url(#town)" />
    </svg>
  );
}
