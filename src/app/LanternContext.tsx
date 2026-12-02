import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import type { Lantern, LanternItem, LanternSettings } from './engine.types';

const Ctx = createContext<Lantern | null>(null);

export function LanternProvider({ lantern, children }: { lantern: Lantern; children: ReactNode }) {
  return <Ctx.Provider value={lantern}>{children}</Ctx.Provider>;
}

export function useLantern(): Lantern {
  const l = useContext(Ctx);
  if (!l) throw new Error('useLantern must be used inside <LanternProvider>');
  return l;
}

/** Re-renders when the lantern's items or settings change. */
export function useLanternItems(): LanternItem[] {
  const l = useLantern();
  return useSyncExternalStore(l.subscribe, () => versioned(l).items);
}

export function useLanternSettings(): LanternSettings {
  const l = useLantern();
  return useSyncExternalStore(l.subscribe, () => versioned(l).settings);
}

// useSyncExternalStore needs referentially stable snapshots between changes.
const cache = new WeakMap<Lantern, { items: LanternItem[]; settings: LanternSettings; tick: number }>();
const ticks = new WeakMap<Lantern, number>();
function versioned(l: Lantern) {
  // Snapshot is rebuilt only after subscribe() fires; see engine implementation, which calls listeners
  // after bumping its own version. We detect change by a cheap signature.
  const items = l.items();
  const settings = l.settings();
  const prev = cache.get(l);
  const sig = items.map((i) => `${i.id}:${i.delivered}:${i.hops}`).join(',') + JSON.stringify(settings);
  const prevSig = prev && prev.items.map((i) => `${i.id}:${i.delivered}:${i.hops}`).join(',') + JSON.stringify(prev.settings);
  if (prev && prevSig === sig) return prev;
  const tick = (ticks.get(l) ?? 0) + 1;
  ticks.set(l, tick);
  const next = { items, settings, tick };
  cache.set(l, next);
  return next;
}
