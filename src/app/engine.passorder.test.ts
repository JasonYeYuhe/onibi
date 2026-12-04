// What is not on the board yet goes first in Pass and in the upload. Found by an outside check on the live site
// (5 December 2026): 25 sealed replies pulled from the board (priority 60) filled the Pass budget, and a `safe`
// (priority 50) written a moment later was not in the bundle.
import { describe, expect, it } from 'vitest';
import { base45Decode } from '../core/bytes';
import { createMessage, decodeBundle, encodeMessage, identityFromSeed, LIMITS, seal } from '../core';
import { deriveFamilyKeysForTest } from '../core/seal';
import { FRAME_PAYLOAD_MAX, parseFrame } from '../core/framing';
import { kindLookup } from '../kinds/lookup';
import { memoryPersistence } from '../storage/memory';
import { createLantern, PASS_BUDGET, type LanternEngine } from './engine';
import type { CatchEvent, LanternSettings } from './engine.types';
import { fakeEnv } from './engine.testkit';

type Env = ReturnType<typeof fakeEnv>;

/** `n` sealed replies from strangers, one second apart, oldest first, as the board would return them. */
async function boardReplies(env: Env, n: number, bodyChars = 60): Promise<{ wire: Uint8Array[]; ids: string[] }> {
  const keys = await deriveFamilyKeysForTest('someone else', 1);
  const wire: Uint8Array[] = [];
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    const stranger = identityFromSeed(Uint8Array.from({ length: 32 }, (_, j) => (i * 7 + j + 1) & 0xff));
    const createdAt = env.now() - 3600 + i;
    const payload = await seal(keys, Uint8Array.from({ length: 12 }, (_, j) => (i + j) & 0xff), `${i} `.padEnd(bodyChars, 'x'));
    const m = createMessage(
      stranger,
      { kind: 'reply', createdAt, expiresAt: createdAt + 86400, drill: false, name: null, place: null, tag: keys.tag, payload },
      kindLookup,
    );
    wire.push(encodeMessage(m, kindLookup));
    ids.push(m.id);
  }
  return { wire, ids };
}

const make = async (seed: number, settings: Partial<LanternSettings> = {}) => {
  const env = fakeEnv(seed);
  return { env, l: await createLantern(env, memoryPersistence(), settings) };
};

/** The ids inside a Pass, read back from its frames, not from the plan's own list. */
function idsInFrames(frames: string[]): string[] {
  const parts = frames.map((f) => {
    const d = base45Decode(f);
    if (!d.ok) throw new Error('frame');
    const p = parseFrame(d.bytes);
    if (!p.ok) throw new Error('frame');
    return p.frame;
  });
  parts.sort((a, b) => a.index - b.index);
  const bytes = new Uint8Array(parts.reduce((n, p) => n + p.payload.length, 0));
  let o = 0;
  for (const p of parts) {
    bytes.set(p.payload, o);
    o += p.payload.length;
  }
  const r = decodeBundle(bytes, kindLookup);
  if (!r.ok) throw new Error('bundle');
  return r.bundle.entries.map((e) => e.message.id);
}

function pass(a: LanternEngine, b: LanternEngine): CatchEvent {
  const c = b.startCatch();
  let last: CatchEvent = { status: 'ignored', reason: 'bad-frame' };
  for (const f of a.preparePass().frames) last = c.accept(f);
  return last;
}

describe('Pass puts what is not on the board first', () => {
  it('a kindled safe is in the Pass after 40 pulled sealed replies', async () => {
    const { env, l } = await make(1);
    const { wire } = await boardReplies(env, 40);
    expect(await l.ingestPulled(wire, 'c1')).toBe(40);
    const r = await l.kindle({ kind: 'safe', body: 'I am safe' });
    if (!r.ok) throw new Error('kindle');
    const plan = l.preparePass();
    expect(plan.messageIds).toContain(r.message.id);
    expect(plan.messageIds[0]).toBe(r.message.id);
    expect(idsInFrames(plan.frames)).toContain(r.message.id);
  });

  it('a safe caught from another phone is in the Pass after 40 pulled sealed replies', async () => {
    const writer = await make(2);
    const carrier = await make(3);
    const { wire } = await boardReplies(carrier.env, 40);
    await carrier.l.ingestPulled(wire, 'c1');
    const r = await writer.l.kindle({ kind: 'safe', body: 'We are at the school' });
    if (!r.ok) throw new Error('kindle');
    expect(pass(writer.l, carrier.l).status).toBe('complete');
    const plan = carrier.l.preparePass();
    expect(plan.messageIds[0]).toBe(r.message.id);
    expect(idsInFrames(plan.frames)).toContain(r.message.id);
  });

  it('own flames come before caught ones, and needs lead inside each group', async () => {
    const writer = await make(4);
    const carrier = await make(5);
    const { wire } = await boardReplies(carrier.env, 40);
    await carrier.l.ingestPulled(wire, 'c1');
    const caught = await writer.l.kindle({ kind: 'need', body: 'Insulin at the school' });
    if (!caught.ok) throw new Error('kindle');
    pass(writer.l, carrier.l);
    const safe = await carrier.l.kindle({ kind: 'safe', body: 'I am safe' });
    const need = await carrier.l.kindle({ kind: 'need', body: 'Water at the hall' });
    if (!safe.ok || !need.ok) throw new Error('kindle');
    expect(carrier.l.preparePass().messageIds.slice(0, 3)).toEqual([need.message.id, safe.message.id, caught.message.id]);
  });

  it.each([320, 480, 627] as const)('the newest pulled replies fill the rest, within the frame limit, at %i bytes', async (size) => {
    const { env, l } = await make(6, { frameBytes: size });
    const { wire, ids } = await boardReplies(env, 40);
    await l.ingestPulled(wire, 'c1');
    const r = await l.kindle({ kind: 'safe', body: 'I am safe' });
    if (!r.ok) throw new Error('kindle');
    const plan = l.preparePass();
    const replies = plan.messageIds.slice(1);
    expect(replies.length).toBeGreaterThan(5);
    expect(replies.length).toBeLessThan(40);
    // Newest first: exactly the newest `k` replies, in newest-first order.
    expect(replies).toEqual([...ids].reverse().slice(0, replies.length));
    // Same budget as before the fix, so the same frame limit.
    const perFrame = size - (LIMITS.frameBytes - FRAME_PAYLOAD_MAX);
    expect(plan.frames.length).toBeLessThanOrEqual(Math.ceil((PASS_BUDGET + 16) / perFrame));
  });

  it('a carrier with only pulled replies still passes them, newest first', async () => {
    const { env, l } = await make(7);
    const { wire, ids } = await boardReplies(env, 40);
    await l.ingestPulled(wire, 'c1');
    const plan = l.preparePass();
    expect(plan.messageIds.length).toBeGreaterThan(5);
    expect(plan.messageIds).toEqual([...ids].reverse().slice(0, plan.messageIds.length));
  });
});

describe('upload puts what is not on the board first', () => {
  it('a kindled safe is in the first upload after 199 pulled sealed replies', async () => {
    const { env, l } = await make(8);
    // 199 sealed replies are more than one upload bundle holds, and the space they leave is smaller than a
    // full-length safe, so the safe cannot slip into the gap (selectBundle skips what does not fit).
    const { wire } = await boardReplies(env, 199, 220);
    await l.ingestPulled(wire, 'c1');
    const r = await l.kindle({ kind: 'safe', body: 'a'.repeat(280), name: 'n'.repeat(32), place: 'p'.repeat(48) });
    if (!r.ok) throw new Error('kindle');
    const up = l.pendingUpload();
    expect(up?.ids).toContain(r.message.id);
  });

  it('pulled messages are on the board: marked delivered and never uploaded again', async () => {
    const { env, l } = await make(9);
    const { wire, ids } = await boardReplies(env, 3);
    await l.ingestPulled(wire, 'c1');
    expect(l.pendingUpload()).toBeNull();
    expect(l.items().filter((i) => ids.includes(i.id)).every((i) => i.delivered)).toBe(true);
  });

  it('a caught message that is later pulled counts as on the board', async () => {
    const writer = await make(10);
    const carrier = await make(11);
    const r = await writer.l.kindle({ kind: 'safe', body: 'I am safe' });
    if (!r.ok) throw new Error('kindle');
    pass(writer.l, carrier.l);
    expect(carrier.l.pendingUpload()?.ids).toEqual([r.message.id]);
    await carrier.l.ingestPulled([encodeMessage(r.message, kindLookup)], 'c1');
    expect(carrier.l.pendingUpload()).toBeNull();
  });
});
