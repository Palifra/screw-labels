import { expect, test } from 'vitest';
import { CATALOG } from '../../src/core/catalog.ts';
import { buildPart } from '../../src/core/geometry.ts';
import { LABEL_SIZES, textWidth } from '../../src/core/label.ts';
import { designation, resolve, renderLabel } from '../texts.ts';
import type { LabelSize, PlacedText } from '../../src/core/label.ts';
import { DEFAULT_SELECTION, change } from '../../src/core/selection.ts';
import type { Selection } from '../../src/core/types.ts';

const SIZES = Object.keys(LABEL_SIZES) as LabelSize[];
const sel = (p: Partial<Selection> = {}) => change(DEFAULT_SELECTION, p);
const label = (p: Partial<Selection>, s: LabelSize) => renderLabel(resolve(sel(p)), s);
const texts = (p: Partial<Selection>, s: LabelSize) => label(p, s).texts.map((t) => t.text);
const span = (t: PlacedText) => {
  const x = t.anchor === 'start' ? t.x : t.anchor === 'end' ? t.x - t.width : t.x - t.width / 2;
  return [x, x + t.width] as const;
};

function* everySelection(): Generator<Selection> {
  for (const t of CATALOG)
    for (const s of t.sizes)
      for (const drive of s.drives.length ? s.drives : [null])
        for (const length of s.lengths.length ? s.lengths : [null])
          yield sel({ type: t.id, d: s.d, ...(length === null ? {} : { length }), driveKind: drive?.kind ?? null });
  for (const s of CATALOG.find((t) => t.id === 'din603')!.sizes)
    for (const extra of [{ knurled: true }, { slot: true }, { knurled: true, slot: true }, { cross: true }, { knurled: true, cross: true }] as const)
      for (const length of s.lengths) yield sel({ type: 'din603', d: s.d, length, ...extra });
  const notes = { note: 'РЕЗЕРВНИ ЗА МАШИНА БОШ 2' }; // a real note of 24 wide Cyrillic letters
  for (const t of CATALOG) for (const s of t.sizes) yield sel({ type: t.id, d: s.d, ...(s.lengths.length ? { length: s.lengths[0]! } : {}), overrides: notes });
  const wide = { note: 'Ш'.repeat(24), material: 'Ш'.repeat(12), standard: 'Ш'.repeat(12) }; // Ш is a very wide letter
  for (const t of CATALOG) {
    const s = t.sizes.at(-1)!;
    const custom = s.lengths.length ? { length: 299.5, customLength: true } : {};
    yield sel({ type: t.id, d: s.d, ...custom, overrides: { ...wide, ...(s.pitch ? { pitch: 1.25 } : {}) } });
  }
}

test('the text stays inside every label', () => {
  const outside: string[] = [];
  for (const s of everySelection())
    for (const size of SIZES) {
      const r = resolve(s);
      const l = renderLabel(r, size);
      const name = `${s.type} ${designation(r)} ${size}`;
      for (const t of l.texts) {
        const [from, to] = span(t);
        const natural = textWidth(t.text, t.size, t.weight) + 1e-6;
        if (from < 1 || to > l.w - 1 || t.y > l.h - 1 || t.size < 2.2 || t.width > natural) outside.push(`${name}: ${t.text}`);
      }
      if (/NaN|undefined|Infinity/.test(l.svg)) outside.push(name);
    }
  expect(outside).toEqual([]);
});

test('texts in the same row do not overlap', () => {
  const overlaps: string[] = [];
  for (const s of everySelection())
    for (const size of SIZES) {
      const { texts: all } = renderLabel(resolve(s), size);
      for (const a of all)
        for (const b of all) {
          if (a === b || span(a)[0] > span(b)[0]) continue;
          const sameRow = a.y - a.size * 0.7 < b.y && b.y - b.size * 0.7 < a.y;
          if (sameRow && span(a)[1] > span(b)[0]) overlaps.push(`${s.type} ${s.d}×${s.length} ${size}: ${a.text} | ${b.text}`);
        }
    }
  expect(overlaps).toEqual([]);
});

test('content', () => {
  expect(texts({}, '50x25')).toEqual(expect.arrayContaining(['Socket head screw', 'DIN 912', 'M8×40', '6 mm', '8.8 zinc']));
  expect(texts({}, '50x50')).toEqual(expect.arrayContaining(['Key', 'Material', 'Pitch', '1.25']));
  expect(texts({ type: 'chipboard', d: 5 }, '50x50')).toEqual(expect.arrayContaining(['TX20', 'Head', 'Ø9.7']));
  expect(texts({ type: 'din125' }, '50x50')).toEqual(expect.arrayContaining(['Outer', '16', 'Hole', '8.4']));
  expect(texts({ type: 'din125' }, '50x25')).toContain('Ø16');
});

test('a note takes the place of the silhouette, a long one goes in two rows', () => {
  expect(texts({ overrides: { note: 'for the door' } }, '50x25')).toContain('for the door');
  expect(texts({ overrides: { note: 'for the door' } }, '50x50')).toContain('for the door');
  const long = texts({ overrides: { note: 'ШШШШШШШШШШШ ШШШШШШШШШШШШ' } }, '50x25');
  expect(long).toEqual(expect.arrayContaining(['ШШШШШШШШШШШ', 'ШШШШШШШШШШШШ']));
});

test('the 1:1 mark is there only when the silhouette is in natural size', () => {
  expect(label({}, '50x50').trueScale).toBe(false); // M8×40 with its head is 48 mm, and there is room for 46
  expect(texts({}, '50x50')).not.toContain('1:1');
  expect(label({ length: 30 }, '50x50').trueScale).toBe(true);
  expect(texts({ length: 30 }, '50x50')).toContain('1:1');
  expect(label({ length: 30 }, '50x25').trueScale).toBe(false);
});

test('text from the user does not get into the SVG', () => {
  const l = label({ overrides: { note: '<b>&"' } }, '50x50');
  expect(l.texts.map((t) => t.text)).toContain('<b>&"');
  expect(l.svg).not.toContain('<b>');
});

test('label for a threaded rod: pitch, no head and no key', () => {
  const rod = { type: 'din975', d: 10, length: 1000 };
  expect(texts(rod, '50x25')).toEqual(expect.arrayContaining(['Threaded rod', 'DIN 975', 'M10×1000', 'P 1.5']));
  const large = texts(rod, '50x50');
  expect(large).toEqual(expect.arrayContaining(['Pitch', '1.5', 'Thread', 'full']));
  expect(large).not.toContain('Head');
});

test('label for a carriage bolt gives the head', () => {
  expect(texts({ type: 'din603', d: 10, length: 80 }, '50x25')).toContain('Ø24');
  const large = texts({ type: 'din603', d: 10, length: 80 }, '50x50');
  expect(large).toEqual(expect.arrayContaining(['Head', 'Ø24', 'Pitch', '1.5']));
  expect(large).not.toContain('Outer');
});

test('carriage bolt with a cross: the bit is on the label', () => {
  const cross = { type: 'din603', d: 6, length: 40, cross: true } as const;
  expect(texts(cross, '50x25')).toEqual(expect.arrayContaining(['Carriage bolt, cross', 'PH3']));
  expect(texts(cross, '50x50')).toEqual(expect.arrayContaining(['Key', 'PH3']));
});

test('label for a wall plug: drill, screw and hole', () => {
  const plug = { type: 'plug', d: 8, length: 40 };
  expect(texts(plug, '50x25')).toEqual(['Wall plug', 'screw 4.5-6', '8×40', 'drill 8', 'depth 50']);
  expect(texts(plug, '50x50')).toEqual(expect.arrayContaining(['Drill', '8', 'Screw', '4.5-6', 'Depth', '50']));
  expect(texts({ ...plug, overrides: { standard: 'fischer' } }, '50x25')).toContain('Wall plug fischer');
  // When the hole is not known, the box gives the material.
  expect(texts({ ...plug, length: 45, customLength: true }, '50x25')).toContain('nylon');
});

test('label for anchors, rings and pins', () => {
  expect(texts({ type: 'boltanchor', d: 10, length: 93 }, '50x25')).toEqual(expect.arrayContaining(['Wedge anchor', 'fixture max 20', 'drill 10', 'depth 88']));
  expect(texts({ type: 'boltanchor', d: 10, length: 93, material: 'A4' }, '50x25')).toContain('Wedge anchor A4');
  expect(texts({ type: 'dropin', d: 8, length: 30 }, '50x50')).toEqual(expect.arrayContaining(['Drill', '10', 'Material', 'Thread', 'M8']));
  expect(texts({ type: 'din471', d: 20 }, '50x25')).toEqual(expect.arrayContaining(['Ø20', 'groove 19', 'DIN 471']));
  expect(texts({ type: 'din94', d: 3.2, length: 40 }, '50x25')).toEqual(expect.arrayContaining(['Ø3.2×40', 'hole 3.2']));
  expect(texts({ type: 'din315', d: 8 }, '50x25')).toContain('by hand');
});

test('the Ø sign does not touch the black bar', () => {
  for (const size of ['50x25', '50x30', '50x50'] as const) {
    const l = label({ type: 'din471', d: 20 }, size);
    const mark = l.texts.find((t) => t.text === 'Ø20')!;
    const bar = 1 + Number(/<rect x="1" y="1" width="48" height="([\d.]+)"/.exec(l.svg)![1]);
    // Its slash goes up to 0.77 of the letter size above the baseline.
    expect(mark.y - mark.size * 0.77, size).toBeGreaterThan(bar + 0.5);
  }
});

test('label for a slotted screw gives the slot width', () => {
  const slotted = { type: 'din963', d: 6, length: 30 };
  expect(texts(slotted, '50x25')).toEqual(expect.arrayContaining(['Countersunk, slot', 'DIN 963', 'slot 1.6']));
  expect(texts(slotted, '50x50')).toEqual(expect.arrayContaining(['Slot', '1.6']));
});

test('label for eyes and rope clips', () => {
  expect(texts({ type: 'din580', d: 10 }, '50x25')).toEqual(expect.arrayContaining(['Eye bolt', 'DIN 580', 'M10', 'eye 25']));
  expect(texts({ type: 'din580', d: 10 }, '50x50')).toEqual(expect.arrayContaining(['Eye', 'Ø25', 'Thread', '17']));
  expect(texts({ type: 'din444', d: 8, length: 60 }, '50x25')).toEqual(expect.arrayContaining(['M8×60', 'hole 8']));
  expect(texts({ type: 'din741', d: 5 }, '50x50')).toEqual(expect.arrayContaining(['Wire rope clip', 'Ø5', 'Rope', '5', 'Thread', 'M5']));
});

test('the silhouette of a part without a length is fully on the label', () => {
  const outside: string[] = [];
  for (const t of CATALOG.filter((x) => x.sizes[0]!.lengths.length === 0))
    for (const s of t.sizes)
      for (const size of SIZES) {
        const r = resolve(sel({ type: t.id, d: s.d }));
        const { svg, w, h } = renderLabel(r, size);
        const p = buildPart(r);
        const found = [.../translate\(([\d.-]+) ([\d.-]+)\) scale\(([\d.]+)\) rotate\((-?90)\)/g[Symbol.matchAll](svg)];
        if (found.length !== 1) outside.push(`${t.id} ${s.d} ${size}: ${found.length} silhouettes`);
        for (const [x, y, k, turn] of found.map((m) => m.slice(1).map(Number) as [number, number, number, number])) {
          const along = [p.x0, p.x1].map((v) => y + (turn > 0 ? v : -v) * k);
          const across = [x - p.halfHeight * k, x + p.halfHeight * k];
          if (Math.min(...along) < 6.2 || Math.max(...along) > h || across[0]! < 0.9 || across[1]! > w) outside.push(`${t.id} ${s.d} ${size}`);
        }
      }
  expect(outside).toEqual([]);
});
