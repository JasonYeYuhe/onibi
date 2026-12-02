import { t } from '../i18n';
import { useLocale } from '../app/useLocale';
import { hrefFor, type Route } from '../app/router';
import { Button } from './Button';
import { Card } from './Card';
import { Flame } from './Flame';
import { Ghost, type GhostMood } from './Ghost';
import { TwoLanternsSection } from './lanterns/TwoLanterns';
import { LoopFlow } from './lanterns/LoopFlow';
import { AboutScreen } from './screens/AboutScreen';
import { KindleScreen } from './screens/KindleScreen';
import { LanternScreen } from './screens/LanternScreen';
import { PassScreen } from './screens/PassScreen';
import { CatchScreen } from './screens/CatchScreen';
import { BoardScreen } from './screens/BoardScreen';
import { SettingsScreen } from './screens/SettingsScreen';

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

function scrollToLanterns() {
  const el = document.getElementById('two-lanterns');
  if (!el) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
}

function Landing() {
  return (
    <Page route="landing">
      <p className="text-lg">{t('app.tagline')}</p>
      <p>{t('landing.pitch')}</p>
      <p>{t('landing.pitch.offline')}</p>
      <LoopFlow />
      <Card title={t('landing.why.title')}>
        <p>{t('landing.why.body')}</p>
        <p className="mt-2 text-sm text-bone/70">{t('landing.why.source')}</p>
      </Card>
      <Card title={t('landing.try.title')}>
        <ol className="mb-4 list-decimal space-y-1 pl-6">
          <li>{t('landing.try.step1')}</li>
          <li>{t('landing.try.step2')}</li>
          <li>{t('landing.try.step3')}</li>
        </ol>
        <Button onClick={scrollToLanterns}>{t('landing.try.start')}</Button>
      </Card>
      <section id="two-lanterns" aria-label={t('landing.two.title')} data-testid="two-lanterns" className="scroll-mt-4">
        <TwoLanternsSection />
      </section>
      <a href={hrefFor('about')} className="inline-flex min-h-12 items-center underline underline-offset-4">
        {t('landing.about')}
      </a>
    </Page>
  );
}

export function Screen({ route }: { route: Route }) {
  useLocale();
  if (route === 'landing') return <Landing />;
  if (route === 'kindle') return <KindleScreen />;
  if (route === 'lantern') return <LanternScreen />;
  if (route === 'pass') return <PassScreen />;
  if (route === 'catch') return <CatchScreen />;
  if (route === 'board') return <BoardScreen />;
  if (route === 'settings') return <SettingsScreen />;
  if (route === 'about') return <AboutScreen />;
  return <Placeholder route={route} />;
}
