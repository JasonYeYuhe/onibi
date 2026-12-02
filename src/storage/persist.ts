// Ask the browser not to evict our data under storage pressure. Returns whether storage is persistent.
export async function requestPersistence(): Promise<boolean> {
  try {
    const s = globalThis.navigator?.storage;
    if (!s?.persist) return false;
    if (s.persisted && (await s.persisted())) return true;
    return await s.persist();
  } catch {
    return false;
  }
}
