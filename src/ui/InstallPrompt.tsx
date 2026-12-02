import { promptInstall, useInstallMode } from '../app/install';
import { t } from '../i18n';
import { useLocale } from '../app/useLocale';
import { Button } from './Button';

/** The button (Chromium/Android) or the manual steps (iOS Safari), plus one sentence on why it matters. */
export function InstallPrompt({ onDone, onDismiss }: { onDone?: () => void; onDismiss?: () => void }) {
  useLocale();
  const mode = useInstallMode();
  if (mode === 'none') return null;
  return (
    <div className="flex flex-col items-start gap-3">
      <p>{t('install.why')}</p>
      {mode === 'prompt' ? (
        <Button
          onClick={() => {
            void promptInstall().then(onDone);
          }}
        >
          {t('install.button')}
        </Button>
      ) : (
        <p className="font-semibold">{t('install.ios')}</p>
      )}
      {onDismiss && (
        <Button variant="quiet" onClick={onDismiss}>
          {t('install.dismiss')}
        </Button>
      )}
    </div>
  );
}
