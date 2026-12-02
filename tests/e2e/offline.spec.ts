import { expect, test } from '@playwright/test';
import { kindle, openLanterns, passAtoB, phone, recordOrigins } from './helpers';

test('the app, WASM decoder and fonts work with the network off', async ({ page, context, baseURL }) => {
  test.setTimeout(120_000);
  const origins = recordOrigins(page);

  await openLanterns(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  // Precache complete: the decoder WASM and a font are in Cache Storage.
  await expect
    .poll(
      async () =>
        page.evaluate(async () => {
          const urls: string[] = [];
          for (const name of await caches.keys()) for (const r of await (await caches.open(name)).keys()) urls.push(new URL(r.url).pathname);
          return { wasm: urls.some((u) => u.endsWith('.wasm')), font: urls.some((u) => u.endsWith('.woff2')), html: urls.includes('/index.html') };
        }),
      { timeout: 60_000 },
    )
    .toEqual({ wasm: true, font: true, html: true });

  // Reload once online so the service worker controls the page.
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Two Lanterns' })).toBeVisible();
  await expect(phone(page, 'B')).toBeVisible();

  await kindle(phone(page, 'A'), 'Offline flame');
  await passAtoB(page);
  await expect(phone(page, 'B').getByRole('listitem').filter({ hasText: 'Offline flame' })).toBeVisible();

  await kindle(phone(page, 'A'), 'Offline sealed flame', 'tsubaki');
  await passAtoB(page);
  await expect(phone(page, 'B').getByText('Sealed with a passphrase')).toBeVisible();

  // Fonts really rendered from the local cache.
  expect(await page.evaluate(() => document.fonts.ready.then(() => [...document.fonts].filter((f) => f.status === 'loaded').length))).toBeGreaterThan(0);

  expect([...origins()]).toEqual([new URL(baseURL!).origin]);
});
