import type { Page } from '@playwright/test';
import { DEFAULT_SELECTION } from '../../src/core/selection.ts';
import { renderLabel, resolve } from '../texts.ts';
import { ZD, expect, test } from './server.ts';

async function pixels(page: Page) {
  const canvas = page.getByTestId('preview').locator('canvas');
  await expect(canvas).toBeVisible();
  return canvas.evaluate((c: HTMLCanvasElement) => {
    const { data, width, height } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
    return { width, height, gray: [...data].filter((_, i) => i % 4 === 0), alpha: [...data].filter((_, i) => i % 4 === 3) };
  });
}

test('the preview is black and white and in the dots of the printer', async ({ page, app }) => {
  const outside: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith(app.url) && !/^(data|blob):/.test(r.url())) outside.push(r.url());
  });
  await page.goto(app.url);
  const p = await pixels(page);
  expect([p.width, p.height]).toEqual([400, 200]);
  expect([...new Set(p.gray)].sort()).toEqual([0, 255]);
  expect(new Set(p.alpha)).toEqual(new Set([255]));
  expect(outside).toEqual([]);
});

test('the preview follows the resolution and the size', async ({ page, app }) => {
  await app.useSettings({ printers: [{ ...ZD, dpi: 300, lastSize: '50x50' }] });
  await page.goto(app.url);
  const p = await pixels(page);
  expect([p.width, p.height]).toEqual([591, 591]);
});

test('the text is in Fira Sans already when the page opens for the first time', async ({ page, app }) => {
  const label = renderLabel(resolve(DEFAULT_SELECTION), '50x25');
  const title = label.texts.find((t) => t.text === 'M8×40')!;
  await page.goto(app.url);
  const p = await pixels(page);
  const column = (x: number) => {
    for (let y = Math.round((title.y - title.size * 0.65) * 8); y < title.y * 8; y++) if (p.gray[y * p.width + x] === 0) return true;
    return false;
  };
  let right = 0;
  for (let x = 0; x < 38.5 * 8; x++) if (column(x)) right = x;
  // The last character ends a little before its width, within the empty space around the sign.
  const expected = (title.x + title.width) * 8;
  expect(right).toBeGreaterThan(expected - 0.07 * title.size * 8);
  expect(right).toBeLessThanOrEqual(expected);
});
