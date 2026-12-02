// Demo drill data for Two Lanterns: fictional places only, all marked DRILL by the lantern's drill mode.
// The `safe` flame is sealed with a passphrase that is public on purpose, so a judge can look it up on the
// board's Family lookup and reply. Each flame is stored in one language only: the locale current at load time.
import type { Lantern } from '../../app/engine.types';
import { getLocale, type Locale } from '../../i18n';

export const DEMO_PASSPHRASE = 'onibi-demo';

interface Seed {
  kind: string;
  body: Record<Locale, string>;
  name: Record<Locale, string>;
  place: Record<Locale, string>;
  passphrase?: string;
}

export const DEMO_SEEDS: readonly Seed[] = [
  {
    kind: 'notice',
    body: { en: 'Hot meals at 18:00.', ja: '18時から温かい食事があります。' },
    name: { en: 'Drill Staff', ja: '訓練スタッフ' },
    place: { en: 'Tanuki Gym', ja: 'たぬき体育館' },
  },
  {
    kind: 'notice',
    body: { en: 'Drinking water at the north gate.', ja: '北門で飲料水を配っています。' },
    name: { en: 'Drill Staff', ja: '訓練スタッフ' },
    place: { en: 'Hotaru Hall', ja: 'ほたる会館' },
  },
  {
    kind: 'roadclosed',
    body: { en: 'Bridge closed, use the river path.', ja: '橋は通行止めです。川沿いの道を通ってください。' },
    name: { en: 'Drill Ken', ja: '訓練 Ken' },
    place: { en: 'Kitsune Bridge', ja: 'きつね橋' },
  },
  {
    kind: 'need',
    body: { en: 'Need drinking water for 12 people.', ja: '12人分の飲料水が必要です。' },
    name: { en: 'Drill Hanako', ja: '訓練 花子' },
    place: { en: 'Kitsune School', ja: 'きつね小学校' },
  },
  {
    kind: 'safe',
    body: { en: 'We are safe.', ja: '無事です。' },
    name: { en: 'Drill Taro', ja: '訓練 太郎' },
    place: { en: 'Sakura Shelter', ja: 'さくら避難所' },
    passphrase: DEMO_PASSPHRASE,
  },
];

/** Kindles the demo flames on `lantern` with drill mode on, then restores its setting. Returns how many were made. */
export async function loadDemoDrill(lantern: Lantern, locale: Locale = getLocale()): Promise<number> {
  const before = lantern.settings().drill;
  if (!before) await lantern.updateSettings({ drill: true });
  let made = 0;
  try {
    for (const s of DEMO_SEEDS) {
      const r = await lantern.kindle({ kind: s.kind, body: s.body[locale], name: s.name[locale], place: s.place[locale], passphrase: s.passphrase });
      if (r.ok) made++;
    }
  } finally {
    if (!before) await lantern.updateSettings({ drill: false });
  }
  return made;
}
