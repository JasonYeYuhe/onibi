import { useEffect, useRef, type ReactNode } from 'react';
import { t } from '../i18n';
import { hrefFor, useRoute, type Route } from './router';
import { useLocale } from './useLocale';
import { NavIcon } from '../ui/NavIcon';
import { focusHeading } from '../ui/focus';
import { Screen } from '../ui/screens';

/** Routes shown in the bottom bar. About and Settings are reached from the footer links. */
const NAV: readonly Route[] = ['landing', 'lantern', 'kindle', 'pass', 'catch', 'board'];

export function AppShell({ syncSlot = null }: { syncSlot?: ReactNode } = {}): ReactNode {
  const route = useRoute();
  const locale = useLocale();

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = `${t(`route.${route}.title`)} · Onibi`;
  }, [route, locale]);

  // A route change swaps the whole screen: move focus to the new heading so keyboard and screen-reader users
  // start at the top of it. Not on first load.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    // A new screen starts at its top, not at the old screen's scroll position.
    window.scrollTo({ top: 0 });
    focusHeading(document.querySelector<HTMLElement>('#main h1'));
  }, [route]);

  return (
    <div className="flex min-h-dvh flex-col">
      <main id="main" className="mx-auto w-full max-w-xl flex-1 px-4 pb-28 pt-6" key={route}>
        <Screen route={route} />
        {syncSlot}
        <footer className="mt-10 flex gap-6 text-sm">
          {(['about', 'settings'] as const).map((r) => (
            <a
              key={r}
              href={hrefFor(r)}
              className="inline-flex min-h-12 min-w-12 items-center justify-center underline underline-offset-4"
              aria-current={route === r ? 'page' : undefined}
            >
              {t(`nav.${r}`)}
            </a>
          ))}
        </footer>
      </main>
      <nav
        aria-label={t('nav.label')}
        className="fixed inset-x-0 bottom-0 border-t border-white/10 bg-night/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
      >
        <ul className="mx-auto flex max-w-xl">
          {NAV.map((r) => (
            <li key={r} className="flex-1">
              <a
                href={hrefFor(r)}
                aria-current={route === r ? 'page' : undefined}
                className={`flex min-h-14 min-w-12 flex-col items-center justify-center gap-0.5 text-xs ${
                  route === r ? 'text-fire underline underline-offset-4' : 'text-bone/70'
                }`}
              >
                <NavIcon route={r} />
                <span>{t(`nav.${r}`)}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
