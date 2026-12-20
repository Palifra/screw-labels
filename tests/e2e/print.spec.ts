import type { Page } from '@playwright/test';
import { dotsFor } from '../../src/core/bitmap.ts';
import { DEFAULT_SELECTION, change } from '../../src/core/selection.ts';
import { GK, ZD, expect, test } from './server.ts';
import type { TestApp } from './server.ts';
import { open, ownLength, pick } from './ui.ts';

const print = (page: Page) => page.getByRole('button', { name: 'Print', exact: true });
const status = (page: Page) => page.getByTestId('notice');
const sent = (app: TestApp) => app.printer.received.join('');
const jobs = (app: TestApp) => sent(app).match(/\^XA/g)?.length ?? 0;

test.beforeEach(async ({ page, app }, info) => {
  if (info.title.startsWith('[no printer]')) await app.useSettings({ printers: [], defaultPrinterId: null, language: 'en' });
  if (info.title.startsWith('[usb]')) await app.useSettings({ defaultPrinterId: 'gk' });
  await page.goto(app.url);
  await expect(page.getByTestId('preview').locator('canvas')).toBeVisible();
});

test('prints one label and keeps the selection', async ({ page, app }) => {
  await print(page).click();
  await expect(status(page)).toHaveText('Printed: M8×40');
  expect(jobs(app)).toBe(1);
  expect(sent(app)).toContain('^PQ1');
  await expect(page.getByTestId('designation')).toHaveText('M8×40');
  expect(app.store.history()).toHaveLength(1);
});

const previewHex = (page: Page) =>
  page.getByTestId('preview').locator('canvas').evaluate((c: HTMLCanvasElement) => {
    const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
    let hex = '';
    for (let y = 0; y < c.height; y++)
      for (let x = 0; x < c.width; x += 8) {
        let byte = 0;
        for (let b = 0; b < 8; b++) if (x + b < c.width && data[(y * c.width + x + b) * 4] === 0) byte |= 0x80 >> b;
        hex += byte.toString(16).padStart(2, '0');
      }
    return hex.toUpperCase();
  });
const printedHex = (app: TestApp) => /\^GFA,\d+,\d+,\d+,([0-9A-F]+)\^FS/.exec(sent(app))![1]!;

const CHANGES: [string, (page: Page) => Promise<unknown>][] = [
  ['default selection', async () => {}],
  ['only the material', (page) => page.getByLabel('Material', { exact: true }).selectOption('A2')],
  ['a note letter by letter', async (page) => {
    await open(page, 'Advanced');
    await page.getByLabel('Note').pressSequentially('for the door');
  }],
  ['only the standard', async (page) => {
    await open(page, 'Advanced');
    await page.getByLabel('Standard').fill('ISO 4762');
  }],
];
for (const [name, apply] of CHANGES)
  test(`the printed image is the same as the preview: ${name}`, async ({ page, app }) => {
    const before = await previewHex(page);
    await apply(page);
    if (name !== 'default selection') await expect.poll(() => previewHex(page)).not.toBe(before);
    await page.waitForTimeout(200);
    const preview = await previewHex(page);
    await print(page).click();
    await expect(status(page)).toHaveText('Printed: M8×40');
    const { width, height } = dotsFor('50x25', 203);
    expect(preview).toHaveLength((width / 8) * height * 2);
    expect(printedHex(app)).toBe(preview);
  });

test('number of labels', async ({ page, app }) => {
  const qty = page.getByLabel('Number of labels');
  await qty.fill('51');
  await expect(print(page)).toBeDisabled();
  await qty.fill('3');
  await print(page).click();
  await expect(status(page)).toHaveText('Printed: M8×40, 3 labels');
  expect(app.printer.printed()).toBe(3);
});

test('a double click prints only one batch', async ({ page, app }) => {
  await print(page).dblclick();
  await expect(status(page)).toHaveText('Printed: M8×40');
  await page.waitForTimeout(300);
  expect(jobs(app)).toBe(1);
  expect(app.store.history()).toHaveLength(1);
});

test('a wrong length switches printing off', async ({ page }) => {
  await ownLength(page, '2');
  await expect(print(page)).toBeDisabled();
  await ownLength(page, '43');
  await expect(print(page)).toBeEnabled();
});

test.describe('printer without labels', () => {
  test.use({ fake: { status: { paperOut: true, paused: true } } });
  test('gives the reason, and “Try again” prints', async ({ page, app }) => {
    await print(page).click();
    await expect(status(page)).toContainText('The printer is out of labels.');
    expect(jobs(app)).toBe(0);
    expect(app.store.history()).toEqual([]);
    app.printer.setStatus({ paperOut: false, paused: false });
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(status(page)).toHaveText('Printed: M8×40');
    expect(jobs(app)).toBe(1);
  });
});

test.describe('labels run out halfway', () => {
  test.use({ fake: { failAfterLabels: 4 } });
  test('says how many are left', async ({ page }) => {
    await page.getByLabel('Number of labels').fill('10');
    await print(page).click();
    await expect(status(page)).toContainText('The printer is out of labels. Printing was cancelled. 6 left.');
    // Trying again would print all 10, and 4 have already come out.
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  });
});

test('[usb] Windows does not confirm that the label came out', async ({ page }) => {
  await print(page).click();
  await expect(status(page)).toHaveText('Sent to the printer: M8×40');
});

test('program switched off', async ({ page, app }) => {
  await app.stop();
  await print(page).click();
  await expect(status(page)).toContainText('No connection to the program on the computer. Check that it is running and try again.');
  await expect(page.getByTestId('designation')).toHaveText('M8×40');
});

test('[no printer] the button leads to the settings', async ({ page }) => {
  await expect(print(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Add printer', exact: true }).click();
  await expect(page.getByRole('dialog').getByLabel('IP address')).toBeVisible();
});

test('a special label is chosen again and printed again from the history', async ({ page, app }) => {
  await ownLength(page, '43');
  await open(page, 'Advanced');
  await page.getByLabel('Pitch', { exact: true }).fill('1');
  await page.getByLabel('Note').fill('for the door');
  await page.getByLabel('Number of labels').fill('2');
  await print(page).click();
  await expect(status(page)).toHaveText('Printed: M8×1×43, 2 labels');
  await pick(page, 'Group', 'Nuts');
  await page.getByRole('button', { name: /^Choose M8×1×43 again/ }).click();
  await expect(page.getByTestId('designation')).toHaveText('M8×1×43');
  await expect(page.getByLabel('Note')).toHaveValue('for the door');
  await pick(page, 'Group', 'Washers');
  await page.getByRole('button', { name: 'Print again M8×1×43' }).click();
  await expect(status(page)).toHaveText('Printed: M8×1×43');
  expect(sent(app).match(/\^PQ\d+/g)).toEqual(['^PQ2', '^PQ1']);
  expect(app.store.history()[0]!.selection).toEqual(app.store.history()[1]!.selection);
});

test('“Print again” asks about the roll only when the size is different', async ({ page, app }) => {
  await app.store.addHistory({ selection: change(DEFAULT_SELECTION, { d: 10, length: 50 }), size: '50x50', qty: 1, printerName: 'ZD420t' });
  await page.reload();
  const again = page.getByRole('button', { name: 'Print again M10×50' }).first();
  await again.click();
  const ask = page.getByRole('dialog');
  await expect(ask).toContainText('Is a 50×50 mm roll loaded?');
  await ask.getByRole('button', { name: 'Cancel' }).click();
  expect(jobs(app)).toBe(0);
  await again.click();
  await ask.getByRole('button', { name: 'Print' }).click();
  await expect(status(page)).toHaveText('Printed: M10×50');
  await again.click();
  await expect.poll(() => jobs(app)).toBe(2);
  await expect(ask).toBeHidden();
});

test('a reminder about the roll when the size changes', async ({ page, app }) => {
  const hint = page.getByText('Check that a 50×30 mm roll is in the printer.');
  await expect(hint).toHaveCount(0);
  await page.getByRole('button', { name: '50×30 mm' }).click();
  await expect(hint).toBeVisible();
  await print(page).click();
  await expect(status(page)).toHaveText('Printed: M8×40');
  await expect(hint).toHaveCount(0);
  expect(app.store.settings().printers.find((p) => p.id === ZD.id)!.lastSize).toBe('50x30');
});

test('another printer brings its own label size', async ({ page, app }) => {
  await app.useSettings({ printers: [ZD, { ...GK, lastSize: '50x50' }] });
  await page.reload();
  await page.getByLabel('Printer', { exact: true }).selectOption('GK420t');
  await expect(page.getByRole('button', { name: '50×50 mm' })).toHaveAttribute('aria-pressed', 'true');
});

test('the page does not scroll sideways, not even with a history', async ({ page }) => {
  await print(page).click();
  await expect(status(page)).toHaveText('Printed: M8×40');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test('the date in the history is day, then month', async ({ page, app }) => {
  await app.store.addHistory({ selection: DEFAULT_SELECTION, size: '50x25', qty: 1, printerName: 'ZD420t' });
  const at = new Date(app.store.history()[0]!.at);
  const two = (n: number) => String(n).padStart(2, '0');
  await page.reload();
  await expect(page.getByRole('button', { name: /^Choose M8×40 again/ })).toContainText(
    `${at.getDate()}.${at.getMonth() + 1}. ${two(at.getHours())}:${two(at.getMinutes())}`,
  );
});

test('“Print” and the message are visible without scrolling', async ({ page }) => {
  await expect(print(page)).toBeInViewport({ ratio: 1 });
  await print(page).click();
  await expect(status(page)).toHaveText('Printed: M8×40');
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(status(page)).toBeInViewport({ ratio: 1 });
});

test('lost connection to the server: trying again does not print twice', async ({ page, app }) => {
  await page.getByLabel('Number of labels').fill('5');
  let cut = true;
  await page.route('**/api/print', async (route) => {
    if (!cut) return route.continue();
    cut = false;
    await route.fetch(); // the server gets the batch and prints it, but the page does not get the reply
    await route.abort('connectionreset');
  });
  await print(page).click();
  await expect(status(page)).toContainText('No connection to the program');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(status(page)).toHaveText('Printed: M8×40, 5 labels');
  expect(app.printer.printed()).toBe(5);
  expect(app.store.history()).toHaveLength(1);
});

test('the reason why printing is not possible is visible, and “Advanced” opens', async ({ page }) => {
  await open(page, 'Advanced');
  await page.getByRole('combobox', { name: 'Thread', exact: true }).selectOption('Own value');
  await page.getByLabel('Thread length, mm').fill('30');
  await page.getByRole('button', { name: 'Advanced' }).click();
  await expect(page.getByLabel('Thread length, mm')).toBeHidden();
  await pick(page, 'Length', '25');
  await expect(print(page)).toBeDisabled();
  await expect(page.getByTestId('blocked')).toHaveText('The thread cannot be longer than the screw (25 mm).');
  await expect(page.getByLabel('Thread length, mm')).toBeVisible();
  await page.getByLabel('Thread length, mm').fill('20');
  await expect(page.getByTestId('blocked')).toBeHidden();
  await expect(print(page)).toBeEnabled();
});

test('“Print again” keeps the bit that was printed', async ({ page, app }) => {
  await app.useSettings({ driveDefaults: { 'chipboard:5:TX': 25 } });
  await page.reload();
  await pick(page, 'Group', 'Wood');
  await pick(page, 'Diameter', '5');
  await print(page).click();
  await expect(status(page)).toHaveText(/^Printed: 5×/);
  const first = printedHex(app);
  await app.useSettings({ driveDefaults: { 'chipboard:5:TX': 30 } });
  await page.reload();
  app.printer.received.length = 0;
  await page.getByRole('button', { name: /^Print again 5×/ }).click();
  await expect(status(page)).toHaveText(/^Printed: 5×/);
  expect(printedHex(app)).toBe(first);
});

test('the success message goes away with the next choice', async ({ page }) => {
  await print(page).click();
  await expect(status(page)).toHaveText('Printed: M8×40');
  await pick(page, 'Length', '50');
  await expect(status(page)).toBeHidden();
});

test('a bad entry in the history does not break the page', async ({ page, app }) => {
  await app.store.addHistory({ selection: DEFAULT_SELECTION, size: undefined as never, qty: 1, printerName: 'x' });
  await page.reload();
  await print(page).click();
  await expect(status(page)).toHaveText('Printed: M8×40');
  await expect(page.getByRole('button', { name: 'Print again M8×40' })).toHaveCount(1);
});

test.describe('label printed with the catalogue bit, then another default bit', () => {
  test.beforeEach(async ({ page, app }) => {
    await pick(page, 'Group', 'Wood');
    await pick(page, 'Diameter', '5');
    await print(page).click();
    await expect(status(page)).toHaveText(/^Printed: 5×/);
    await app.useSettings({ driveDefaults: { 'chipboard:5:TX': 25 } });
    await page.reload();
  });

  test('“Print again” gives the same label', async ({ page, app }) => {
    const first = printedHex(app);
    app.printer.received.length = 0;
    await page.getByRole('button', { name: /^Print again 5×/ }).click();
    await expect(status(page)).toHaveText(/^Printed: 5×/);
    expect(printedHex(app)).toBe(first);
  });

  test('choosing it again from the history gives the same label', async ({ page, app }) => {
    const first = printedHex(app);
    app.printer.received.length = 0;
    await page.getByRole('button', { name: /^Choose 5×\S* again/ }).click();
    await print(page).click();
    await expect(status(page)).toHaveText(/^Printed: 5×/);
    expect(printedHex(app)).toBe(first);
  });
});

test.describe('trying again after the selection has changed', () => {
  test.use({ fake: { status: { paperOut: true } } });
  test('the button says what it will print', async ({ page }) => {
    await print(page).click();
    await expect(status(page)).toContainText('The printer is out of labels.');
    await pick(page, 'Thread', 'M10');
    await expect(status(page).getByRole('button')).toHaveText('Try again M8×40');
  });
});

test('until the settings arrive, adding a printer is not offered', async ({ page, app }) => {
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route('**/api/state', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(app.url);
  await expect(page.getByTestId('preview').locator('canvas')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add printer', exact: true })).toHaveCount(0);
  await expect(print(page)).toBeDisabled();
  release();
  await expect(print(page)).toBeEnabled();
});
