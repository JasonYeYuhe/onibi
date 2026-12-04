import { describe, expect, it } from 'vitest';
import type { LanternItem } from '../app/engine.types';
import { familyFirst, ownFamilyTags, splitLantern } from './lanternGroups';

const item = (id: string, over: Partial<LanternItem>): LanternItem => ({
  id, kind: 'safe', text: null, sealed: true, familyTag: null, drill: false, name: null, place: null,
  createdAt: 1000, expiresAt: 9000, hops: 1, receivedAt: 1000, signatureValid: true, mine: false, delivered: false,
  ...over,
});

describe('Lantern grouping: the reply to your own sealed message', () => {
  // Outside check, 5 December 2026 02:08 JST: own sealed flame, 25 sealed flames for other families, one reply.
  const own = item('own', { mine: true, familyTag: 'aa', receivedAt: 100 });
  const others = Array.from({ length: 25 }, (_, n) => item(`o${n}`, { familyTag: `b${n}`, receivedAt: 200 + n }));
  const reply = item('reply', { kind: 'reply', familyTag: 'aa', receivedAt: 150 });
  const all = [...others].reverse().concat(reply, own); // newest first, as the screen sorts

  it('shows the reply outside the fold and the fold counts 25', () => {
    const { shown, others: folded } = splitLantern(all, ownFamilyTags(all));
    expect(shown.map((i) => i.id)).toEqual(['reply', 'own']);
    expect(folded).toHaveLength(25);
    expect(folded.some((i) => i.id === 'reply')).toBe(false);
  });

  it('without a sealed flame written here, every carried sealed flame folds', () => {
    const rest = all.filter((i) => i.id !== 'own');
    const { shown, others: folded } = splitLantern(rest, ownFamilyTags(rest));
    expect(shown).toHaveLength(0);
    expect(folded).toHaveLength(26);
  });

  it('public flames are never folded and never counted as family', () => {
    const pub = item('pub', { sealed: false, text: 'hi' });
    const { shown } = splitLantern([pub], ownFamilyTags(all));
    expect(shown.map((i) => i.id)).toEqual(['pub']);
  });

  it('Catch lists rows for this family first', () => {
    const caught = [...others.slice(0, 3), reply];
    expect(familyFirst(caught, ownFamilyTags(all))[0]?.id).toBe('reply');
  });
});
