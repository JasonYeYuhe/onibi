// Builds the real Lantern: wall clock, crypto randomness, IndexedDB.
import { idbPersistence } from '../storage/idb';
import { requestPersistence } from '../storage/persist';
import { createLantern } from './engine';
import type { Env, Lantern } from './engine.types';

export const realEnv: Env = {
  now: () => Math.floor(Date.now() / 1000),
  random: (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)),
};

export async function bootLantern(): Promise<Lantern> {
  const locale = globalThis.navigator?.language?.toLowerCase().startsWith('ja') ? 'ja' : 'en';
  const lantern = await createLantern(realEnv, idbPersistence(), { locale });
  void requestPersistence();
  return lantern;
}
