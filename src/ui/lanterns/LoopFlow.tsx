import { t } from '../../i18n';

const STEPS = [
  { id: 'kindle', path: 'M12 3c1 4 5 5 5 10a5 5 0 01-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z' },
  { id: 'pass', path: 'M4 12h14M13 6l6 6-6 6' },
  { id: 'carry', path: 'M9 3h6M8 5h8l2 4v6l-2 4H8l-2-4V9zM9 21h6' },
  { id: 'deliver', path: 'M4 5h16v11H9l-5 4z' },
] as const;

/** Kindle, Pass, Carry, Deliver: the whole idea in four icons with words. Wraps on narrow screens. */
export function LoopFlow() {
  return (
    <section aria-labelledby="loop-h">
      <h2 id="loop-h" className="mb-3 text-lg font-semibold">
        {t('landing.loop.title')}
      </h2>
      <ol className="flex flex-wrap gap-3">
        {STEPS.map((s, i) => (
          <li
            key={s.id}
            className="flex min-w-36 flex-1 basis-36 items-start gap-3 rounded-2xl border border-white/10 bg-white/5 p-3"
          >
            <svg
              width="32"
              height="32"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="mt-0.5 shrink-0 text-fire"
              aria-hidden="true"
            >
              <path d={s.path} />
            </svg>
            <div>
              <p className="font-semibold">
                <span className="font-mono text-bone/70">{i + 1}. </span>
                {t(`landing.loop.${s.id}`)}
              </p>
              <p className="text-sm text-bone/80">{t(`landing.loop.${s.id}.desc`)}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
