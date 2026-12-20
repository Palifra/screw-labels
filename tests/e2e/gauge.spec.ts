import type { Page } from '@playwright/test';
import { findType } from '../../src/core/catalog.ts';
import { expect, test } from './server.ts';
import { mark, open, ownLength, pick } from './ui.ts';

const bar = (page: Page, name: string) => page.getByRole('group', { name: 'Natural size' }).getByRole('button', { name, exact: true });

test.beforeEach(async ({ page, app }) => {
  await page.goto(app.url);
  await open(page, 'Lay on 1:1');
});

test('calibration changes the size and remembers it', async ({ page }) => {
  const width = async (name: string) => Number(await bar(page, name).locator('rect.bar').getAttribute('width'));
  expect(await width('M8')).toBeCloseTo(8 * 3.78, 1);
  await page.getByRole('button', { name: 'Calibrate the screen' }).click();
  await page.getByLabel('Screen size').fill('5');
  const card = page.getByTestId('card');
  expect(Number(await card.getAttribute('width'))).toBeCloseTo(428, 1);
  expect(Number(await card.getAttribute('height'))).toBeCloseTo(269.9, 1);
  await page.getByRole('button', { name: 'Save' }).click();
  expect(await width('M8')).toBeCloseTo(40, 1);
  await page.reload();
  await open(page, 'Lay on 1:1');
  expect(await width('M8')).toBeCloseTo(40, 1);
});

test('a tap on a bar chooses the thread', async ({ page }) => {
  await bar(page, 'M5').click();
  await expect(mark(page)).toHaveText('M5×40');
  await expect(bar(page, 'M5')).toHaveAttribute('aria-pressed', 'true');
});

test('the ruler chooses the closest length from the catalogue', async ({ page }) => {
  const ruler = page.getByTestId('ruler');
  await ruler.scrollIntoViewIfNeeded();
  const box = (await ruler.boundingBox())!;
  // The ruler starts 10 px before zero.
  await page.mouse.click(box.x + 10 + 23.4 * 3.78, box.y + box.height / 2);
  await expect(mark(page)).toHaveText('M8×25');
  expect(findType('din912').sizes.find((s) => s.d === 8)!.lengths).toContain(25);
});

test('nuts are compared with drawings, without a ruler', async ({ page }) => {
  await pick(page, 'Group', 'Nuts');
  await expect(page.getByTestId('ruler')).toHaveCount(0);
  await expect(bar(page, 'M8').locator('polygon')).toHaveCount(1);
  await bar(page, 'M10').click();
  await expect(mark(page)).toHaveText('M10');
});

test('the page does not scroll sideways, not even with a long screw', async ({ page }) => {
  await pick(page, 'Type', 'Hex head, DIN 933 / 931');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test('the first tap on a bar counts also while typing in a field', async ({ page }) => {
  await ownLength(page, '43');
  await bar(page, 'M5').click();
  await expect(mark(page)).toHaveText(/^M5×/);
});

test('the drawing is not made again while the size is the same', async ({ page }) => {
  const ruler = page.getByTestId('ruler');
  await ruler.scrollIntoViewIfNeeded();
  const box = (await ruler.boundingBox())!;
  const x = box.x + 10 + 25 * 3.78;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect(mark(page)).toHaveText('M8×25');
  await page.locator('.gauge svg').evaluate((svg) => svg.setAttribute('data-same', ''));
  await page.mouse.move(x + 2, y, { steps: 2 });
  await page.mouse.up();
  await expect(page.locator('.gauge svg[data-same]')).toHaveCount(1);
});
