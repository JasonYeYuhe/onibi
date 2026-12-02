// IndexedDB persistence: one database, one object store, one key. No dependency libraries.
import type { Persistence, PersistedState } from '../app/engine.types';

const DB = 'onibi';
const STORE = 'lantern';
const KEY = 'state';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export function idbPersistence(): Persistence {
  return {
    async load() {
      const v = await run<PersistedState | undefined>('readonly', (s) => s.get(KEY));
      return v ?? null;
    },
    async save(state) {
      await run('readwrite', (s) => s.put(state, KEY));
    },
    async wipe() {
      await run('readwrite', (s) => s.delete(KEY));
    },
  };
}
