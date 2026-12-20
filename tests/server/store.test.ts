import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { DEFAULT_SELECTION } from '../../src/core/selection.ts';
import { Store } from '../../src/server/store.ts';

let dir = '';
beforeEach(async () => void (dir = await mkdtemp(join(tmpdir(), 'store-'))));
afterEach(() => rm(dir, { recursive: true, force: true }));

const entry = { selection: DEFAULT_SELECTION, size: '50x25' as const, qty: 1, printerName: 'ZD420t' };

test('empty at the start, also when the folder does not exist', async () => {
  const s = await Store.open(join(dir, 'нова', 'папка')); // a folder name that is not ASCII
  expect(s.history()).toEqual([]);
  expect(s.settings()).toEqual({ printers: [], defaultPrinterId: null, driveDefaults: {} });
});

test('settings are kept', async () => {
  const s = await Store.open(dir);
  await s.saveSettings({ ...s.settings(), driveDefaults: { 'chipboard:5:TX': 25 } });
  expect((await Store.open(dir)).settings().driveDefaults).toEqual({ 'chipboard:5:TX': 25 });
});

test('keeps at most 100, the newest first', async () => {
  const s = await Store.open(dir);
  for (let i = 1; i <= 105; i++) await s.addHistory({ ...entry, printerName: `p${i}` });
  const again = await Store.open(dir);
  expect(again.history()).toHaveLength(100);
  expect(again.history()[0]!.printerName).toBe('p105');
  expect(new Set(again.history().map((e) => e.id)).size).toBe(100);
});

test.each(['{"broken', '{"a":1}', 'null'])('a damaged history %s does not stop the program', async (content) => {
  await writeFile(join(dir, 'history.json'), content);
  const s = await Store.open(dir);
  expect(s.history()).toEqual([]);
  const saved = (await readdir(dir)).find((f) => f.startsWith('history.bad-'));
  expect(await readFile(join(dir, saved!), 'utf8')).toBe(content);
  await s.addHistory(entry);
  expect((await Store.open(dir)).history()).toHaveLength(1);
});

test('damaged settings go back to the defaults', async () => {
  await writeFile(join(dir, 'settings.json'), '[]');
  expect((await Store.open(dir)).settings().printers).toEqual([]);
  expect((await readdir(dir)).some((f) => f.startsWith('settings.bad-'))).toBe(true);
});

test('writes at the same time do not lose data', async () => {
  const s = await Store.open(dir);
  await Promise.all(Array.from({ length: 20 }, () => s.addHistory(entry)));
  expect((await Store.open(dir)).history()).toHaveLength(20);
  expect(await readdir(dir)).toEqual(['history.json']);
});

test('changing a returned value does not change the data', async () => {
  const s = await Store.open(dir);
  s.settings().driveDefaults['x'] = 1;
  expect(s.settings().driveDefaults).toEqual({});
});
