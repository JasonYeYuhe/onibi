import { expect, type Locator, type Page } from '@playwright/test';

export function phone(page: Page, side: 'A' | 'B'): Locator {
  return page.getByRole('heading', { name: `Phone ${side}`, level: 3 }).locator('xpath=ancestor::section[1]');
}

export async function openLanterns(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Two Lanterns' })).toBeVisible();
  // Both phones render once the in-memory lanterns are ready.
  await expect(phone(page, 'B')).toBeVisible();
}

export async function kindle(p: Locator, text: string, passphrase?: string): Promise<void> {
  // The compose form stays folded until someone taps Write.
  const write = p.getByRole('button', { name: 'Write', exact: true });
  if (await write.isVisible()) await write.click();
  await p.getByLabel('Message').fill(text);
  if (passphrase) await p.getByLabel(/passphrase \(optional\)/i).fill(passphrase);
  await p.getByRole('button', { name: 'Kindle', exact: true }).click();
  await expect(p.getByText('Flame kindled.')).toBeVisible();
}

/** Press "Pass to Phone B" on A and wait for B to report success. */
export async function passAtoB(page: Page): Promise<void> {
  await phone(page, 'A').getByRole('button', { name: 'Pass to Phone B' }).click();
  await expect(phone(page, 'B').getByText(/Caught \d+ new flames?\.|Caught 1 new flame\./)).toBeVisible({ timeout: 45_000 });
}

/** Records every request URL; returns origins seen. */
export function recordOrigins(page: Page): () => string[] {
  const urls: string[] = [];
  page.on('request', (r) => urls.push(r.url()));
  return () => [...new Set(urls.filter((u) => /^https?:/.test(u)).map((u) => new URL(u).origin))];
}

/** Read the merged message catalogue for a locale straight from the source JSON. */
export async function catalog(locale: 'en' | 'ja'): Promise<Record<string, string>> {
  const { readdirSync, readFileSync } = await import('node:fs');
  const dir = new URL('../../src/i18n/', import.meta.url);
  const files = [`${locale}.json`, ...readdirSync(new URL('ns/', dir)).filter((f) => f.endsWith(`.${locale}.json`)).map((f) => `ns/${f}`)];
  return Object.assign({}, ...files.map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as Record<string, string>));
}
