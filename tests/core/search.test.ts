import { expect, test } from 'vitest';
import { CATALOG } from '../../src/core/catalog.ts';
import { oftenUsed, search } from '../../src/core/search.ts';
import { DEFAULT_SELECTION, change } from '../../src/core/selection.ts';
import { EN, designation, resolve } from '../texts.ts';
import type { HistoryEntry } from '../../src/core/api.ts';
import type { Selection } from '../../src/core/types.ts';

const found = (query: string) => search(query).map((s) => `${s.type} ${designation(resolve(s))}`);
const first = (query: string) => found(query)[0];

// The search knows every language at once: Cyrillic, the same words in Latin letters, with and without accents.
test.each([
  ['m8x40 933', 'din933 M8×40'],
  ['M8×40 DIN 933', 'din933 M8×40'],
  ['933 m8 40', 'din933 M8×40'],
  ['din933 m8x40', 'din933 M8×40'],
  ['м8х40 имбус', 'din912 M8×40'],
  ['imbus 8 40', 'din912 M8×40'],
  ['имбус 8x40', 'din912 M8×40'],
  ['m8*40 931', 'din931 M8×40'],
  ['7985 m5x20', 'din7985 M5×20'],
  ['tipla 8', 'plug 8×40'],
  ['типла 8x65', 'plug 8×65'],
  ['ударна 8x80', 'nailplug 8×80'],
  ['navrtka m10', 'din934 M10'],
  ['matica 10', 'din934 M10'],
  ['podloška m8', 'din125 M8'],
  ['podloshka m8', 'din125 M8'],
  ['шајбна 8', 'din125 M8'],
  ['сегер 20', 'din471 Ø20'],
  ['ø20 472', 'din472 Ø20'],
  ['turban 10x80', 'din603 M10×80'],
  ['iverica 4,5x50', 'chipboard 4.5×50'],
  ['иверица 4.5 50', 'chipboard 4.5×50'],
  ['vreteno m10', 'din975 M10×1000'],
  ['анкер m10x93', 'boltanchor M10×93'],
  ['stega 8', 'din741 Ø8'],
  ['rascepka 3,2x40', 'din94 Ø3.2×40'],
])('%s', (query, expected) => {
  expect(first(query)).toBe(expected);
});

test('a standard is not mixed up with a size', () => {
  // 125 is both the standard of a washer and a possible length.
  expect(first('125 m8')).toBe('din125 M8');
  expect(found('m8x125').every((x) => x.includes('×125'))).toBe(true);
  // A rod of 933 mm is possible, but nobody means that when they type a standard.
  expect(found('m8 933')).toEqual(['din933 M8×40']);
});

test('fine pitch and own length', () => {
  expect(first('912 m10x1x40')).toBe('din912 M10×1×40');
  expect(first('912 m8x43')).toBe('din912 M8×43');
  expect(search('912 m8x43')[0]).toMatchObject({ length: 43, customLength: true });
  // An exact length from the catalogue comes before an own one.
  expect(search('m8x45')[0]!.customLength).toBe(false);
});

test('the material is recognised', () => {
  expect(search('m8x40 933 a2')[0]).toMatchObject({ type: 'din933', material: 'A2' });
  expect(search('m8x40 912 10.9')[0]).toMatchObject({ type: 'din912', material: '10.9' });
  expect(search('933 m8 crn')[0]).toMatchObject({ material: '8.8 bk' });
});

test('variants: serrated carriage bolt, slot and key guide', () => {
  expect(search('turban crst m8')).toEqual([]);
  expect(search('turban krst m8')[0]).toMatchObject({ type: 'din603', cross: true });
  expect(search('turban rez m8')[0]).toMatchObject({ type: 'din603', slot: true });
  expect(search('turban nazaben m8')[0]).toMatchObject({ type: 'din603', knurled: true });
  expect(first('vodilka m8')).toBe('din6912 M8×40');
});

test('an impossible size does not give a wrong label', () => {
  expect(found('m7')).toEqual([]);
  expect(found('933 m8x900')).toEqual([]);
  expect(found('nut m8x40')).toEqual([]);
  expect(found('something')).toEqual([]);
  expect(found('')).toEqual([]);
  expect(found('   ')).toEqual([]);
});

test('a size alone offers several types, each one once', () => {
  const list = search('m8');
  expect(list.length).toBeGreaterThan(5);
  expect(new Set(list.map((s) => s.type)).size).toBe(list.length);
  expect(list.every((s) => s.d === 8)).toBe(true);
});

test('the type that is printed more comes first', () => {
  expect(search('m8', { used: new Map([['din931', 5]]) })[0]!.type).toBe('din931');
});

test('every type is found by standard or name, without errors', () => {
  for (const t of CATALOG) {
    const s = t.sizes[0]!;
    const list = search(`${t.standard || EN.words.types[t.id]![1]} ${s.d}`, { limit: 50 });
    expect(list.map((x) => x.type), t.id).toContain(t.id);
    for (const x of list) expect(resolve(x).errors, `${t.id} ${x.type}`).toEqual([]);
  }
});

const entry = (p: Partial<Selection>, size: HistoryEntry['size'] = '50x25'): HistoryEntry => ({
  id: Math.random().toString(), at: '2026-12-20T08:00:00.000Z', selection: change(DEFAULT_SELECTION, p), size, qty: 1, printerName: 'x',
});

test('most used: by number of prints, then by newest, without doubles', () => {
  const list = oftenUsed([entry({ d: 5 }), entry({ d: 8 }), entry({ d: 10 }), entry({ d: 8 }), entry({ d: 10 }, '50x50')], 3);
  expect(list.map((x) => `${x.selection.d} ${x.size}`)).toEqual(['8 50x25', '5 50x25', '10 50x25']);
});

test('most used: a bad entry is skipped', () => {
  expect(oftenUsed([{ ...entry({}), size: undefined as never }, { ...entry({}), selection: { ...DEFAULT_SELECTION, type: 'missing' } }], 5)).toEqual([]);
});
