// In-memory persistence for tests and Two Lanterns. Clones on save and load, like IndexedDB would.
import type { Persistence, PersistedState } from '../app/engine.types';

export function memoryPersistence(initial: PersistedState | null = null): Persistence & { peek(): PersistedState | null } {
  let state: PersistedState | null = initial ? structuredClone(initial) : null;
  return {
    async load() {
      return state ? structuredClone(state) : null;
    },
    async save(s) {
      state = structuredClone(s);
    },
    async wipe() {
      state = null;
    },
    peek: () => (state ? structuredClone(state) : null),
  };
}
