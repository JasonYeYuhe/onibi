import { useState } from 'react';
import { t, setLocale, LOCALES, type Locale } from '../../i18n';
import { useLocale } from '../../app/useLocale';
import { useLantern, useLanternSettings } from '../../app/LanternContext';
import { FRAME_SIZES } from '../../core/framing';
import { Button } from '../Button';
import { Card } from '../Card';
import { Ghost } from '../Ghost';
import { InstallPrompt } from '../InstallPrompt';
import { requestPersistence, type PersistState } from '../persistHint';

export function SettingsScreen() {
  useLocale();
  const lantern = useLantern();
  const settings = useLanternSettings();
  const [persist, setPersist] = useState<PersistState | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [wiped, setWiped] = useState(false);

  const pickLocale = (l: Locale) => {
    setLocale(l);
    void lantern.updateSettings({ locale: l });
  };

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t('route.settings.title')}</h1>
      <Ghost mood="calm" line={t('ghost.settings')} />

      <Card title={t('settings.language')}>
        <fieldset className="flex gap-3">
          <legend className="sr-only">{t('settings.language')}</legend>
          {LOCALES.map((l) => (
            <label
              key={l}
              lang={l}
              className={`flex min-h-12 min-w-12 cursor-pointer items-center gap-3 rounded-xl border px-4 font-semibold ${
                settings.locale === l ? 'border-2 border-bone bg-white/10' : 'border-bone/40'
              }`}
            >
              <input
                type="radio"
                name="locale"
                className="size-5 accent-fire"
                checked={settings.locale === l}
                onChange={() => pickLocale(l)}
              />
              {t(`settings.language.${l}`)}
            </label>
          ))}
        </fieldset>
      </Card>

      <Card title={t('settings.drill.title')}>
        <label className="flex min-h-12 items-center gap-3">
          <input
            type="checkbox"
            className="h-6 w-6"
            checked={settings.drill}
            onChange={(e) => void lantern.updateSettings({ drill: e.target.checked })}
          />
          <span className="font-semibold">
            {t('settings.drill.toggle')}: {settings.drill ? t('settings.on') : t('settings.off')}
          </span>
        </label>
        <p className="mt-2 text-sm text-bone/80">{t('settings.drill.explain')}</p>
      </Card>

      <Card title={t('settings.fps.title')}>
        <label className="flex flex-col gap-2">
          <span className="font-mono">{t('settings.fps.value', { n: settings.fps })}</span>
          <input
            type="range"
            min={2}
            max={8}
            step={1}
            value={settings.fps}
            onChange={(e) => void lantern.updateSettings({ fps: Number(e.target.value) })}
            className="h-12 w-full"
          />
        </label>
        <p className="mt-2 text-sm text-bone/80">{t('settings.fps.explain')}</p>
      </Card>

      <Card title={t('settings.frame.title')}>
        <fieldset className="flex flex-col gap-3">
          <legend className="sr-only">{t('settings.frame.title')}</legend>
          {FRAME_SIZES.map((n) => (
            <label
              key={n}
              className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border p-3 ${
                settings.frameBytes === n ? 'border-2 border-bone bg-white/10' : 'border-bone/40'
              }`}
            >
              <input
                type="radio"
                name="frameBytes"
                className="mt-1 size-5 accent-fire"
                checked={settings.frameBytes === n}
                onChange={() => void lantern.updateSettings({ frameBytes: n })}
              />
              <span>
                <span className="block font-semibold">{t(`settings.frame.${n}`)}</span>
                <span className="block text-sm text-bone/80">{t(`settings.frame.${n}.explain`)}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <p className="mt-2 text-sm text-bone/80">{t('settings.frame.explain')}</p>
      </Card>

      <Card title={t('settings.identity.title')}>
        <p className="font-mono text-lg">{lantern.identity.address}</p>
        <p className="mt-2 text-sm text-bone/80">{t('settings.identity.explain')}</p>
      </Card>

      <Card title={t('settings.install.title')}>
        <p className="mb-3">{t('settings.install.hint')}</p>
        <div className="mb-4">
          <InstallPrompt />
        </div>
        <Button variant="quiet" onClick={() => void requestPersistence().then(setPersist)}>
          {t('settings.persist.button')}
        </Button>
        {persist && (
          <p role="status" className="mt-2 text-sm">
            {t(`settings.persist.${persist}`)}
          </p>
        )}
      </Card>

      <Card title={t('settings.wipe.title')}>
        <p className="mb-3">{t('settings.wipe.explain')}</p>
        {!confirming ? (
          <Button variant="quiet" onClick={() => setConfirming(true)}>
            {t('settings.wipe.start')}
          </Button>
        ) : (
          <div role="alertdialog" aria-label={t('settings.wipe.title')} className="flex flex-col gap-3">
            <p className="font-semibold">{t('settings.wipe.confirm')}</p>
            <Button variant="quiet" autoFocus onClick={() => setConfirming(false)}>
              {t('settings.wipe.cancel')}
            </Button>
            <Button
              onClick={async () => {
                await lantern.wipe();
                setConfirming(false);
                setWiped(true);
              }}
            >
              {t('settings.wipe.yes')}
            </Button>
          </div>
        )}
        {wiped && (
          <p role="status" className="mt-2 text-sm">
            {t('settings.wipe.done')}
          </p>
        )}
      </Card>
    </div>
  );
}
