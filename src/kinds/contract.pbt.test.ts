// P15: every registered kind satisfies the kind contract. Runs over KINDS, so a new kind is covered automatically.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { identityFromSeed } from '../core/identity';
import { createMessage, decodeMessage, encodeMessage } from '../core/message';
import type { SignedFields } from '../core/types';
import { kindLookup } from './lookup';
import { KINDS } from './registry';
import type { KindDefinition } from './contract';

const id = identityFromSeed(new Uint8Array(32).fill(5));
const fields = (k: KindDefinition, over: Partial<SignedFields> = {}): SignedFields => ({
  version: 1, kind: k.id, createdAt: 1000, expiresAt: 1000 + k.maxLifetimeSeconds, drill: false, name: null, place: null,
  publicKey: id.publicKey, tag: null, payload: 'hello', ...over,
});
const make = (k: KindDefinition, over: Partial<SignedFields> = {}) => {
  const f = fields(k, over);
  return createMessage(id, { kind: f.kind, createdAt: f.createdAt, expiresAt: f.expiresAt, drill: f.drill, name: f.name, place: f.place, tag: f.tag, payload: f.payload }, kindLookup);
};

describe.each(KINDS.map((k) => [k.id, k] as const))('kind contract: %s', (_name, k) => {
  it('has a well-formed definition', () => {
    expect(k.id).toMatch(/^[a-z][a-z0-9-]*$/);
    expect(Number.isInteger(k.code) && k.code > 0 && k.code < 256).toBe(true);
    expect(Number.isInteger(k.priority)).toBe(true);
    expect(k.maxLifetimeSeconds).toBeGreaterThan(0);
    expect(k.maxLifetimeSeconds).toBeLessThanOrEqual(2 ** 31);
    expect(typeof k.allowSealed).toBe('boolean');
    for (const loc of ['en', 'ja'] as const) {
      expect(k.strings[loc].label.trim().length).toBeGreaterThan(0);
      expect(k.strings[loc].hint.trim().length).toBeGreaterThan(0);
    }
    expect(k.icon.length).toBeGreaterThan(0);
  });
  it('is reachable by id and by code through the core lookup', () => {
    const info = kindLookup.byId(k.id);
    expect(info?.code).toBe(k.code);
    expect(kindLookup.byCode(k.code)?.id).toBe(k.id);
    expect(info?.priority).toBe(k.priority);
    expect(info?.allowSealed).toBe(k.allowSealed);
    expect(info?.maxLifetimeSeconds).toBe(k.maxLifetimeSeconds);
  });
  it('validate is pure, returns string | null, never throws, and accepts a plain valid message', () => {
    expect(k.validate(fields(k))).toBeNull();
    fc.assert(
      fc.property(fc.string({ maxLength: 300 }), fc.boolean(), (payload, drill) => {
        const f = fields(k, { payload, drill });
        const a = k.validate(f);
        expect(a === null || typeof a === 'string').toBe(true);
        expect(k.validate(f)).toBe(a);
      }),
    );
  });
  it('a valid message of this kind round trips through the codec', () => {
    const m = make(k);
    expect(decodeMessage(encodeMessage(m, kindLookup), kindLookup)).toEqual({ ok: true, message: m });
  });
  it('enforces its maximum lifetime exactly', () => {
    expect(() => make(k, { expiresAt: 1000 + k.maxLifetimeSeconds })).not.toThrow();
    expect(() => make(k, { expiresAt: 1000 + k.maxLifetimeSeconds + 1 })).toThrow();
    expect(() => make(k, { expiresAt: 1000 })).toThrow();
  });
  it('accepts sealed messages only when allowSealed', () => {
    const sealed = { tag: new Uint8Array(16).fill(1), payload: new Uint8Array(64).fill(2) };
    if (k.allowSealed) expect(() => make(k, sealed)).not.toThrow();
    else expect(() => make(k, sealed)).toThrow();
  });
});
