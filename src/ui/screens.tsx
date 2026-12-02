import { t, setLocale, LOCALES, type Locale } from '../i18n';
import { useLocale } from '../app/useLocale';
import { hrefFor, type Route } from '../app/router';
import { Button, ButtonLink } from './Button';
import { Card } from './Card';
import { Flame } from './Flame';
import { Ghost, type GhostMood } from './Ghost';

const MOOD: Record<Route, GhostMood> = {
  landing: 'happy',
  lantern: 'calm',
  kindle: 'calm',
  pass: 'calm',
  catch: 'calm',
  board: 'calm',
  about: 'happy',
  settings: 'calm',
};

function Page({ route, children }: { route: Route; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t(`route.${route}.title`)}</h1>
      <Ghost mood={MOOD[route]} line={t(`ghost.${route}`)} />
      {children}
    </div>
  );
}

function Placeholder({ route }: { route: Route }) {
  return (
    <Page route={route}>
      <Card>
        <div className="flex items-center gap-4">
          <Flame progress={0.5} size={56} decorative />
          <p>{t('placeholder.soon')}</p>
        </div>
      </Card>
    </Page>
  );
}

function Landing() {
  return (
    <Page route="landing">
      <p className="text-lg">{t('app.tagline')}</p>
      <p>{t('landing.pitch')}</p>
      <p>{t('landing.pitch.offline')}</p>
      <Card title={t('landing.try.title')}>
        <ol className="mb-4 list-decimal space-y-1 pl-6">
          <li>{t('landing.try.step1')}</li>
          <li>{t('landing.try.step2')}</li>
          <li>{t('landing.try.step3')}</li>
        </ol>
        <ButtonLink href={hrefFor('kindle')}>{t('landing.try.start')}</ButtonLink>
      </Card>
      {/* Two Lanterns mounts here (PWA task 9). */}
      <section id="two-lanterns" aria-label={t('landing.two.title')} data-testid="two-lanterns" />
    </Page>
  );
}

function Settings() {
  const locale = useLocale();
  return (
    <Page route="settings">
      <Card title={t('settings.language')}>
        <div className="flex gap-3" role="group" aria-label={t('settings.language')}>
          {LOCALES.map((l: Locale) => (
            <Button
              key={l}
              variant={l === locale ? 'primary' : 'quiet'}
              aria-pressed={l === locale}
              onClick={() => setLocale(l)}
            >
              {t(`settings.language.${l}`)}
            </Button>
          ))}
        </div>
      </Card>
    </Page>
  );
}

export function Screen({ route }: { route: Route }) {
  useLocale();
  if (route === 'landing') return <Landing />;
  if (route === 'settings') return <Settings />;
  return <Placeholder route={route} />;
}
