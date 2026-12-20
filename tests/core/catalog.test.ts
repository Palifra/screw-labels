import { expect, test } from 'vitest';
import { HEADLESS, hasLength } from '../../src/core/selection.ts';
import { CATALOG, GROUPS, findType } from '../../src/core/catalog.ts';

const EXPECTED_IDS = [
  'din912', 'din933', 'din931', 'din603', 'din975', 'din7991', 'iso7380', 'chipboard', 'washerhead', 'din571',
  'din7981', 'din7982', 'din7504k', 'din934', 'din985', 'din125', 'din9021',
  'din6921', 'din7985', 'din965', 'din913', 'din916', 'din6923', 'din1587', 'din315', 'din6334', 'din557', 'din127', 'din6798', 'din440',
  'din84', 'din963', 'din7984', 'din6912',
  'din580', 'din582', 'din444', 'din741',
  'plug', 'nailplug', 'frameplug', 'cavity', 'boltanchor', 'dropin', 'din471', 'din472', 'din94', 'din7', 'din1481',
];
const size = (id: string, d: number) => findType(id).sizes.find((s) => s.d === d)!;

test('known sizes from the standards', () => {
  expect(size('din912', 8)).toMatchObject({ head: 13, height: 8, pitch: 1.25, drives: [{ kind: 'hexIn', value: 6 }] });
  expect(size('din933', 10)).toMatchObject({ head: 17, drives: [{ kind: 'hexOut', value: 17 }] });
  expect(size('din931', 10)).toMatchObject({ head: 17, height: 6.4, pitch: 1.5, drives: [{ kind: 'hexOut', value: 17 }] });
  expect(size('din931', 6).lengths).toEqual([25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 80, 90, 100, 110, 120, 130, 140, 150]);
  expect(size('din934', 8)).toMatchObject({ head: 13, height: 6.5 });
  expect(size('din985', 8)).toMatchObject({ head: 13, height: 8 });
  expect(size('din125', 8)).toMatchObject({ head: 16, height: 1.6, hole: 8.4 });
  expect(size('din7504k', 5.5)).toMatchObject({ drives: [{ kind: 'hexOut', value: 8 }] });
});

test('every type from the list, each with a source and a material', () => {
  expect(CATALOG.map((t) => t.id).sort()).toEqual([...EXPECTED_IDS].sort());
  for (const t of CATALOG) {
    expect(t.sources.length, t.id).toBeGreaterThan(0);
    expect(t.materials.length, t.id).toBeGreaterThan(0);
    expect(t.materials.every((m) => m.length <= 12), t.id).toBe(true);
    expect(GROUPS.some((g) => g.id === t.group), t.id).toBe(true);
  }
});

test('an unknown type is an error', () => {
  expect(() => findType('din0')).toThrow('din0');
});

test.each(CATALOG.flatMap((t) => t.sizes.map((s) => [t.id, s.d] as const)))('possible sizes: %s %d', (id, d) => {
  const t = findType(id);
  const s = size(id, d);
  if (HEADLESS.has(t.shape)) expect(s.head).toBeGreaterThan(0);
  else {
    expect(s.height).toBeGreaterThan(0);
    expect(s.head).toBeGreaterThan(s.d);
  }
  expect(s.lengths).toEqual([...s.lengths].sort((a, b) => a - b));
  expect(s.lengths.length > 0).toBe(hasLength(t));
  expect(hasLength(t)).toBe(!['nut', 'wash'].includes(t.group) && !t.shape.startsWith('ring') && !['eyeBolt', 'eyeNut', 'ropeClip'].includes(t.shape));
  if (['screw', 'rod', 'nut'].includes(t.group)) expect(s.pitch).toBeGreaterThan(0);
  if (t.group === 'wash') expect(s.hole! > s.d && s.hole! < s.head).toBe(true);
  else if (['screw', 'wood', 'sheet'].includes(t.group) && t.shape !== 'carriage') expect(s.drives.length).toBeGreaterThan(0);
  // For wall plugs and anchors every length on offer has its own hole and thickness.
  for (const l of s.lengths) {
    if (s.depth) expect(s.depth[l], `${l}`).toBeGreaterThan(l * 0.85);
    if (typeof s.use === 'object') expect(s.use[l], `${l}`).toBeTruthy();
  }
});

test('partial thread has the same head sizes as full thread', () => {
  for (const s of findType('din931').sizes) {
    const { head, height, pitch, drives } = size('din933', s.d);
    expect(s).toMatchObject({ head, height, pitch, drives });
  }
});

const sizesOf = (id: string) => findType(id).sizes.map((s) => s.d);
const BIG = [14, 16, 18, 20, 22, 24, 27, 30];

test('sizes above M12', () => {
  for (const id of ['din912', 'din933', 'din931', 'din934', 'din985', 'din125', 'din975'])
    expect(sizesOf(id), id).toEqual([3, 4, 5, 6, 8, 10, 12, ...BIG]);
  expect(sizesOf('din9021').slice(7)).toEqual([14, 16, 18, 20, 24, 30]);
  expect(sizesOf('din7991').slice(7)).toEqual([14, 16, 20, 24]);

  expect(size('din933', 16)).toMatchObject({ head: 24, height: 10, pitch: 2, finePitches: [1.5] });
  expect(size('din933', 30)).toMatchObject({ head: 46, height: 18.7, pitch: 3.5 });
  expect(size('din912', 20)).toMatchObject({ head: 30, height: 20, drives: [{ kind: 'hexIn', value: 17 }] });
  expect(size('din7991', 16)).toMatchObject({ head: 30, height: 7.5, drives: [{ kind: 'hexIn', value: 10 }] });
  expect(size('din934', 16)).toMatchObject({ head: 24, height: 13 });
  expect(size('din985', 20)).toMatchObject({ head: 30, height: 20 });
  expect(size('din125', 16)).toMatchObject({ hole: 17, head: 30, height: 3 });
  expect(size('din9021', 20)).toMatchObject({ hole: 22, head: 60, height: 4 });
  expect(size('din931', 16).lengths.at(0)).toBe(45);
  expect(size('din931', 16).lengths.at(-1)).toBe(300);
});

test('carriage bolt DIN 603', () => {
  expect(sizesOf('din603')).toEqual([5, 6, 8, 10, 12, 16, 20]);
  expect(size('din603', 10)).toMatchObject({ head: 24, height: 5, neck: 6, pitch: 1.5, drives: [] });
  expect(size('din603', 8).lengths.at(0)).toBe(20);
  expect(size('din603', 8).lengths.at(-1)).toBe(150);
});

test('threaded rod DIN 975 comes in 1, 2 and 3 metres', () => {
  expect(size('din975', 10)).toMatchObject({ pitch: 1.5, lengths: [1000, 2000, 3000] });
});

test('more nuts, washers and screws', () => {
  expect(size('din6923', 8)).toMatchObject({ head: 13, height: 8, flange: 17.9 });
  expect(size('din1587', 10)).toMatchObject({ head: 16, height: 18 });
  expect(size('din6334', 12)).toMatchObject({ head: 19, height: 36 });
  expect(size('din557', 8)).toMatchObject({ head: 13, height: 6.5 });
  expect(size('din315', 6)).toMatchObject({ head: 31.5, height: 16, drives: [] });
  expect(size('din127', 8)).toMatchObject({ hole: 8.1, head: 14.8, height: 2 });
  expect(size('din6798', 8)).toMatchObject({ hole: 8.4, head: 15, height: 0.8 });
  expect(size('din440', 8)).toMatchObject({ hole: 9, head: 28, height: 3 });
  expect(size('din6921', 8)).toMatchObject({ head: 18, height: 8.1, drives: [{ kind: 'hexOut', value: 13 }] });
  expect(size('din7985', 5)).toMatchObject({ head: 10, height: 3.8, drives: [{ kind: 'PH', value: 2 }, { kind: 'PZ', value: 2 }] });
  expect(size('din965', 6)).toMatchObject({ head: 11, height: 3 });
  expect(size('din913', 8)).toMatchObject({ drives: [{ kind: 'hexIn', value: 4 }] });
});

test('wall plugs and anchors: drill, hole and screw', () => {
  expect(size('plug', 8)).toMatchObject({ drill: 8, use: '4.5-6', lengths: [40, 65], depth: { 40: 50, 65: 75 } });
  expect(size('nailplug', 8).use).toMatchObject({ 80: 'max:40' });
  expect(size('cavity', 5)).toMatchObject({ drill: 10, lengths: [37, 52] });
  expect(size('dropin', 10)).toMatchObject({ drill: 12, lengths: [25, 30, 40] });
  expect(size('boltanchor', 12).depth).toMatchObject({ 104: 95 });
});

test('circlips and pins', () => {
  expect(size('din471', 20)).toMatchObject({ height: 1.2, groove: 19 });
  expect(size('din472', 20)).toMatchObject({ height: 1, groove: 21 });
  expect(size('din94', 3.2).lengths).toContain(40);
  expect(size('din1481', 6).lengths.at(0)).toBe(10);
});

test('slotted screws and low head socket screws', () => {
  expect(size('din84', 5)).toMatchObject({ head: 8.5, height: 3.3, drives: [{ kind: 'SL', value: 1.2 }] });
  expect(size('din963', 4)).toMatchObject({ head: 7.5, height: 2.2, drives: [{ kind: 'SL', value: 1 }] });
  expect(size('din7984', 8)).toMatchObject({ head: 13, height: 5, drives: [{ kind: 'hexIn', value: 5 }] });
  expect(size('din6912', 8)).toMatchObject({ head: 13, height: 5, drives: [{ kind: 'hexIn', value: 6 }] });
  expect(size('din7984', 10).lengths.at(0)).toBe(16);
  expect(size('din84', 8).lengths.at(-1)).toBe(80);
});

test('eye bolts, eye nuts and rope clips', () => {
  expect(size('din580', 8)).toMatchObject({ height: 49, pitch: 1.25, eye: { outer: 36, inner: 20, collar: 20, thread: 13 } });
  expect(size('din582', 12)).toMatchObject({ height: 53, eye: { outer: 54, inner: 30 } });
  expect(size('din444', 10)).toMatchObject({ eye: { outer: 20, inner: 10 } });
  expect(size('din444', 10).lengths.at(0)).toBe(45);
  expect(size('din741', 5)).toMatchObject({ height: 24, clip: { thread: 5, spacing: 13, width: 23, depth: 10 } });
  expect(sizesOf('din741').slice(0, 5)).toEqual([3, 5, 6.5, 8, 10]);
});
