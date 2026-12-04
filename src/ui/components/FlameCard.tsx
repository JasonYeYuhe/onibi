import { useId, useState, type FormEvent } from 'react';
import { t, getLocale } from '../../i18n';
import { useLocale } from '../../app/useLocale';
import { useLantern } from '../../app/LanternContext';
import type { LanternItem } from '../../app/engine.types';
import { kindById } from '../../kinds/registry';
import { Button } from '../Button';
import { expiryPhrase, hopsPhrase, relativeAge } from '../format';

export function KindIcon({ path, className = 'h-6 w-6' }: { path: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor">
      <path d={path} />
    </svg>
  );
}

function phrase(p: { key: string; n: number }): string {
  return t(p.key, { n: p.n });
}

/** Passphrase form for a sealed flame. Calls `onOpened` with the plaintext (and the passphrase, for cards with the same tag). */
export function SealedUnlock({ id, onOpened }: { id: string; onOpened: (text: string, passphrase: string) => void }) {
  const lantern = useLantern();
  const inputId = useId();
  const [pass, setPass] = useState('');
  const [wrong, setWrong] = useState(false);
  const [busy, setBusy] = useState(false);

  const unlock = async (e: FormEvent) => {
    e.preventDefault();
    if (!pass) return;
    setBusy(true);
    setWrong(false);
    try {
      const text = await lantern.openSealed(id, pass);
      if (text === null) setWrong(true);
      else onOpened(text, pass);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={unlock} className="flex flex-col gap-2">
      <label className="text-sm text-bone/80" htmlFor={inputId}>
        {t('lantern.unlock.label')}
      </label>
      <input
        id={inputId}
        type="password"
        autoComplete="off"
        value={pass}
        onChange={(e) => setPass(e.target.value)}
        className="min-h-12 rounded-xl border border-bone/40 bg-night px-3 text-base"
      />
      <Button type="submit" variant="quiet" disabled={busy || !pass}>
        {t('lantern.unlock.button')}
      </Button>
      {wrong && (
        <p role="alert" className="text-sm">
          {t('lantern.unlock.wrong')}
        </p>
      )}
    </form>
  );
}

export function FlameCard({
  item,
  now,
  forFamily = false,
  openedText,
  onOpened,
}: {
  item: LanternItem;
  now: number;
  /** Sealed with the same family tag as a sealed flame written here. */
  forFamily?: boolean;
  /** Plaintext opened elsewhere on the screen with the same passphrase. Kept in memory only. */
  openedText?: string;
  onOpened?: (text: string, passphrase: string) => void;
}) {
  useLocale();
  const kind = kindById(item.kind);
  const loc = getLocale();
  const label = kind ? kind.strings[loc].label : item.kind;
  const urgent = item.kind === 'need';
  const [opened, setOpened] = useState<string | null>(null);
  const text = item.sealed ? (opened ?? openedText ?? null) : item.text;

  return (
    <article
      className={`rounded-2xl border bg-white/5 p-4 ${urgent ? 'border-ember/70' : 'border-white/10'}`}
      aria-label={label}
    >
      <header className="mb-2 flex flex-wrap items-center gap-2">
        {kind && <KindIcon path={kind.icon} className={`h-6 w-6 ${urgent ? 'text-ember' : 'text-fire'}`} />}
        <h3 className="text-base font-semibold">{label}</h3>
        {item.drill && (
          <span className="rounded border border-bone/60 px-2 py-0.5 font-mono text-xs">{t('lantern.drill.badge')}</span>
        )}
        {item.mine && <span className="rounded border border-bone/40 px-2 py-0.5 text-xs">{t('lantern.mine')}</span>}
        {forFamily && (
          <span className="rounded border border-fire/70 px-2 py-0.5 text-xs font-semibold">{t('lantern.forFamily')}</span>
        )}
      </header>

      {text !== null ? (
        <p className="whitespace-pre-wrap break-words text-lg">{text}</p>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="font-semibold">{t('lantern.sealed')}</p>
          <SealedUnlock
            id={item.id}
            onOpened={(plain, pass) => {
              setOpened(plain);
              onOpened?.(plain, pass);
            }}
          />
        </div>
      )}

      {(item.name || item.place) && (
        <p className="mt-2 text-sm text-bone/80">
          {item.name && <bdi>{item.name}</bdi>}
          {item.name && item.place && ' · '}
          {item.place && <bdi>{item.place}</bdi>}
        </p>
      )}

      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-sm text-bone/80">
        <dt className="sr-only">{t('lantern.field.age')}</dt>
        <dd>{phrase(relativeAge(item.createdAt, now))}</dd>
        <dt className="sr-only">{t('lantern.field.hops')}</dt>
        <dd>{phrase(hopsPhrase(item.hops))}</dd>
        <dt className="sr-only">{t('lantern.field.expiry')}</dt>
        <dd>{phrase(expiryPhrase(item.expiresAt, now))}</dd>
        <dt className="sr-only">{t('lantern.field.signature')}</dt>
        <dd><span aria-hidden="true">{item.signatureValid ? '✓ ' : '✗ '}</span>
          {item.signatureValid ? t('lantern.sig.valid') : t('lantern.sig.invalid')}</dd>
        <dt className="sr-only">{t('lantern.field.status')}</dt>
        <dd className="col-span-2 font-semibold">
          <span aria-hidden="true">{item.delivered ? '⇧ ' : '☰ '}</span>
          {item.delivered ? t('lantern.delivered') : t('lantern.carried')}
        </dd>
      </dl>
    </article>
  );
}
