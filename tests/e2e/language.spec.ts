import type { Page } from '@playwright/test';
import { LANGS, LANGUAGES, textsFor } from '../../src/core/i18n.ts';
import type { Lang } from '../../src/core/i18n.ts';
import { expect, test } from './server.ts';
import type { TestApp } from './server.ts';

const openSettings = async (page: Page, lang: Lang) => {
  await page.getByRole('button', { name: textsFor(lang).t('settings.title'), exact: true }).click();
  return page.getByRole('dialog');
};
const print = (page: Page, lang: Lang) => page.getByRole('button', { name: textsFor(lang).t('print.go'), exact: true }).click();
const images = (app: TestApp) => [...app.printer.received.join('').matchAll(/\^GFA,[^^]+/g)].map((m) => m[0]);

test.describe('browser in English', () => {
  test.use({ locale: 'en-GB' });

  test('starts in English and changes to the chosen language', async ({ page, app }) => {
    await page.goto(app.url);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page).toHaveTitle('Screw Labels');
    const dialog = await openSettings(page, 'en');
    await dialog.getByLabel('Program').selectOption('Deutsch');
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
    expect(app.store.settings().language).toBe('de');
    await print(page, 'de');
    await expect.poll(() => app.store.history()[0]?.lang).toBe('de');
  });

  test('a device without its own choice follows the program', async ({ page, app }) => {
    await app.useSettings({ language: 'sr' });
    await page.goto(app.url);
    await expect(page.locator('html')).toHaveAttribute('lang', 'sr');
    await (await openSettings(page, 'sr')).getByLabel('Program').selectOption('English');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await app.useSettings({ language: 'mk' });
    await page.reload();
    await expect(page.getByTestId('preview').locator('canvas')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });
});

test.describe('browser in Macedonian', () => {
  test.use({ locale: 'mk-MK' });

  test('labels can have a language of their own, and “Print again” keeps it', async ({ page, app }) => {
    const T = textsFor('mk');
    await page.goto(app.url);
    const dialog = await openSettings(page, 'mk');
    await dialog.getByLabel(T.t('settings.labelLanguage'), { exact: true }).selectOption('Deutsch');
    await expect.poll(() => app.store.settings().labelLanguage).toBe('de');
    await page.keyboard.press('Escape');
    await expect(page.locator('html')).toHaveAttribute('lang', 'mk');
    await print(page, 'mk');
    await expect.poll(() => images(app).length).toBe(1);
    await openSettings(page, 'mk');
    await dialog.getByLabel(T.t('settings.labelLanguage'), { exact: true }).selectOption({ label: T.t('settings.sameLanguage') });
    await expect.poll(() => app.store.settings().labelLanguage).toBeUndefined();
    await page.keyboard.press('Escape');
    await print(page, 'mk');
    await expect.poll(() => images(app).length).toBe(2);
    // The second in the list is the German one.
    await page.getByRole('button', { name: T.t('history.againItem', { name: 'M8×40' }) }).nth(1).click();
    await expect.poll(() => images(app).length).toBe(3);
    const [german, macedonian, again] = images(app);
    expect(macedonian).not.toBe(german);
    expect(again).toBe(german);
    await expect.poll(() => app.store.history().map((h) => h.lang)).toEqual(['de', 'mk', 'de']);
  });
});

/** Texts that are cut off, and a page that scrolls sideways. */
const cutOff = (page: Page) =>
  page.evaluate(() => {
    const bad: string[] = [];
    const inScroller = (e: Element | null): boolean => e !== null && (/auto|scroll/.test(getComputedStyle(e).overflowX) || inScroller(e.parentElement));
    if (document.documentElement.scrollWidth > innerWidth) bad.push(`page ${document.documentElement.scrollWidth} > ${innerWidth}`);
    for (const b of document.querySelectorAll<HTMLElement>('button, legend, label, h2')) {
      // 1 px wide: only for screen readers. Ellipsis: the summary in the steps on a phone, meant to be short.
      if (b.clientWidth <= 1 || [b, ...b.querySelectorAll('*')].some((x) => getComputedStyle(x).textOverflow === 'ellipsis')) continue;
      const box = b.getBoundingClientRect();
      if (b.scrollWidth > b.clientWidth + 1) bad.push(`cut: ${b.textContent}`);
      if (box.right > innerWidth + 1 && !inScroller(b)) bad.push(`outside: ${b.textContent}`);
    }
    return bad;
  });

for (const lang of LANGS)
  test(`the page fits in ${LANGUAGES[lang].name}`, async ({ page, app }) => {
    const T = textsFor(lang);
    await app.useSettings({ language: lang });
    await page.goto(app.url);
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    const steps = page.getByRole('group', { name: T.t('choose.steps') });
    const bad = new Set<string>();
    const look = async () => (await cutOff(page)).forEach((x) => bad.add(x));
    for (const name of Object.values(T.words.groups)) {
      if (await steps.isVisible()) await steps.getByRole('button').first().click();
      await page.getByRole('group', { name: T.t('choose.group'), exact: true }).getByRole('button', { name, exact: true }).click();
      await look();
      if (await steps.isVisible())
        for (const i of [1, 2]) {
          const step = steps.getByRole('button').nth(i);
          if ((await step.isVisible()) && (await step.isEnabled())) await step.click();
          await look();
        }
    }
    for (const tab of ['tab.draw', 'tab.real', 'tab.more'] as const) {
      await page.getByRole('button', { name: T.t(tab), exact: true }).click();
      await look();
    }
    const dialog = await openSettings(page, lang);
    await dialog.getByRole('button', { name: T.t('settings.add'), exact: true }).click();
    await look();
    expect([...bad]).toEqual([]);
  });

test.describe('the first time', () => {
  test.beforeEach(async ({ app }) => app.useSettings({ printers: [], defaultPrinterId: null }));

  for (const lang of ['mk', 'de'] as const)
    test(`first the language, then the printer: ${lang}`, async ({ page, app }) => {
      const T = textsFor(lang);
      await page.goto(app.url);
      await page.getByRole('dialog').getByRole('button', { name: T.words.name, exact: true }).click();
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      const card = page.getByRole('dialog', { name: T.t('settings.title') }).getByRole('group', { name: T.t('printer.new') });
      await card.getByLabel(T.t('printer.name')).fill('ZD');
      await card.getByLabel(T.t('printer.ip')).fill('127.0.0.1');
      await card.getByRole('button', { name: T.t('printer.save'), exact: true }).click();
      await expect.poll(() => app.store.settings()).toMatchObject({ language: lang, printers: [{ name: 'ZD' }] });
      await page.reload();
      await expect(page.getByTestId('preview').locator('canvas')).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    });

  test('it can be closed, and the page works without a printer', async ({ page, app }) => {
    await page.goto(app.url);
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByTestId('designation')).toHaveText('M8×40');
  });
});
