import type { Page } from '@playwright/test';
import { expect, test } from './server.ts';
import { mark, open as openTab, pick, show } from './ui.ts';

const open = (page: Page) => openTab(page, 'Advanced');

test.beforeEach(async ({ page, app }) => {
  await page.goto(app.url);
  await expect(mark(page)).toHaveText('M8×40');
});

test('own length with a decimal comma', async ({ page }) => {
  await show(page, 'length');
  const own = page.getByLabel('Own length');
  await own.fill('42,5');
  await expect(mark(page)).toHaveText('M8×42.5');
  await own.fill('2');
  await expect(page.getByRole('alert')).toHaveText('Enter a length from 3 to 300 mm, in half millimetres.');
  await own.fill('abc');
  await expect(page.getByRole('alert')).toHaveText('Enter a length from 3 to 300 mm, in half millimetres.');
  await pick(page, 'Length', '50');
  await expect(mark(page)).toHaveText('M8×50');
  await expect(own).toHaveValue('');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('an empty own length goes back to the catalogue', async ({ page }) => {
  await show(page, 'length');
  await page.getByLabel('Own length').fill('43');
  await page.getByLabel('Own length').fill('');
  await expect(mark(page)).toHaveText('M8×45');
});

test('fine pitch, marked field and reset', async ({ page }) => {
  const pitch = page.getByLabel('Pitch', { exact: true });
  await expect(pitch).toBeHidden();
  await open(page);
  await expect(pitch).toHaveValue('1.25');
  await pitch.fill('1');
  await expect(mark(page)).toHaveText('M8×1×40');
  await expect(page.locator('.field[data-changed]')).toHaveCount(1);
  await page.getByLabel('Note').fill('for the door');
  await expect(page.locator('.field[data-changed]')).toHaveCount(2);
  await page.getByRole('button', { name: 'Reset to catalogue' }).click();
  await expect(mark(page)).toHaveText('M8×40');
  await expect(pitch).toHaveValue('1.25');
  await expect(page.getByLabel('Note')).toHaveValue('');
  await expect(page.locator('.field[data-changed]')).toHaveCount(0);
});

test('a new thread clears the advanced values, a new length does not', async ({ page }) => {
  await open(page);
  await page.getByLabel('Note').fill('for the door');
  await pick(page, 'Length', '50');
  await expect(page.getByLabel('Note')).toHaveValue('for the door');
  await pick(page, 'Thread', 'M6');
  await expect(page.getByLabel('Note')).toHaveValue('');
});

test('a wrong size explains the problem next to the field', async ({ page }) => {
  await open(page);
  await page.getByLabel('Head diameter').fill('7');
  await expect(page.getByRole('alert')).toHaveText('The head must be wider than the thread (8 mm).');
  await page.getByLabel('Head diameter').fill('x');
  await expect(page.getByRole('alert')).toHaveCount(1);
  await page.getByLabel('Head diameter').fill('14,5');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('the fields match the group', async ({ page }) => {
  await open(page);
  await expect(page.getByLabel('Hole', { exact: true })).toBeHidden();
  await expect(page.getByRole('combobox', { name: 'Thread', exact: true })).toBeVisible();
  await pick(page, 'Group', 'Washers');
  await expect(page.getByLabel('Hole', { exact: true })).toHaveValue('8.4');
  await expect(page.getByLabel('Outer diameter')).toHaveValue('16');
  await expect(page.getByRole('combobox', { name: 'Thread', exact: true })).toBeHidden();
  await expect(page.getByLabel('Pitch', { exact: true })).toBeHidden();
  await pick(page, 'Group', 'Nuts');
  await expect(page.getByLabel('Drive size')).toHaveValue('13');
  await expect(page.getByLabel('Drive type')).toBeHidden();
});

test('thread length: full and own', async ({ page }) => {
  await open(page);
  const mode = page.getByRole('combobox', { name: 'Thread', exact: true });
  await expect(mode.locator('option')).toHaveText(['Usual 28', 'Full thread', 'Own value']);
  await mode.selectOption('Own value');
  await page.getByLabel('Thread length, mm').fill('60');
  await expect(page.getByRole('alert')).toHaveText('The thread cannot be longer than the screw (40 mm).');
  await mode.selectOption('Full thread');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('a saved bit stays after a refresh', async ({ page, app }) => {
  const chipboard5 = async () => {
    await pick(page, 'Group', 'Wood');
    await pick(page, 'Diameter', '5');
  };
  await chipboard5();
  await open(page);
  const bit = page.getByLabel('Drive size');
  await expect(bit).toHaveValue('20');
  await bit.fill('25');
  await page.getByRole('button', { name: 'Save as default bit' }).click();
  await expect(page.getByRole('button', { name: 'Reset default bit' })).toBeVisible();
  expect(app.store.settings().driveDefaults).toEqual({ 'chipboard:5:TX': 25 });
  await page.reload();
  await expect(mark(page)).toHaveText('M8×40');
  await chipboard5();
  await open(page);
  await expect(bit).toHaveValue('25');
  await page.getByRole('button', { name: 'Reset default bit' }).click();
  await expect(bit).toHaveValue('20');
  expect(app.store.settings().driveDefaults).toEqual({});
});

test('clearing the drive size does not change the drive type', async ({ page }) => {
  await open(page);
  await page.getByLabel('Drive type').selectOption('Torx (TX)');
  const value = page.getByLabel('Drive size');
  await value.fill('');
  await expect(page.getByLabel('Drive type')).toHaveValue('TX');
  await expect(page.getByRole('alert')).toHaveText('The bit must be a whole number from 1 to 100.');
  await value.pressSequentially('10');
  await expect(page.getByLabel('Drive type')).toHaveValue('TX');
  await expect(value).toHaveValue('10');
});

test('an old page does not delete newer settings', async ({ page, app }) => {
  const { printers } = app.store.settings();
  await app.useSettings({ printers: [...printers, { ...printers[0]!, id: 'new', name: 'New' }] });
  await pick(page, 'Group', 'Wood');
  await pick(page, 'Diameter', '5');
  await open(page);
  await page.getByLabel('Drive size').fill('25');
  await page.getByRole('button', { name: 'Save as default bit' }).click();
  await expect(page.getByRole('button', { name: 'Reset default bit' })).toBeVisible();
  expect(app.store.settings().printers.map((p) => p.id)).toEqual(['zd', 'gk', 'new']);
});
