// Demo drill data for Two Lanterns: fictional places only, all marked DRILL by the lantern's drill mode.
// The `safe` flame is sealed with a passphrase that is public on purpose, so a judge can look it up on the
// board's Family lookup and reply.
import type { Lantern } from '../../app/engine.types';

export const DEMO_PASSPHRASE = 'onibi-demo';

interface Seed {
  kind: string;
  body: string;
  name: string;
  place: string;
  passphrase?: string;
}

export const DEMO_SEEDS: readonly Seed[] = [
  { kind: 'notice', body: 'Hot meals at 18:00. / 18時から温かい食事。', name: 'Drill Staff', place: 'Tanuki Gym' },
  { kind: 'notice', body: 'Drinking water at the north gate. / 北門で飲料水を配布。', name: 'Drill Staff', place: 'Hotaru Hall' },
  { kind: 'roadclosed', body: 'Bridge closed, use the river path. / 橋は通行止め。川沿いの道へ。', name: 'Drill Ken', place: 'Kitsune Bridge' },
  { kind: 'need', body: 'Need drinking water for 12 people. / 飲料水が12人分必要です。', name: 'Drill Hanako', place: 'Kitsune School' },
  { kind: 'safe', body: 'We are safe. / 無事です。', name: 'Drill Taro', place: 'Sakura Shelter', passphrase: DEMO_PASSPHRASE },
];

/** Kindles the demo flames on `lantern` with drill mode on, then restores its setting. Returns how many were made. */
export async function loadDemoDrill(lantern: Lantern): Promise<number> {
  const before = lantern.settings().drill;
  if (!before) await lantern.updateSettings({ drill: true });
  let made = 0;
  try {
    for (const s of DEMO_SEEDS) if ((await lantern.kindle(s)).ok) made++;
  } finally {
    if (!before) await lantern.updateSettings({ drill: false });
  }
  return made;
}
