// "Load drill data": five clearly fictional DRILL messages, so a community can practise without real names.
// Each message is stored in one language only: the locale current when the data is loaded.
import type { Lantern } from './engine.types';
import { getLocale, type Locale } from '../i18n';

type L = Record<Locale, string>;
const SAMPLES: { kind: string; body: L; name: L; place: L }[] = [
  { kind: 'safe', body: { en: 'We are safe.', ja: '無事です。' }, name: { en: 'Drill Taro', ja: '訓練 太郎' }, place: { en: 'Hotaru Hall', ja: 'ほたる会館' } },
  { kind: 'need', body: { en: 'Need drinking water for 12 people.', ja: '12人分の飲料水が必要です。' }, name: { en: 'Drill Hanako', ja: '訓練 花子' }, place: { en: 'Kitsune School', ja: 'きつね小学校' } },
  { kind: 'notice', body: { en: 'Hot meals at 18:00.', ja: '18時から温かい食事があります。' }, name: { en: 'Drill Staff', ja: '訓練スタッフ' }, place: { en: 'Tanuki Gym', ja: 'たぬき体育館' } },
  { kind: 'safe', body: { en: 'All four of us are fine.', ja: '家族4人とも元気です。' }, name: { en: 'Drill Ken', ja: '訓練 Ken' }, place: { en: 'Sakura Shelter', ja: 'さくら避難所' } },
  { kind: 'need', body: { en: 'Insulin needed, please.', ja: 'インスリンが必要です。' }, name: { en: 'Drill Mika', ja: '訓練 Mika' }, place: { en: 'Momiji Centre', ja: 'もみじセンター' } },
];

/** Creates the samples with drill mode switched on, then restores the previous setting. Returns how many were made. */
export async function loadDrillData(lantern: Lantern, locale: Locale = getLocale()): Promise<number> {
  const before = lantern.settings().drill;
  if (!before) await lantern.updateSettings({ drill: true });
  let made = 0;
  try {
    for (const s of SAMPLES) {
      if ((await lantern.kindle({ kind: s.kind, body: s.body[locale], name: s.name[locale], place: s.place[locale] })).ok) made++;
    }
  } finally {
    if (!before) await lantern.updateSettings({ drill: false });
  }
  return made;
}
