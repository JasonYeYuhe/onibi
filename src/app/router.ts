import { useSyncExternalStore } from 'react';

export const ROUTES = ['landing', 'lantern', 'kindle', 'pass', 'catch', 'board', 'about', 'settings'] as const;
export type Route = (typeof ROUTES)[number];

/** `#/pass` -> `pass`. Empty or unknown hashes land on the landing page. */
export function parseHash(hash: string): Route {
  const name = hash.replace(/^#\/?/, '').split(/[/?]/)[0] ?? '';
  return (ROUTES as readonly string[]).includes(name) ? (name as Route) : 'landing';
}

export function hrefFor(route: Route): string {
  return route === 'landing' ? '#/' : `#/${route}`;
}

function subscribe(fn: () => void): () => void {
  window.addEventListener('hashchange', fn);
  return () => window.removeEventListener('hashchange', fn);
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => '');
  return parseHash(hash);
}
