import { readFile } from 'node:fs/promises';
import { findType } from '../../src/core/catalog.ts';
import { DEFAULT_SELECTION, change } from '../../src/core/selection.ts';
import { EN } from '../texts.ts';
import { expect, test } from './server.ts';
import { group, mark, open, ownLength, pick, search, show } from './ui.ts';

test.beforeEach(async ({ page, app }) => {
  await page.goto(app.url);
  await expect(mark(page)).toHaveText('M8×40');
});

test('another group changes the sizes', async ({ page }) => {
  await pick(page, 'Group', 'Wood');
  await show(page, 'size');
  const sizes = page.getByRole('group', { name: 'Diameter' });
  await expect(sizes.getByRole('button', { name: '4.5', exact: true })).toBeVisible();
  await expect(sizes.getByRole('button', { name: 'M8', exact: true })).toHaveCount(0);
  await pick(page, 'Diameter', '4.5');
  await expect(mark(page)).toHaveText('4.5×80');
  await pick(page, 'Group', 'Nuts');
  await expect(page.getByRole('group', { name: 'Length' })).toBeHidden();
  await expect(mark(page)).toHaveText(/^M\d+$/);
});

test('material and drive come from the chosen type', async ({ page }) => {
  const options = (label: string) => page.getByLabel(label, { exact: true }).locator('option');
  await expect(options('Material')).toHaveText(findType('din912').materials.map((m) => EN.material(m)));
  await expect(page.getByLabel('Drive', { exact: true })).toBeHidden();
  await pick(page, 'Group', 'Sheet metal');
  await expect(options('Material')).toHaveText(findType('din7981').materials.map((m) => EN.material(m)));
  await expect(options('Drive')).toHaveText(['Cross (PH)', 'Torx (TX)']);
});

test('dragging stops only at lengths from the catalogue', async ({ page }) => {
  await open(page, 'Drawing');
  const grip = page.getByRole('slider', { name: 'Length' });
  // On a phone “Print” covers the bottom, so the grip must be higher up.
  await grip.evaluate((g) => g.scrollIntoView({ block: 'center' }));
  const box = (await grip.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width / 2, y);
  await page.mouse.down();
  const allowed = findType('din912').sizes.find((s) => s.d === 8)!.lengths;
  const seen = new Set<number>();
  for (let i = 1; i <= 12; i++) {
    await page.mouse.move(box.x + box.width / 2 - i * 8, y);
    seen.add(Number((await mark(page).textContent())!.split('×')[1]));
  }
  await page.mouse.up();
  expect(seen.size).toBeGreaterThan(1);
  for (const length of seen) expect(allowed).toContain(length);
});

test('the length can be changed with the keyboard too', async ({ page }) => {
  await open(page, 'Drawing');
  const grip = page.getByRole('slider', { name: 'Length' });
  await grip.focus();
  await page.keyboard.press('ArrowRight');
  await expect(mark(page)).toHaveText('M8×45');
  await expect(grip).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(mark(page)).toHaveText('M8×35');
  await expect(grip).toHaveAttribute('aria-valuetext', '35 mm');
});

test('the focus stays on the chosen button', async ({ page }, info) => {
  await show(page, 'size');
  const m10 = page.getByRole('group', { name: 'Thread' }).getByRole('button', { name: 'M10', exact: true });
  await m10.focus();
  await page.keyboard.press('Enter');
  await expect(mark(page)).toHaveText('M10×40');
  // A phone moves on to the next step, so the focus goes to the button of that step.
  if (info.project.name === 'phone') await expect(group(page, 'Steps').getByRole('button', { name: /^40/ })).toBeFocused();
  else await expect(m10).toBeFocused();
});

test('the page does not scroll sideways, and the buttons are large enough', async ({ page }) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  const small = await page.getByRole('button').evaluateAll((all) =>
    all.filter((b) => b.checkVisibility() && b.getBoundingClientRect().height < 44).map((b) => b.textContent),
  );
  expect(small).toEqual([]);
});

test('full and partial thread on a hex head', async ({ page }) => {
  const thread = page.getByRole('group', { name: 'Thread length' });
  const full = thread.getByRole('button', { name: 'Full thread, DIN 933' });
  const partial = thread.getByRole('button', { name: 'Partial thread, DIN 931' });
  const hex = page.getByRole('button', { name: 'Hex head, DIN 933 / 931' });
  await expect(thread).toHaveCount(0);

  await hex.click();
  await show(page, 'size');
  await expect(full).toHaveAttribute('aria-pressed', 'true');
  await open(page, 'Advanced');
  await page.getByLabel('Note').fill('SHELF 3');

  await partial.focus();
  await page.keyboard.press('Enter');
  await expect(partial).toHaveAttribute('aria-pressed', 'true');
  await expect(partial).toBeFocused();
  await expect(mark(page)).toHaveText('M8×40');
  await expect(page.getByLabel('Standard', { exact: true })).toHaveValue('DIN 931');
  await expect(page.getByLabel('Note')).toHaveValue('SHELF 3');
  await expect(page.getByRole('combobox', { name: 'Thread', exact: true }).locator('option')).toHaveText(['Usual 22', 'Own value']);

  // Choosing the same type again does not set the thread back to full.
  await show(page, 'type');
  await expect(hex).toHaveAttribute('aria-pressed', 'true');
  await hex.click();
  await show(page, 'size');
  await expect(partial).toHaveAttribute('aria-pressed', 'true');

  await pick(page, 'Group', 'Wood');
  await expect(thread).toHaveCount(0);
});

test('the text for the thread is not cut off', async ({ page }) => {
  await open(page, 'Advanced');
  await pick(page, 'Length', '150');
  const spare = await page.getByRole('combobox', { name: 'Thread', exact: true }).evaluate((select: HTMLSelectElement) => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    const style = getComputedStyle(select);
    ctx.font = style.font;
    const widest = Math.max(...[...select.options].map((o) => ctx.measureText(o.text).width));
    const arrow = 24;
    return select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - arrow - widest;
  });
  expect(spare).toBeGreaterThanOrEqual(0);
});

test('carriage bolt and threaded rod', async ({ page }) => {
  await pick(page, 'Type', 'Carriage bolt, DIN 603');
  await pick(page, 'Thread', 'M16');
  await pick(page, 'Length', '120');
  await expect(mark(page)).toHaveText('M16×120');
  await open(page, 'Advanced');
  await expect(page.getByLabel('Drive size')).toBeHidden();

  await pick(page, 'Group', 'Rods');
  await expect(mark(page)).toHaveText('M16×1000');
  await expect(page.getByLabel('Head height')).toBeHidden();
  await expect(page.getByLabel('Head diameter')).toBeHidden();
  await expect(page.getByRole('combobox', { name: 'Thread', exact: true })).toBeHidden();
  await open(page, 'Drawing');
  await expect(page.getByText('Shortened view, sizes in mm')).toBeVisible();
  await ownLength(page, '450');
  await expect(mark(page)).toHaveText('M16×450');
  await expect(page.getByRole('slider', { name: 'Length' })).toHaveCount(0);
  await pick(page, 'Length', '3000');
  await expect(mark(page)).toHaveText('M16×3000');
  await open(page, 'Lay on 1:1');
  await group(page, 'Natural size').getByRole('button', { name: 'M30', exact: true }).click();
  await expect(mark(page)).toHaveText('M30×3000');
  await expect(page.getByTestId('ruler')).toHaveCount(0);

  await pick(page, 'Group', 'Metric');
  await expect(mark(page)).toHaveText('M30×45');
});

test('carriage bolt with a serrated underside and a slot', async ({ page }) => {
  const neck = page.getByRole('group', { name: 'Underside' });
  const head = page.getByRole('group', { name: 'Head' });
  await expect(neck).toHaveCount(0);
  await pick(page, 'Type', 'Carriage bolt, DIN 603');
  await show(page, 'size');
  await expect(neck.getByRole('button', { name: 'Square neck' })).toHaveAttribute('aria-pressed', 'true');
  await expect(head.getByRole('button', { name: 'Plain' })).toHaveAttribute('aria-pressed', 'true');

  const knurled = neck.getByRole('button', { name: 'Serrated' });
  await knurled.focus();
  await page.keyboard.press('Enter');
  await expect(knurled).toHaveAttribute('aria-pressed', 'true');
  await expect(knurled).toBeFocused();
  await head.getByRole('button', { name: 'Slot' }).click();
  await pick(page, 'Thread', 'M10');
  await show(page, 'size');
  await expect(knurled).toHaveAttribute('aria-pressed', 'true');
  await expect(head.getByRole('button', { name: 'Slot' })).toHaveAttribute('aria-pressed', 'true');

  await open(page, 'Advanced');
  const standard = page.getByLabel('Standard', { exact: true });
  await expect(standard).toHaveValue('');
  await standard.fill('DIN 603');
  await standard.blur();
  await expect(standard).toHaveValue('DIN 603');

  await page.getByRole('button', { name: 'Print', exact: true }).click();
  await expect(page.getByTestId('notice')).toHaveText(/^Printed: M10×40/);
  await expect(page.locator('.history')).toContainText('Carriage bolt, slot, serrated');

  await pick(page, 'Type', 'Socket head, DIN 912');
  await show(page, 'size');
  await expect(neck).toHaveCount(0);
  await expect(head).toHaveCount(0);
});

test('the extra buttons do not stick out of the column', async ({ page }) => {
  const outside = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.types button, .variants button, .values button')]
        .filter((b) => (b as HTMLElement).checkVisibility())
        .filter((b) => b.getBoundingClientRect().right > b.closest('.step')!.getBoundingClientRect().right + 0.5 || b.scrollWidth > b.clientWidth)
        .map((b) => b.textContent),
    );
  for (const name of ['Eyes and rope', 'Wall plugs', 'Rings and pins', 'Nuts', 'Washers', 'Metric']) {
    await pick(page, 'Group', name);
    expect(await outside()).toEqual([]);
    await show(page, 'size');
    expect(await outside()).toEqual([]);
  }
  for (const type of [/^Hex head/, /^Carriage/, /^Set screw/]) {
    await pick(page, 'Type', type);
    await show(page, 'size');
    expect(await outside()).toEqual([]);
  }
});

test('carriage bolt with a cross', async ({ page }) => {
  const head = page.getByRole('group', { name: 'Head' });
  const cross = head.getByRole('button', { name: 'Cross' });
  await pick(page, 'Type', /^Carriage/);
  await show(page, 'size');
  await cross.click();
  await expect(cross).toHaveAttribute('aria-pressed', 'true');
  await open(page, 'Advanced');
  const bit = page.getByLabel('Drive size');
  await expect(bit).toHaveValue('4');
  await expect(group(page, 'Details').getByRole('button', { name: 'Advanced' })).not.toHaveAttribute('data-changed');

  // Another bit can be saved as the default.
  await bit.fill('3');
  await page.getByRole('button', { name: 'Save as default bit' }).click();
  await expect(page.getByRole('button', { name: 'Reset default bit' })).toBeVisible();
  await expect(bit).toHaveValue('3');

  await page.getByRole('button', { name: 'Print', exact: true }).click();
  await expect(page.getByTestId('notice')).toHaveText(/^Printed: M8×40/);

  await pick(page, 'Thread', 'M12');
  await show(page, 'size');
  await expect(cross).toHaveCount(0);
  await expect(head.getByRole('button', { name: 'Plain' })).toHaveAttribute('aria-pressed', 'true');
  await expect(bit).toBeHidden();
});

test('wall plug with drill, screw and hole', async ({ page }) => {
  await pick(page, 'Group', 'Wall plugs');
  await expect(mark(page)).toHaveText('8×40');
  await open(page, 'Advanced');
  await expect(page.getByLabel('Hole depth')).toHaveValue('50');
  await expect(page.getByLabel('Screw', { exact: true })).toHaveValue('4.5-6');
  for (const hidden of ['Head height', 'Head diameter', 'Drive size', 'Pitch', 'Standard', 'Material'])
    await expect(page.getByLabel(hidden, { exact: true })).toBeHidden();
  await page.getByLabel('Manufacturer').fill('fischer');
  await page.getByRole('button', { name: 'Print', exact: true }).click();
  await expect(page.getByTestId('notice')).toHaveText(/^Printed: 8×40/);
  await expect(page.locator('.history')).toContainText('Wall plug, fischer');

  await pick(page, 'Type', 'Wedge anchor');
  await show(page, 'size');
  await expect(page.getByRole('group', { name: 'Thread' }).getByRole('button', { name: 'M8', exact: true })).toBeVisible();
  await expect(page.getByLabel('Max. thickness')).toHaveValue(/^max /);
});

test('rings, pins and set screw', async ({ page }) => {
  await pick(page, 'Group', 'Rings and pins');
  await expect(mark(page)).toHaveText(/^Ø\d+$/);
  await expect(page.getByRole('group', { name: 'Length' })).toBeHidden();
  await pick(page, 'Type', 'Split pin, DIN 94');
  await expect(mark(page)).toHaveText(/^Ø[\d.]+×\d+$/);
  await pick(page, 'Group', 'Metric');
  await pick(page, 'Type', 'Set screw, DIN 913 / 916');
  await show(page, 'size');
  const tip = page.getByRole('group', { name: 'Point' });
  await tip.getByRole('button', { name: 'Cup point, DIN 916' }).click();
  await expect(tip.getByRole('button', { name: 'Cup point, DIN 916' })).toHaveAttribute('aria-pressed', 'true');
});

test('a long list of sizes does not stretch the page', async ({ page }) => {
  await pick(page, 'Group', 'Rings and pins');
  await show(page, 'size');
  const sizes = page.getByRole('group', { name: 'Diameter' });
  await expect(sizes.getByRole('button')).toHaveCount(32);
  expect((await sizes.boundingBox())!.height).toBeLessThan(420);
});

test('slotted screw and low head socket screw', async ({ page }) => {
  await pick(page, 'Type', 'Cheese head, slot, DIN 84');
  await open(page, 'Advanced');
  await expect(page.getByLabel('Slot width')).toHaveValue('2');
  await pick(page, 'Type', 'Low head socket, DIN 7984 / 6912');
  await expect(page.getByLabel('Drive size')).toHaveValue('5');
  await pick(page, 'Key recess', 'With key guide, DIN 6912');
  await expect(page.getByLabel('Drive size')).toHaveValue('6');
  await page.getByRole('button', { name: 'Print', exact: true }).click();
  await expect(page.getByTestId('notice')).toHaveText(/^Printed: M8×40/);
});

test('“Print” is on the screen also when the list of types is long', async ({ page }) => {
  const go = page.getByRole('button', { name: 'Print', exact: true });
  await expect(go).toBeInViewport({ ratio: 0.9 });
  await pick(page, 'Type', /^Low head socket/);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(go).toBeInViewport({ ratio: 0.9 });
  // The message must not cover the button.
  await go.click();
  const notice = page.getByTestId('notice');
  await expect(notice).toHaveText(/^Printed/);
  const [a, b] = [(await notice.boundingBox())!, (await go.boundingBox())!];
  expect(a.y + a.height <= b.y || a.y >= b.y + b.height).toBe(true);
});

test('eyes and rope clips', async ({ page }) => {
  await pick(page, 'Group', 'Eyes and rope');
  await expect(mark(page)).toHaveText('M8');
  await open(page, 'Advanced');
  for (const hidden of ['Head height', 'Head diameter', 'Drive size', 'Thickness'])
    await expect(page.getByLabel(hidden, { exact: true })).toBeHidden();
  await pick(page, 'Type', 'Rope clip, DIN 741');
  await expect(mark(page)).toHaveText('Ø8');
  await open(page, 'Lay on 1:1');
  await expect(page.getByRole('group', { name: 'Natural size' }).getByRole('button', { name: 'Ø6.5' })).toBeVisible();
});

test('the drawing is downloaded as DXF', async ({ page }) => {
  // Edge scans every downloaded file, and that takes time when the computer is busy.
  test.setTimeout(60_000);
  await open(page, 'Drawing');
  const save = page.getByRole('button', { name: 'Download DXF' });
  const [download] = await Promise.all([page.waitForEvent('download'), save.click()]);
  expect(download.suggestedFilename()).toBe('M8x40_DIN912.dxf');
  const text = await readFile((await download.path())!, 'utf8');
  expect(text).toContain('AC1009');
  expect(text.trimEnd().endsWith('EOF')).toBe(true);
  // With a wrong size the previous drawing would be downloaded.
  await ownLength(page, '2');
  await expect(save).toBeDisabled();
});

test('type and size fit without scrolling', async ({ page }) => {
  for (const step of ['type', 'size', 'length'] as const) {
    await show(page, step);
    const below = await page.evaluate(() => {
      const dock = document.querySelector('.dock')!.getBoundingClientRect();
      const limit = innerWidth < 900 ? dock.top : innerHeight;
      return [...document.querySelectorAll('.types button, .values button')]
        .filter((b) => (b as HTMLElement).checkVisibility() && b.getBoundingClientRect().bottom > limit)
        .map((b) => b.textContent);
    });
    expect(below, step).toEqual([]);
  }
});

test('after a choice the phone goes to the next step by itself', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone');
  const steps = group(page, 'Steps');
  const on = (name: RegExp) => expect(steps.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true');
  await pick(page, 'Type', 'Hex head, DIN 933 / 931');
  await on(/^M8/);
  await group(page, 'Thread').getByRole('button', { name: 'M10', exact: true }).click();
  await on(/^40/);
  await group(page, 'Length').getByRole('button', { name: '60', exact: true }).click();
  await expect(mark(page)).toHaveText('M10×60');
  // A nut has no length, so it has no such step either.
  await pick(page, 'Group', 'Nuts');
  await expect(steps.getByRole('button')).toHaveCount(2);
});

test('search: the first Enter chooses, the second prints', async ({ page, app }) => {
  await search(page).fill('m10x60 933');
  await expect(page.getByRole('listbox', { name: 'Results' }).getByRole('option')).toHaveCount(1);
  await search(page).press('Enter');
  await expect(mark(page)).toHaveText('M10×60');
  await expect(page.getByRole('listbox')).toBeHidden();
  expect(app.store.history()).toHaveLength(0);
  await search(page).press('Enter');
  await expect(page.getByTestId('notice')).toHaveText('Printed: M10×60');
  expect(app.store.history()[0]!.selection).toMatchObject({ type: 'din933', d: 10, length: 60 });
});

test('search: arrows, tap, Cyrillic and nothing found', async ({ page, app }) => {
  const box = search(page);
  await box.fill('имбус 8');
  const options = page.getByRole('listbox', { name: 'Results' }).getByRole('option');
  await expect(options.first()).toHaveAttribute('aria-selected', 'true');
  await box.press('ArrowDown');
  await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
  await options.first().click();
  await expect(mark(page)).toHaveText('M8×40');
  await box.fill('something that is missing');
  await expect(page.getByText('No such part.')).toBeVisible();
  await box.press('Enter');
  await box.press('Enter');
  expect(app.store.history()).toHaveLength(0);
  await box.press('Escape');
  await expect(page.getByText('No such part.')).toBeHidden();
});

test('search: Enter does not print if the selection has changed in the meantime', async ({ page, app }) => {
  await search(page).fill('m10x60 933');
  await search(page).press('Enter');
  await pick(page, 'Length', '80');
  await search(page).press('Enter');
  await page.waitForTimeout(200);
  expect(app.store.history()).toHaveLength(0);
  await expect(mark(page)).toHaveText('M10×80');
});

test('most used: the labels printed most are one tap away', async ({ page, app }) => {
  await expect(group(page, 'Most used')).toHaveText('The labels you print most will be here.');
  const save = (p: object) => app.store.addHistory({ selection: change(DEFAULT_SELECTION, p), size: '50x25', qty: 1, printerName: 'ZD420t' });
  await save({ type: 'din934', d: 10 });
  await save({ type: 'plug', d: 8, length: 40 });
  await save({ type: 'plug', d: 8, length: 40 });
  await save({ type: 'din933', d: 6, length: 20 });
  await page.reload();
  const often = group(page, 'Most used').getByRole('button');
  await expect(often).toHaveText(['8×40Wall plug', 'M6×20Hex bolt, full thread', 'M10Hex nut']);
  await often.nth(1).click();
  await expect(mark(page)).toHaveText('M6×20');
});

test('buttons for the number of labels', async ({ page }) => {
  const qty = page.getByLabel('Number of labels');
  await page.getByRole('button', { name: 'One less' }).click();
  await expect(qty).toHaveValue('1');
  await page.getByRole('button', { name: 'One more' }).click();
  await page.getByRole('button', { name: 'One more' }).click();
  await expect(qty).toHaveValue('3');
  await page.getByRole('button', { name: 'Print', exact: true }).click();
  await expect(page.getByTestId('notice')).toHaveText('Printed: M8×40, 3 labels');
});

for (const [name, width, height] of [['tablet upright', 820, 1180], ['tablet on its side', 1180, 820], ['phone on its side', 844, 390], ['small phone', 360, 640]] as const)
  test(`layout: ${name}`, async ({ page }, info) => {
    test.skip(info.project.name === 'phone');
    await page.setViewportSize({ width, height });
    await page.reload();
    await expect(page.getByTestId('preview').locator('canvas')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await expect(page.getByRole('button', { name: 'Print', exact: true })).toBeInViewport({ ratio: 1 });
    await pick(page, 'Type', 'Hex head, DIN 933 / 931');
    await pick(page, 'Thread', 'M10');
    await pick(page, 'Length', '60');
    await expect(mark(page)).toHaveText('M10×60');
    await expect(page.getByRole('button', { name: 'Print', exact: true })).toBeInViewport({ ratio: 1 });
  });

test('the message does not move “Print”', async ({ page }) => {
  const go = page.getByRole('button', { name: 'Print', exact: true });
  const before = (await go.boundingBox())!;
  await go.click();
  await expect(page.getByTestId('notice')).toHaveText('Printed: M8×40');
  const after = (await go.boundingBox())!;
  expect(Math.abs(after.y - before.y)).toBeLessThan(2);
});
