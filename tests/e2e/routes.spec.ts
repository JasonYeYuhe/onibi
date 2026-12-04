import { expect, test, type Page } from '@playwright/test';
import { catalog } from './helpers';

const ROUTES = ['landing', 'lantern', 'kindle', 'pass', 'catch', 'board', 'about', 'settings'] as const;
const hash = (r: string) => (r === 'landing' ? '#/' : `#/${r}`);

function watchConsole(page: Page): string[] {
  const errors: string[] = [];
  // `vite preview` serves no /api, so the gateway sync 404s by design; that is not an app error.
  page.on('console', (m) => m.type() === 'error' && !m.location().url.includes('/api/') && errors.push(`console: ${m.text()} ${m.location().url}`));
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  return errors;
}

test('every route renders its heading in English and Japanese, with no console errors', async ({ page }) => {
  const errors = watchConsole(page);
  const [en, ja] = await Promise.all([catalog('en'), catalog('ja')]);

  await page.goto('/');
  for (const r of ROUTES) {
    await page.evaluate((h) => (location.hash = h), hash(r));
    await expect(page.getByRole('heading', { level: 1, name: en[`route.${r}.title`] })).toBeVisible();
  }

  await page.evaluate(() => (location.hash = '#/settings'));
  await page.getByRole('radio', { name: /日本語/ }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  for (const r of ROUTES) {
    await page.evaluate((h) => (location.hash = h), hash(r));
    await expect(page.getByRole('heading', { level: 1, name: ja[`route.${r}.title`] })).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('a kindled message persists across a reload', async ({ page }) => {
  const errors = watchConsole(page);
  await page.goto('/#/kindle');
  await page.getByLabel('Your message').fill('Remember me after reload');
  await page.getByRole('button', { name: 'Light the flame' }).click();
  await expect(page.getByRole('heading', { name: 'Flame lit' })).toBeVisible();
  await page.getByRole('link', { name: 'See my lantern' }).click();
  await expect(page.getByText('Remember me after reload')).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Your lantern' })).toBeVisible();
  await expect(page.getByText('Remember me after reload')).toBeVisible();
  expect(errors).toEqual([]);
});

test('on a small phone the Kindle button is on screen without scrolling, and the family lookup comes before the notices', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/#/kindle');
  await page.getByLabel('Your message').fill('We are safe');
  await expect(page.getByRole('button', { name: 'Light the flame' })).toBeInViewport();
  await page.evaluate(() => (location.hash = '#/board'));
  const family = page.getByRole('heading', { name: 'Family messages' });
  const notices = page.getByRole('heading', { name: 'Notices' });
  await expect(family).toBeInViewport();
  const [f, n] = await Promise.all([family.boundingBox(), notices.boundingBox()]);
  expect(f!.y).toBeLessThan(n!.y);
});
