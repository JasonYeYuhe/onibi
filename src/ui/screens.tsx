import { t } from '../i18n';
import { useLocale } from '../app/useLocale';
import { hrefFor, type Route } from '../app/router';
import { Card } from './Card';
import { TwoLanternsSection } from './lanterns/TwoLanterns';
import { LoopFlow } from './lanterns/LoopFlow';
import { AboutScreen } from './screens/AboutScreen';
import { KindleScreen } from './screens/KindleScreen';
import { LanternScreen } from './screens/LanternScreen';
import { PassScreen } from './screens/PassScreen';
import { CatchScreen } from './screens/CatchScreen';
import { BoardScreen } from './screens/BoardScreen';
import { SettingsScreen } from './screens/SettingsScreen';

/** The demo and its first action come first; the story and the reasons follow below it. */
function Landing() {
  return (
    <div className="flex flex-col gap-5">
      {/* Breaks out of the shared max-w-xl column so the phones (and, on a laptop, the board) sit side by side. */}
      <div className="relative left-1/2 flex w-[min(76rem,calc(100vw-1.5rem))] -translate-x-1/2 flex-col gap-4">
        <header className="flex flex-col">
          <h1 className="text-2xl font-semibold">{t('route.landing.title')}</h1>
          <p className="text-base text-bone/90">{t('app.tagline')}</p>
          {/* What it is and who it is for, in one plain sentence, before the demo. */}
          <p className="mt-1 max-w-3xl text-sm text-bone/85 sm:text-base">{t('landing.lead')}</p>
        </header>
        <div id="two-lanterns" data-testid="two-lanterns">
          <TwoLanternsSection />
        </div>
      </div>
      <div className="mt-6 flex flex-col gap-6">
        <p>{t('landing.pitch')}</p>
        <p>{t('landing.pitch.offline')}</p>
        <LoopFlow />
        <Card title={t('landing.why.title')}>
          <p>{t('landing.why.body')}</p>
          <p className="mt-2 text-sm text-bone/70">{t('landing.why.source')}</p>
        </Card>
        <a href={hrefFor('about')} className="inline-flex min-h-12 items-center underline underline-offset-4">
          {t('landing.about')}
        </a>
      </div>
    </div>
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
  return <AboutScreen />;
}
