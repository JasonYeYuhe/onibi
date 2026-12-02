import { t } from '../../i18n';
import { Card } from '../Card';
import { Ghost } from '../Ghost';

const REPO = 'https://github.com/JasonYeYuhe/onibi';
const STEPS = [1, 2, 3, 4, 5, 6] as const;
const ROWS = [1, 2, 3, 4, 5, 6] as const;
const LIMITS = [1, 2, 3, 4, 5] as const;

export function AboutScreen() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t('route.about.title')}</h1>
      <Ghost mood="happy" line={t('ghost.about')} />
      <p className="text-lg">{t('app.tagline')}</p>

      <Card title={t('about.steps.title')}>
        <ol className="list-decimal space-y-2 pl-6">
          {STEPS.map((n) => (
            <li key={n}>{t(`about.step${n}`)}</li>
          ))}
        </ol>
      </Card>

      <Card title={t('about.history.title')}>
        <p className="mb-3">{t('about.history.intro')}</p>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr>
                <th scope="col" className="border-b border-white/20 p-2 font-mono">{t('about.history.colOld')}</th>
                <th scope="col" className="border-b border-white/20 p-2 font-mono text-fire">{t('about.history.colNew')}</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((n) => (
                <tr key={n}>
                  <td className="border-b border-white/10 p-2 align-top">{t(`about.history.r${n}.old`)}</td>
                  <td className="border-b border-white/10 p-2 align-top">{t(`about.history.r${n}.new`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title={t('about.limits.title')}>
        <ul className="list-disc space-y-2 pl-6">
          {LIMITS.map((n) => (
            <li key={n}>{t(`about.limits.l${n}`)}</li>
          ))}
        </ul>
      </Card>

      <Card title={t('about.privacy.title')}>
        <p>{t('about.privacy.body')}</p>
      </Card>

      <Card title={t('about.source.title')}>
        <p className="mb-2">{t('about.source.body')}</p>
        <ul className="flex flex-wrap gap-x-6">
          <li>
            <a className="inline-flex min-h-12 items-center underline underline-offset-4" href={REPO} rel="noopener noreferrer">
              {t('about.source.repo')}
            </a>
          </li>
          <li>
            <a className="inline-flex min-h-12 items-center underline underline-offset-4" href={`${REPO}/blob/main/LICENSE`} rel="noopener noreferrer">
              {t('about.source.licence')}
            </a>
          </li>
        </ul>
      </Card>
    </div>
  );
}
