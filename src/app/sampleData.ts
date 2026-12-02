// "Load drill data": five clearly fictional DRILL messages, so a community can practise without real names.
import type { Lantern } from './engine.types';

const SAMPLES: { kind: string; body: string; name: string; place: string }[] = [
  { kind: 'safe', body: 'We are safe. / 無事です。', name: 'Drill Taro', place: 'Hotaru Hall' },
  { kind: 'need', body: 'Need drinking water for 12 people. / 飲料水が12人分必要です。', name: 'Drill Hanako', place: 'Kitsune School' },
  { kind: 'notice', body: 'Hot meals at 18:00. / 18時から温かい食事。', name: 'Drill Staff', place: 'Tanuki Gym' },
  { kind: 'safe', body: 'All four of us are fine. / 家族4人とも元気です。', name: 'Drill Ken', place: 'Sakura Shelter' },
  { kind: 'need', body: 'Insulin needed, please. / インスリンが必要です。', name: 'Drill Mika', place: 'Momiji Centre' },
];

/** Creates the samples with drill mode switched on, then restores the previous setting. Returns how many were made. */
export async function loadDrillData(lantern: Lantern): Promise<number> {
  const before = lantern.settings().drill;
  if (!before) await lantern.updateSettings({ drill: true });
  let made = 0;
  try {
    for (const s of SAMPLES) if ((await lantern.kindle(s)).ok) made++;
  } finally {
    if (!before) await lantern.updateSettings({ drill: false });
  }
  return made;
}
