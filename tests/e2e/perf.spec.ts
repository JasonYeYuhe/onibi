import { expect, test } from '@playwright/test';
import { kindle, openLanterns, passAtoB, phone } from './helpers';

test('first paint of / does not fetch the WASM decoder or its chunk', async ({ page }) => {
  const urls: string[] = [];
  page.on('request', (r) => urls.push(new URL(r.url()).pathname));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Two Lanterns' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(urls.filter((u) => u.endsWith('.wasm') || /\/assets\/reader-/.test(u))).toEqual([]);
});

// Chromium only (performance.memory). Growth over ~20 MB across 20 passes is reported as a leak.
test('20 Two Lanterns passes in a row do not leak, and IndexedDB is written once per mutation, not per frame', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'performance.memory is Chromium-only');
  test.setTimeout(600_000);
  await page.addInitScript(() => {
    const w = window as unknown as { __puts: number };
    w.__puts = 0;
    const orig = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args: Parameters<IDBObjectStore['put']>) {
      w.__puts++;
      return orig.apply(this, args);
    };
  });
  await openLanterns(page);

  const heap = () =>
    page.evaluate(async () => {
      const cdp = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
      return cdp ? cdp.usedJSHeapSize : -1;
    });
  const puts = () => page.evaluate(() => (window as unknown as { __puts: number }).__puts);
  const client = await page.context().newCDPSession(page);
  const gc = () => client.send('HeapProfiler.collectGarbage');

  // Warm up once so one-time allocations (decoder, WASM) are not counted as growth.
  await kindle(phone(page, 'A'), 'warm-up flame');
  await passAtoB(page);
  await gc();
  const before = await heap();
  const putsBefore = await puts();

  const putsPerPass: number[] = [];
  for (let i = 0; i < 20; i++) {
    const p0 = await puts();
    await kindle(phone(page, 'A'), `flame number ${i}`);
    await passAtoB(page);
    putsPerPass.push((await puts()) - p0);
  }
  await gc();
  const after = await heap();
  const mb = (after - before) / 1024 / 1024;
  console.log(`PERF heap before=${(before / 1048576).toFixed(1)}MB after=${(after / 1048576).toFixed(1)}MB growth=${mb.toFixed(1)}MB`);
  console.log(`PERF idb puts total=${(await puts()) - putsBefore} perPass=${JSON.stringify(putsPerPass)}`);
  expect(mb).toBeLessThan(20);
  // A pass moves several frames; a per-frame write would show as dozens of puts. Both lanterns save, so allow a few per mutation.
  expect(Math.max(...putsPerPass)).toBeLessThan(10);
});

test('the real app writes IndexedDB a few times per kindled flame, not continuously', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __puts: number };
    w.__puts = 0;
    const orig = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args: Parameters<IDBObjectStore['put']>) {
      w.__puts++;
      return orig.apply(this, args);
    };
  });
  await page.goto('/#/kindle');
  await page.getByLabel('Your message').fill('persist count');
  await page.getByRole('button', { name: 'Light the flame' }).click();
  await expect(page.getByRole('heading', { name: 'Flame lit' })).toBeVisible();
  await page.waitForTimeout(2000);
  const n = await page.evaluate(() => (window as unknown as { __puts: number }).__puts);
  console.log(`PERF real-app idb puts after one kindle + 2 s idle = ${n}`);
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThan(6);
});
