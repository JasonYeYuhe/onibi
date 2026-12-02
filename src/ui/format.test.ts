import { describe, expect, it } from 'vitest';
import { byteCount, charCount, counterLevel, expiryPhrase, hopsPhrase, relativeAge } from './format';

describe('format', () => {
  it('counts Japanese in bytes and emoji as one character', () => {
    expect(byteCount('あい')).toBe(6);
    expect(charCount('あい')).toBe(2);
    expect(charCount('🔥')).toBe(1);
    expect(byteCount('🔥')).toBe(4);
  });

  it('phrases age', () => {
    expect(relativeAge(100, 110)).toEqual({ key: 'lantern.age.now', n: 0 });
    expect(relativeAge(0, 180)).toEqual({ key: 'lantern.age.min', n: 3 });
    expect(relativeAge(0, 7200)).toEqual({ key: 'lantern.age.hour', n: 2 });
    expect(relativeAge(0, 86400 * 3)).toEqual({ key: 'lantern.age.day', n: 3 });
    expect(relativeAge(500, 100).key).toBe('lantern.age.now');
  });

  it('phrases expiry', () => {
    expect(expiryPhrase(100, 100).key).toBe('lantern.expiry.gone');
    expect(expiryPhrase(100 + 5 * 3600, 100)).toEqual({ key: 'lantern.expiry.hour', n: 5 });
  });

  it('phrases hops', () => {
    expect(hopsPhrase(1).key).toBe('lantern.hops.one');
    expect(hopsPhrase(0).key).toBe('lantern.hops.other');
    expect(hopsPhrase(2).n).toBe(2);
  });

  it('levels counters', () => {
    expect(counterLevel(10, 100)).toBe('ok');
    expect(counterLevel(90, 100)).toBe('warn');
    expect(counterLevel(100, 100)).toBe('warn');
    expect(counterLevel(101, 100)).toBe('over');
  });
});
