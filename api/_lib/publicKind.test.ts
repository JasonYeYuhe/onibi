import { describe, expect, it } from 'vitest';
import { KINDS } from '../../src/kinds/registry';
import { isPublicKind } from './store';

describe('public kinds follow the kind contract, not a hand-kept list', () => {
  it('a kind is public exactly when it cannot be sealed', () => {
    for (const k of KINDS) expect(isPublicKind(k.id)).toBe(!k.allowSealed);
  });
  it('a kind added through the kit (roadclosed) is public with no gateway change', () => {
    expect(isPublicKind('roadclosed')).toBe(true);
    expect(isPublicKind('notice')).toBe(true);
    expect(isPublicKind('safe')).toBe(false);
    expect(isPublicKind('reply')).toBe(false);
    expect(isPublicKind('no-such-kind')).toBe(false);
  });
});
