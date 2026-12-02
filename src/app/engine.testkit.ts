// Test helper shared by the engine tests. Not used by app code.
import type { Env } from './engine.types';

/** Deterministic Env: xorshift32 randomness, a clock the test advances. */
export function fakeEnv(seed: number, start = 1_800_000_000): Env & { t: number } {
  let s = seed >>> 0 || 1;
  const next = (): number => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s;
  };
  const env = {
    t: start,
    now: () => env.t,
    random: (n: number) => Uint8Array.from({ length: n }, () => next() & 0xff),
  };
  return env;
}
