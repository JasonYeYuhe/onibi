export type PersistState = 'granted' | 'denied' | 'unsupported';

/** Ask the browser not to evict our data. Safe where the API is missing or throws. */
export async function requestPersistence(storage: Pick<StorageManager, 'persist' | 'persisted'> | undefined =
  typeof navigator === 'undefined' ? undefined : navigator.storage): Promise<PersistState> {
  if (!storage?.persist) return 'unsupported';
  try {
    if (await storage.persisted?.()) return 'granted';
    return (await storage.persist()) ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}
