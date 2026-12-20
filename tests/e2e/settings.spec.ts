import type { Page } from '@playwright/test';
import { ZD, expect, test } from './server.ts';

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Settings' });
const open = async (page: Page) => {
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(dialog(page)).toBeVisible();
};
const card = (page: Page, name: string) => dialog(page).getByRole('group', { name, exact: true });

test.describe('printer with 300 dpi', () => {
  test.use({ fake: { model: 'ZD420-300dpi', dotsPerMm: 12 } });
  test('a new network printer gets its resolution by itself', async ({ page, app }) => {
    await app.useSettings({ printers: [], defaultPrinterId: null, language: 'en' });
    await page.goto(app.url);
    await open(page);
    await dialog(page).getByRole('button', { name: 'Add printer' }).click();
    const c = card(page, 'New printer');
    await c.getByLabel('IP address').fill('127.0.0.1');
    await c.getByLabel('IP address').blur();
    await expect(c).toContainText('Found: ZD420-300dpi');
    await expect(c.getByLabel('Resolution')).toHaveValue('300');
    await c.getByLabel('Name').fill('Workshop');
    await c.getByRole('button', { name: 'Save' }).click();
    await expect(card(page, 'Workshop')).toBeVisible();
    expect(app.store.settings().printers).toMatchObject([{ name: 'Workshop', kind: 'network', address: '127.0.0.1', dpi: 300 }]);
    expect(app.store.settings().defaultPrinterId).toBe(app.store.settings().printers[0]!.id);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('preview').locator('canvas')).toHaveJSProperty('width', 591);
  });
});

test.describe('quick save', () => {
  test.use({ fake: { model: 'ZD420-300dpi', dotsPerMm: 12 } });
  test('saving right after typing the address waits for the resolution', async ({ page, app }) => {
    await app.useSettings({ printers: [], defaultPrinterId: null, language: 'en' });
    await page.goto(app.url);
    await page.route('**/api/printers/detect', async (route) => {
      await new Promise((done) => setTimeout(done, 400));
      await route.continue();
    });
    await open(page);
    await dialog(page).getByRole('button', { name: 'Add printer' }).click();
    const c = card(page, 'New printer');
    await c.getByLabel('Name').fill('ZD');
    await c.getByLabel('IP address').fill('127.0.0.1');
    await c.getByRole('button', { name: 'Save' }).click();
    await expect(card(page, 'ZD').getByRole('status')).toHaveText('Saved');
    expect(app.store.settings().printers).toMatchObject([{ dpi: 300 }]);
  });
});

test('the test label is for the chosen roll', async ({ page, app }) => {
  await page.goto(app.url);
  await open(page);
  const c = card(page, 'ZD420t');
  await c.getByLabel('Roll').selectOption('50×50 mm');
  await c.getByRole('button', { name: 'Test label' }).click();
  await expect(c.getByRole('status')).toHaveText('Printed: test 50×50 mm');
  expect(app.printer.received.join('')).toContain('^PW400^LL400');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: '50×50 mm' })).toHaveAttribute('aria-pressed', 'true');
});

test('when detection fails, the resolution can be chosen by hand', async ({ page, app }) => {
  await page.goto(app.url);
  await open(page);
  const c = card(page, 'ZD420t');
  await c.getByLabel('IP address').fill('192.0.2.1');
  await c.getByLabel('IP address').blur();
  await expect(c).toContainText('No Zebra printer at 192.0.2.1.');
  await c.getByLabel('Resolution').selectOption('300');
  await c.getByRole('button', { name: 'Save' }).click();
  await expect(c.getByRole('status')).toHaveText('Saved');
  expect(app.store.settings().printers[0]).toMatchObject({ address: '192.0.2.1', dpi: 300 });
});

test('a USB printer is chosen from the list of Windows', async ({ page, app }) => {
  await page.goto(app.url);
  await open(page);
  await dialog(page).getByRole('button', { name: 'Add printer' }).click();
  const c = card(page, 'New printer');
  await c.getByLabel('Connection').selectOption('USB');
  await expect(c.getByLabel('Windows printer').locator('option')).toHaveText(['OneNote', 'ZDesigner GK420t']);
  await c.getByLabel('Windows printer').selectOption('ZDesigner GK420t');
  await c.getByLabel('Name').fill('Cable');
  await c.getByRole('button', { name: 'Save' }).click();
  await expect(card(page, 'Cable')).toBeVisible();
  expect(app.store.settings().printers.at(-1)).toMatchObject({ kind: 'windows', address: 'ZDesigner GK420t', dpi: 203 });
});

test('test label with a shift, without an entry in the history', async ({ page, app }) => {
  await page.goto(app.url);
  await open(page);
  const c = card(page, 'ZD420t');
  await c.getByLabel('Shift right, mm').fill('1,5');
  await c.getByLabel('Shift down, mm').fill('-1');
  await c.getByRole('button', { name: 'Test label' }).click();
  await expect(c.getByRole('status')).toHaveText('Printed: test 50×25 mm');
  expect(app.printer.received.join('')).toContain('^LS-12^LT-8');
  expect(app.store.settings().printers[0]).toMatchObject({ shiftX: 1.5, shiftY: -1 });
  expect(app.store.history()).toEqual([]);
});

test('wrong values are explained', async ({ page, app }) => {
  await page.goto(app.url);
  await open(page);
  const c = card(page, 'ZD420t');
  await c.getByLabel('Shift right, mm').fill('6');
  await c.getByRole('button', { name: 'Save' }).click();
  await expect(c.getByRole('alert')).toHaveText('The shift must be from −5 to 5 mm.');
  await c.getByLabel('Shift right, mm').fill('0');
  await c.getByLabel('Name').fill(' ');
  await c.getByRole('button', { name: 'Save' }).click();
  await expect(c.getByRole('alert')).toHaveText('Enter a name.');
  expect(app.store.settings().printers[0]).toEqual(ZD);
});

test('default printer and removing', async ({ page, app }) => {
  await page.goto(app.url);
  await open(page);
  await card(page, 'GK420t').getByLabel('Default printer').check();
  await expect.poll(() => app.store.settings().defaultPrinterId).toBe('gk');
  await card(page, 'GK420t').getByRole('button', { name: 'Remove' }).click();
  await expect(card(page, 'GK420t')).toHaveCount(0);
  expect(app.store.settings()).toMatchObject({ defaultPrinterId: 'zd', printers: [{ id: 'zd' }] });
});

test('addresses for a phone and a QR code for the home network', async ({ page, app }) => {
  await page.goto(app.url);
  await open(page);
  await expect(dialog(page)).toContainText('http://10.0.0.5:4912');
  await expect(dialog(page)).toContainText('Wi-Fi');
  await expect(dialog(page).getByRole('img', { name: 'QR code for http://192.168.1.20:4912' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test('when changing the default printer fails, the button goes back', async ({ page, app }) => {
  await page.goto(app.url);
  await open(page);
  await page.route('**/api/default-printer', (route) => route.abort());
  await card(page, 'GK420t').getByLabel('Default printer').click();
  await expect(card(page, 'GK420t').getByRole('alert')).toContainText('No connection to the program');
  await expect(card(page, 'ZD420t').getByLabel('Default printer')).toBeChecked();
});
