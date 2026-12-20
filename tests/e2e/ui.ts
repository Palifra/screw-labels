import type { Page } from '@playwright/test';

/** The same steps on every screen: on a phone the step with the choice is opened first. */
type Step = 'type' | 'size' | 'length';
const STEPS: Record<string, Step> = {
  Group: 'type',
  Type: 'type',
  Thread: 'size',
  Diameter: 'size',
  'Thread length': 'size',
  Point: 'size',
  'Key recess': 'size',
  Underside: 'size',
  Head: 'size',
  Length: 'length',
};

export async function show(page: Page, step: Step): Promise<void> {
  const nav = page.getByRole('group', { name: 'Steps' });
  if (!(await nav.isVisible())) return;
  await nav.getByRole('button').nth(['type', 'size', 'length'].indexOf(step)).click();
}

export const group = (page: Page, name: string) => page.getByRole('group', { name, exact: true });

/** Clicks a button in a group, for example pick(page, 'Thread', 'M8'). */
export async function pick(page: Page, name: string, button: string | RegExp): Promise<void> {
  await show(page, STEPS[name]!);
  await group(page, name).getByRole('button', { name: button, exact: typeof button === 'string' }).click();
}

/** Opens “Drawing”, “Lay on 1:1” or “Advanced” if it is not open yet. */
export async function open(page: Page, tab: 'Drawing' | 'Lay on 1:1' | 'Advanced'): Promise<void> {
  const button = group(page, 'Details').getByRole('button', { name: tab, exact: true });
  if ((await button.getAttribute('aria-pressed')) !== 'true') await button.click();
}

export async function ownLength(page: Page, text: string): Promise<void> {
  await show(page, 'length');
  await page.getByLabel('Own length').fill(text);
}

export const mark = (page: Page) => page.getByTestId('designation');
export const search = (page: Page) => page.getByRole('combobox', { name: 'Search' });
