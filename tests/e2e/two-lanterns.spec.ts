import { expect, test } from '@playwright/test';
import { kindle, openLanterns, passAtoB, phone } from './helpers';

test('a plain message walks from Phone A to Phone B', async ({ page }) => {
  await openLanterns(page);
  await kindle(phone(page, 'A'), 'We are safe at the school gym');
  await passAtoB(page);
  const row = phone(page, 'B').getByRole('listitem').filter({ hasText: 'We are safe at the school gym' });
  await expect(row).toBeVisible();
  await expect(row).toContainText(/1 hop/);
  await expect(row).toContainText('Carried');
});

test('a sealed message stays sealed on Phone B', async ({ page }) => {
  await openLanterns(page);
  await kindle(phone(page, 'A'), 'Insulin is running low', 'tsubaki');
  await passAtoB(page);
  const b = phone(page, 'B');
  await expect(b.getByText('Sealed with a passphrase')).toBeVisible();
  await expect(b.getByText('Insulin is running low')).toHaveCount(0);
});

test('a sealed row on Phone B opens with the passphrase from its unlock form', async ({ page }) => {
  await openLanterns(page);
  await kindle(phone(page, 'A'), 'Insulin is running low', 'tsubaki');
  await passAtoB(page);
  const b = phone(page, 'B');
  const row = b.getByRole('listitem').filter({ hasText: 'Sealed with a passphrase' });
  const field = row.getByLabel(/Family passphrase/);
  await expect(field).toHaveAttribute('type', 'password');
  await field.fill('wrong-word');
  await row.getByRole('button', { name: 'Unlock' }).click();
  await expect(row.getByText('That passphrase does not open it.')).toBeVisible();
  await field.fill('tsubaki');
  await row.getByRole('button', { name: 'Unlock' }).click();
  await expect(b.getByText('Insulin is running low')).toBeVisible();
});

// Opening with a passphrase on the real Kindle -> Lantern screens.
test('a sealed message opens only with the right passphrase', async ({ page }) => {
  await page.goto('/#/kindle');
  await page.getByLabel('Your message').fill('Need insulin at gym B');
  await page.getByLabel(/Family passphrase/).fill('tsubaki');
  await page.getByRole('button', { name: 'Light the flame' }).click();
  await expect(page.getByRole('heading', { name: 'Flame lit' })).toBeVisible();
  await page.getByRole('link', { name: 'See my lantern' }).click();
  // The Kindle "lit" view shows the same flame card, so wait until the route has swapped to the Lantern screen.
  await expect(page.getByRole('heading', { name: 'Your lantern' })).toBeVisible();

  const card = page.getByRole('article').first();
  const unlock = async (word: string) => {
    await card.getByLabel(/Family passphrase/).fill(word);
    await card.getByRole('button', { name: 'Unlock' }).click();
  };

  await expect(card.getByText('Sealed message')).toBeVisible();
  await expect(page.getByText('Need insulin at gym B')).toHaveCount(0);

  await unlock('wrong-word');
  await expect(card.getByText('That passphrase does not open it.')).toBeVisible();
  await expect(page.getByText('Need insulin at gym B')).toHaveCount(0);

  await unlock('tsubaki');
  await expect(card.getByText('Need insulin at gym B')).toBeVisible();
});

test('with both phones empty, Load drill data is the first step and Pass waits for it', async ({ page }) => {
  await openLanterns(page);
  const pass = phone(page, 'A').getByRole('button', { name: 'Pass to Phone B' });
  await expect(pass).toBeDisabled();
  await expect(phone(page, 'A').getByText('Kindle a flame first, or press Load drill data.')).toBeVisible();
  await page.getByRole('button', { name: 'Load drill data' }).click();
  await expect(pass).toBeEnabled();
});

// The demo must never make a visitor scroll to find the next button.
for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
  test(`at ${viewport.width} px the first action and, after it, Pass to Phone B are on the first screen`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openLanterns(page);
    const load = page.getByRole('button', { name: 'Load drill data' });
    await expect(load).toBeInViewport();
    await load.click();
    await expect(phone(page, 'A').getByRole('button', { name: 'Pass to Phone B' })).toBeInViewport();
  });
}

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('the crossing is a state change in text, with no flame drifting', async ({ page }) => {
    await openLanterns(page);
    await page.getByRole('button', { name: 'Load drill data' }).click();
    await phone(page, 'A').getByRole('button', { name: 'Pass to Phone B' }).click();
    await expect(phone(page, 'B').getByText(/Caught \d+ new flames?\./)).toBeVisible({ timeout: 45_000 });
    await expect(page.getByTestId('crossing-flame')).toHaveCount(0);
  });
});

// After Load and after the catch, what the phone now holds is readable on the first screen of a 390 px phone.
for (const [locale, text] of [['en', 'Need drinking water for 12 people.'], ['ja', '12人分の飲料水が必要です。']] as const) {
  test(`at 390 px (${locale}) the urgent need is on screen after Load and after the catch`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript((l) => localStorage.setItem('onibi.locale', l), locale);
    await page.goto('/');
    const ph = (s: 'A' | 'B') =>
      page.getByRole('heading', { name: locale === 'ja' ? `スマホ${s}` : `Phone ${s}`, level: 3 }).locator('xpath=ancestor::section[1]');
    await page.getByRole('button', { name: locale === 'ja' ? '訓練データを読み込む' : 'Load drill data' }).click();
    await expect(ph('A').getByText(text)).toBeInViewport();
    await ph('A').getByRole('button', { name: locale === 'ja' ? 'スマホBへ渡す' : 'Pass to Phone B' }).click();
    await expect(ph('B').getByText(text)).toBeVisible({ timeout: 45_000 });
    await expect(ph('B').getByText(text)).toBeInViewport();
  });
}
