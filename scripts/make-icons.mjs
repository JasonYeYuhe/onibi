// Renders public/icon.svg into the PNG icons the manifest and iOS need.
// Uses Playwright with the locally installed Chrome (Playwright is already a devDependency) as the rasteriser; no new dependency.
// Run: node scripts/make-icons.mjs   (output is committed, so builds do not need a browser)
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';

const svg = readFileSync(new URL('../public/icon.svg', import.meta.url), 'utf8');
const BG = '#0b0f14';
// [file, pixel size, inner scale]. Maskable keeps the flame inside the 80% safe zone.
const jobs = [
  ['icon-192.png', 192, 1],
  ['icon-512.png', 512, 1],
  ['icon-maskable-512.png', 512, 0.7],
  ['apple-touch-icon.png', 180, 1],
];
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
for (const [file, size, k] of jobs) {
  const inner = Math.round(size * k);
  const off = Math.round((size - inner) / 2);
  const uri = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<body style="margin:0;background:${BG}"><img src="${uri}" style="position:absolute;left:${off}px;top:${off}px;width:${inner}px;height:${inner}px"></body>`,
  );
  await page.waitForFunction(() => document.images[0].complete);
  await page.screenshot({ path: new URL(`../public/${file}`, import.meta.url).pathname, clip: { x: 0, y: 0, width: size, height: size } });
  console.log('wrote', file);
}
await browser.close();
