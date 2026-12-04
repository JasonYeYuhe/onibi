import { expect, test, type Page } from '@playwright/test';
import { openLanterns } from './helpers';

// The preview server has no /api, so every gateway call is answered here.
async function fakeGateway(page: Page) {
  const calls: { method: string; path: string; bytes: number }[] = [];
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    calls.push({ method: req.method(), path: url.pathname, bytes: req.postDataBuffer()?.length ?? 0 });
    const json =
      url.pathname === '/api/bundle'
        ? { accepted: [], duplicate: [], rejected: [], dropped: 0 }
        : url.pathname === '/api/pull'
          ? { messages: [], cursor: '' }
          : { drillOnly: true, messages: [] };
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(json) });
  });
  return calls;
}

test('with Drill on, finding signal uploads a non-empty bundle once per press', async ({ page }) => {
  const calls = await fakeGateway(page);
  await openLanterns(page);
  await page.getByRole('button', { name: 'Load drill data' }).click();
  await expect(page.getByText(/drill flames added to Phone A/)).toBeVisible();
  await expect(page.getByText('onibi-demo').first()).toBeVisible();

  const find = page.getByRole('button', { name: 'Phone A reaches signal: upload to the real board' });
  await expect(find).toBeVisible();
  await find.click();
  await expect(page.getByText('LIVE BOARD (practice notices only)')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open the board' })).toHaveAttribute('href', '#/board');

  const uploads = calls.filter((c) => c.path === '/api/bundle');
  expect(uploads).toHaveLength(1);
  expect(uploads[0]?.method).toBe('POST');
  expect(uploads[0]?.bytes).toBeGreaterThan(0);
  // The board is read after the upload and the pull pages finish, so wait for it rather than assert at once.
  await expect.poll(() => calls.some((c) => c.path === '/api/board')).toBe(true);
});

test('with Drill off, nothing is uploaded and the strip is simulated', async ({ page }) => {
  const calls = await fakeGateway(page);
  await openLanterns(page);
  await expect(page.getByText('SIMULATED', { exact: true })).toBeVisible();
  await expect(page.getByText(/Real messages are never posted from the demo/)).toBeVisible();
  await page.getByRole('switch', { name: /Pretend Phone A found signal/ }).check();
  await page.waitForTimeout(500);
  expect(calls.filter((c) => c.path === '/api/bundle')).toHaveLength(0);
});

test('an unreachable network falls back to the simulated strip kindly', async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort());
  await openLanterns(page);
  await page.getByRole('button', { name: 'Load drill data' }).click();
  await page.getByRole('button', { name: 'Phone A reaches signal: upload to the real board' }).click();
  await expect(page.getByText(/cannot be reached right now/)).toBeVisible();
  await expect(page.getByText('SIMULATED', { exact: true })).toBeVisible();
});
