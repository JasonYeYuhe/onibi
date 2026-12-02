import { afterAll, describe } from 'vitest';
import { BlobBoardStore } from './blobStore';
import { runBoardStoreContract } from './store.contract';

// Talks to the real Vercel Blob store, so it only runs on request:
//   npx vercel env pull .env.local && BOARD_BLOB_TEST=1 npx dotenv -e .env.local -- vitest run api/_lib/blobStore
// (or export BLOB_READ_WRITE_TOKEN yourself). Each store gets a throwaway root and is pruned afterwards.
const enabled = process.env.BOARD_BLOB_TEST === '1' && !!process.env.BLOB_READ_WRITE_TOKEN;
const roots: BlobBoardStore[] = [];

describe.skipIf(!enabled)('BlobBoardStore', { timeout: 120_000 }, () => {
  runBoardStoreContract(() => {
    const s = new BlobBoardStore(`test-${Date.now()}-${Math.random().toString(36).slice(2)}/`);
    roots.push(s);
    return s;
  });
  afterAll(async () => {
    for (const s of roots) await s.prune(Number.MAX_SAFE_INTEGER);
  }, 120_000);
});
