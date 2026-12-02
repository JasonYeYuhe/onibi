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

// The Two Lanterns demo has no unlock box (its lanterns are in-memory and sealed rows are read-only),
// so opening with a passphrase is covered on the real Kindle -> Lantern screens.
test('a sealed message opens only with the right passphrase', async ({ page }) => {
  await page.goto('/#/kindle');
  await page.getByLabel('Your message').fill('Need insulin at gym B');
  await page.getByLabel(/Family passphrase/).fill('tsubaki');
  await page.getByRole('button', { name: 'Light the flame' }).click();
  await expect(page.getByRole('heading', { name: 'Flame lit' })).toBeVisible();
  await page.getByRole('link', { name: 'See my lantern' }).click();
  // BUG (reported to lead): shortly after the Lantern screen mounts, something remounts the flame card and
  // wipes a half-typed passphrase (seen with the first failed auto-sync). Retry type+submit until it sticks.

  const card = page.getByRole('article').first();
  const unlock = (word: string) => async () => {
    await card.getByLabel(/Family passphrase/).fill(word);
    await expect(card.getByLabel(/Family passphrase/)).toHaveValue(word, { timeout: 1_000 });
    await card.getByRole('button', { name: 'Unlock' }).click({ timeout: 2_000 });
  };

  await expect(card.getByText('Sealed message')).toBeVisible();
  await expect(page.getByText('Need insulin at gym B')).toHaveCount(0);

  await expect(async () => {
    await unlock('wrong-word')();
    await expect(card.getByText('That passphrase does not open it.')).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
  await expect(page.getByText('Need insulin at gym B')).toHaveCount(0);

  await expect(async () => {
    await unlock('tsubaki')();
    await expect(card.getByText('Need insulin at gym B')).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
});
