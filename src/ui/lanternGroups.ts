import type { LanternItem } from '../app/engine.types';

/**
 * Family tags of sealed flames written on this phone. A sealed flame with one of these tags was sealed with this
 * family's passphrase (usually a reply from the board), so it belongs to this phone's family. Decided from the tag
 * alone: no passphrase is needed or kept. Outside check, 5 December 2026: the reply hid among 25 sealed cards.
 */
export function ownFamilyTags(items: readonly LanternItem[]): Set<string> {
  return new Set(items.filter((i) => i.mine && i.familyTag !== null).map((i) => i.familyTag as string));
}

/** Sealed, not written here, and its tag matches a sealed flame written here. */
export function isForMyFamily(item: LanternItem, tags: ReadonlySet<string>): boolean {
  return item.sealed && !item.mine && item.familyTag !== null && tags.has(item.familyTag);
}

/**
 * Split one section of the Lantern list. `shown` keeps the given order (newest first) and holds flames written here,
 * public flames and sealed flames for this family. `others` holds only sealed flames for other families.
 */
export function splitLantern(
  items: readonly LanternItem[],
  tags: ReadonlySet<string>,
): { shown: LanternItem[]; others: LanternItem[] } {
  const shown: LanternItem[] = [];
  const others: LanternItem[] = [];
  for (const i of items) (i.sealed && !i.mine && !isForMyFamily(i, tags) ? others : shown).push(i);
  return { shown, others };
}

/** Catch success list: rows for this family first, otherwise in the order received. */
export function familyFirst(items: readonly LanternItem[], tags: ReadonlySet<string>): LanternItem[] {
  return [...items.filter((i) => isForMyFamily(i, tags)), ...items.filter((i) => !isForMyFamily(i, tags))];
}
