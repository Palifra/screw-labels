import { expect, test } from 'vitest';
import { CATALOG, findType } from '../../src/core/catalog.ts';
import { textsFor } from '../../src/core/i18n.ts';
import { DEFAULT_SELECTION, change, parseDecimal, pinDrive, switchVariant } from '../../src/core/selection.ts';
import { designation, driveText, formatMm, resolve } from '../texts.ts';
import type { Selection } from '../../src/core/types.ts';

const sel = (p: Partial<Selection>) => change(DEFAULT_SELECTION, p);

// A decimal comma and a decimal point are both accepted.
test.each([
  ['42,5', 42.5], ['42.5', 42.5], [' 8 ', 8], ['', null], ['abc', null], ['1,2,3', null], ['-4', null],
])('parseDecimal %s', (text, value) => {
  expect(parseDecimal(text)).toBe(value);
});

test('decimals are written with the sign of the language', () => {
  expect(formatMm(4.5)).toBe('4.5');
  expect(textsFor('mk').mm(4.5)).toBe('4,5');
  expect(formatMm(40)).toBe('40');
  expect(driveText({ kind: 'hexIn', value: 2.5 })).toBe('2.5 mm');
  expect(driveText({ kind: 'TX', value: 20 })).toBe('TX20');
});

test('default selection', () => {
  expect(DEFAULT_SELECTION).toMatchObject({ type: 'din912', d: 8, length: 40, customLength: false, overrides: {} });
  expect(resolve(DEFAULT_SELECTION)).toMatchObject({ head: 13, height: 8, material: '8.8 zn', standard: 'DIN 912', threadLength: 28, changed: [], errors: [] });
});

test('designations', () => {
  const d = (p: Partial<Selection>) => designation(resolve(sel(p)));
  expect(d({})).toBe('M8×40');
  expect(d({ overrides: { pitch: 1 }, length: 43, customLength: true })).toBe('M8×1×43');
  expect(d({ overrides: { pitch: 1.25 } })).toBe('M8×40');
  expect(d({ type: 'chipboard', d: 4.5, length: 50 })).toBe('4.5×50');
  expect(d({ type: 'din934', d: 8 })).toBe('M8');
  expect(d({ type: 'din934', d: 8, overrides: { pitch: 1 } })).toBe('M8×1');
  expect(d({ type: 'din125', d: 8 })).toBe('M8');
});

test('a new thread clears the advanced values, a new length does not', () => {
  const s = sel({ overrides: { note: 'for the door' }, length: 43, customLength: true });
  expect(change(s, { length: 50, customLength: false }).overrides.note).toBe('for the door');
  const m6 = change(s, { d: 6 });
  expect(m6).toMatchObject({ d: 6, overrides: {}, customLength: false });
  expect(findType('din912').sizes.find((x) => x.d === 6)!.lengths).toContain(m6.length);
});

test('a new type takes the closest size that exists', () => {
  expect(sel({ type: 'din7504k' })).toMatchObject({ d: 6.3, length: 38, material: 'white zn', driveKind: 'hexOut' });
  expect(sel({ type: 'din125' })).toMatchObject({ d: 8, length: null, driveKind: null });
  expect(change(sel({ type: 'din125' }), { type: 'din912' }).length).toBeGreaterThan(0);
});

test('a drive that this size does not have is replaced', () => {
  expect(sel({ type: 'chipboard', d: 5, driveKind: 'PZ' }).driveKind).toBe('PZ');
  expect(change(sel({ type: 'chipboard', d: 5, driveKind: 'PZ' }), { d: 8 }).driveKind).toBe('TX');
});

test('drive: advanced, then saved, then catalogue', () => {
  const s = sel({ type: 'chipboard', d: 5, driveKind: 'TX' });
  expect(resolve(s).drive).toEqual({ kind: 'TX', value: 20 });
  expect(resolve(s, { 'chipboard:5:TX': 25 }).drive).toEqual({ kind: 'TX', value: 25 });
  expect(resolve({ ...s, overrides: { drive: { kind: 'PZ', value: 2 } } }, { 'chipboard:5:TX': 25 }).drive).toEqual({ kind: 'PZ', value: 2 });
});

test('a pinned drive gives the same size with other default bits too', () => {
  const s = sel({ type: 'chipboard', d: 5, driveKind: 'TX' });
  const saved = { 'chipboard:5:TX': 25 };
  expect(resolve(pinDrive(s, {}, saved), saved).drive).toEqual({ kind: 'TX', value: 20 });
  expect(resolve(pinDrive(s, saved, {})).drive).toEqual({ kind: 'TX', value: 25 });
  expect(pinDrive(s, saved, saved)).toBe(s);
  expect(pinDrive(sel({ type: 'din125' }), saved, {}).overrides).toEqual({});
});

test('on a hex head the key also sets the head', () => {
  const r = resolve(sel({ type: 'din933', d: 10, overrides: { drive: { kind: 'hexOut', value: 16 } } }));
  expect(r).toMatchObject({ head: 16, drive: { kind: 'hexOut', value: 16 }, errors: [] });
});

test('default thread length', () => {
  const t = (p: Partial<Selection>) => resolve(sel(p)).threadLength;
  expect(t({ length: 100 })).toBe(28);
  expect(t({ type: 'din7991', length: 100 })).toBe(22);
  expect(t({ type: 'din933', length: 100 })).toBe(100);
  expect(t({ type: 'chipboard', d: 5, length: 80 })).toBe(48);
  expect(t({ type: 'chipboard', d: 5, length: 40 })).toBe(40);
  expect(t({ length: 100, overrides: { threadLength: 'full' } })).toBe(100);
  expect(t({ type: 'din934' })).toBe(null);
});

test.each([
  [{ overrides: { head: 7 } }, 'head', 'The head must be wider than the thread (8 mm).'],
  [{ overrides: { threadLength: 60 } }, 'threadLength', 'The thread cannot be longer than the screw (40 mm).'],
  [{ length: 2.5, customLength: true }, 'length', 'Enter a length from 3 to 300 mm, in half millimetres.'],
  [{ length: 40.2, customLength: true }, 'length', 'Enter a length from 3 to 300 mm, in half millimetres.'],
  [{ length: 300.5, customLength: true }, 'length', 'Enter a length from 3 to 300 mm, in half millimetres.'],
  [{ length: null, customLength: true }, 'length', 'Enter a length from 3 to 300 mm, in half millimetres.'],
  [{ type: 'din7991', length: 4, customLength: true }, 'length', 'The screw must be longer than its head (4.4 mm).'],
  [{ type: 'din125', overrides: { hole: 16 } }, 'hole', 'The hole must be smaller than the outer diameter.'],
  [{ overrides: { height: 0 } }, 'height', 'The height must be larger than 0.'],
  [{ overrides: { pitch: 5 } }, 'pitch', 'The pitch must be between 0.2 and 4 mm.'],
  [{ overrides: { drive: { kind: 'hexIn', value: 14 } } }, 'drive', 'The key must be smaller than the head.'],
  [{ overrides: { drive: { kind: 'TX', value: 20.5 } } }, 'drive', 'The bit must be a whole number from 1 to 100.'],
  [{ overrides: { drive: { kind: 'PZ', value: 101 } } }, 'drive', 'The bit must be a whole number from 1 to 100.'],
  [{ overrides: { note: 'x'.repeat(25) } }, 'note', 'At most 24 characters.'],
  [{ overrides: { material: 'x'.repeat(13) } }, 'material', 'At most 12 characters.'],
  [{ overrides: { standard: 'x'.repeat(13) } }, 'standard', 'At most 12 characters.'],
] as [Partial<Selection>, string, string][])('impossible size %#', (p, field, message) => {
  expect(resolve(sel(p)).errors).toEqual([{ field, message }]);
});

test('changed fields are marked', () => {
  expect(resolve(sel({ overrides: { note: 'x', head: 14, pitch: undefined } })).changed.sort()).toEqual(['head', 'note']);
});

test('every combination from the catalogue is valid', () => {
  for (const t of CATALOG)
    for (const s of t.sizes)
      for (const length of s.lengths.length ? s.lengths : [null]) {
        const chosen = sel({ type: t.id, d: s.d, ...(length === null ? {} : { length }) });
        expect(chosen).toMatchObject({ type: t.id, d: s.d, length });
        expect(resolve(chosen).errors, `${t.id} ${s.d}×${length}`).toEqual([]);
      }
});

test('partial thread: length according to DIN 931', () => {
  const t = (d: number, length: number) => resolve(sel({ type: 'din931', d, length })).threadLength;
  expect([t(6, 60), t(8, 60), t(10, 80), t(12, 100)]).toEqual([18, 22, 26, 30]);
  expect([t(8, 120), t(8, 130), t(12, 200)]).toEqual([22, 28, 36]);
  expect(resolve(sel({ type: 'din931', d: 8, length: 250, customLength: true })).threadLength).toBe(41);
});

test('every catalogue length for partial thread has a plain part', () => {
  for (const s of findType('din931').sizes)
    for (const length of s.lengths) {
      const r = resolve(sel({ type: 'din931', d: s.d, length }));
      expect(r.errors, `M${s.d}×${length}`).toEqual([]);
      expect(r.threadLength!, `M${s.d}×${length}`).toBeLessThan(length);
    }
});

test('the name says which thread the screw really has', () => {
  const name = (p: Partial<Selection>) => resolve(sel(p)).name;
  expect(name({ type: 'din933' })).toBe('Hex bolt, full thread');
  expect(name({ type: 'din931' })).toBe('Hex bolt, part. thread');
  expect(name({ type: 'din933', overrides: { threadLength: 22 } })).toBe('Hex bolt, part. thread');
  expect(name({ type: 'din912', length: 100 })).toBe('Socket head screw');
});

test('a screw that is too short cannot have a partial thread', () => {
  const errors = (p: Partial<Selection>) => resolve(sel({ type: 'din931', ...p })).errors;
  const message = 'At this length the thread is full. Choose “Full thread”.';
  expect(errors({ length: 20, customLength: true })).toEqual([{ field: 'length', message }]);
  expect(errors({ overrides: { threadLength: 'full' } })).toEqual([{ field: 'length', message }]);
  expect(errors({ length: 20, customLength: true, overrides: { threadLength: 15 } })).toEqual([]);
});

test('switching between full and partial thread keeps the rest', () => {
  const full = sel({ type: 'din933', d: 10, length: 80, material: 'A2', overrides: { note: 'SHELF 3', pitch: 1.25, standard: 'ISO 4017', threadLength: 30 } });
  const partial = switchVariant(full, 'din931');
  expect(partial).toMatchObject({ type: 'din931', d: 10, length: 80, material: 'A2', overrides: { note: 'SHELF 3', pitch: 1.25 } });
  expect(resolve(partial)).toMatchObject({ standard: 'DIN 931', threadLength: 26 });
  expect(resolve(switchVariant(partial, 'din933'))).toMatchObject({ standard: 'DIN 933', threadLength: 80, note: 'SHELF 3' });
});

test('an own length stays after switching the thread only if it is possible', () => {
  const own = (length: number) => switchVariant(sel({ type: 'din933', length, customLength: true }), 'din931');
  expect(own(43)).toMatchObject({ length: 43, customLength: true });
  expect(own(12)).toMatchObject({ length: 30, customLength: false });
});

test('carriage bolt: no key, and the thread does not go into the neck', () => {
  const r = resolve(sel({ type: 'din603', d: 10, length: 80 }));
  expect(r).toMatchObject({ name: 'Carriage bolt', drive: null, neck: 6, threadLength: 26, errors: [] });
  expect(resolve(sel({ type: 'din603', d: 10, length: 20 })).threadLength).toBe(14);
  expect(resolve(sel({ type: 'din603', d: 10, length: 80, overrides: { threadLength: 'full' } })).threadLength).toBe(74);
  expect(resolve(sel({ type: 'din603', d: 10, length: 6, customLength: true })).errors).toEqual([
    { field: 'length', message: 'The screw must be longer than its square neck (6 mm).' },
  ]);
  expect(resolve(sel({ type: 'din603', d: 10, length: 80, overrides: { threadLength: 76 } })).errors).toEqual([
    { field: 'threadLength', message: 'The thread cannot be longer than 74 mm.' },
  ]);
});

test('threaded rod: full thread and up to 3 metres long', () => {
  const rod = (p: Partial<Selection>) => resolve(sel({ type: 'din975', d: 10, ...p }));
  expect(rod({})).toMatchObject({ length: 1000, threadLength: 1000, drive: null, errors: [] });
  expect(designation(rod({ length: 2000 }))).toBe('M10×2000');
  expect(rod({ length: 450, customLength: true }).errors).toEqual([]);
  expect(rod({ length: 3001, customLength: true }).errors).toEqual([
    { field: 'length', message: 'Enter a length from 3 to 3000 mm, in half millimetres.' },
  ]);
});

test('going back from a rod to a screw does not leave a huge length', () => {
  expect(change(sel({ type: 'din975', d: 8 }), { type: 'din933' })).toMatchObject({ d: 8, length: 40, customLength: false });
});

test('countersunk head: longer thread above 125 mm', () => {
  expect(resolve(sel({ type: 'din7991', d: 12, length: 120 })).threadLength).toBe(30);
  expect(resolve(sel({ type: 'din7991', d: 12, length: 150 })).threadLength).toBe(36);
});

test('carriage bolt with a serrated underside and with a slot', () => {
  const r = (p: Partial<Selection>) => resolve(sel({ type: 'din603', d: 10, length: 80, ...p }));
  expect(r({})).toMatchObject({ name: 'Carriage bolt', standard: 'DIN 603', knurled: false, slot: false });
  // DIN 603 is only with a square neck and without a slot.
  expect(r({ knurled: true })).toMatchObject({ name: 'Carriage bolt, serrated', standard: '', knurled: true, neck: 0 });
  expect(r({ slot: true })).toMatchObject({ name: 'Carriage bolt, slot', standard: '', slot: true });
  expect(r({ knurled: true, slot: true }).name).toBe('Carriage bolt, slot, serrated');
  // Without a square neck the thread can go up to the head.
  expect(r({ length: 20 }).threadLength).toBe(14);
  expect(r({ length: 20, knurled: true }).threadLength).toBe(20);
  expect(r({ length: 6, customLength: true, knurled: true }).errors).toEqual([]);
  expect(r({ slot: true, overrides: { standard: 'DIN 603' } }).standard).toBe('DIN 603');
});

test('serration and slot stay for another thread, and go away for another type', () => {
  const s = sel({ type: 'din603', d: 10, length: 80, knurled: true, slot: true });
  expect(change(s, { d: 8 })).toMatchObject({ d: 8, knurled: true, slot: true });
  const other = change(s, { type: 'din933' });
  expect(other).not.toHaveProperty('knurled');
  expect(other).not.toHaveProperty('slot');
  expect(change(s, { slot: undefined })).not.toHaveProperty('slot');
});

test('carriage bolt with a cross gives the bit', () => {
  const carriage = (p: Partial<Selection>) => sel({ type: 'din603', d: 8, length: 80, cross: true, ...p });
  expect(resolve(carriage({}))).toMatchObject({ name: 'Carriage bolt, cross', standard: '', drive: { kind: 'PH', value: 4 }, errors: [] });
  expect([5, 6, 8, 10].map((d) => resolve(carriage({ d })).drive!.value)).toEqual([2, 3, 4, 4]);
  expect(resolve(carriage({ knurled: true })).name).toBe('Carriage bolt, cross, serrated');
  expect(resolve(carriage({}), { 'din603:8:PH': 3 }).drive).toEqual({ kind: 'PH', value: 3 });
  expect(resolve(carriage({ overrides: { drive: { kind: 'PH', value: 3 } } })).drive!.value).toBe(3);
});

test('the cross goes away above M10 and when a slot is chosen', () => {
  const s = sel({ type: 'din603', d: 8, length: 80, cross: true, overrides: { drive: { kind: 'PH', value: 3 }, note: 'x' } });
  expect(change(s, { d: 12 })).not.toHaveProperty('cross');
  expect(resolve(change(s, { d: 12 })).drive).toBeNull();
  const slotted = change(s, { cross: undefined, slot: true });
  expect(slotted).toMatchObject({ slot: true, driveKind: null, overrides: { note: 'x' } });
  expect(slotted.overrides).not.toHaveProperty('drive');
  expect(resolve(slotted)).toMatchObject({ name: 'Carriage bolt, slot', drive: null });
});

test('wall plug: the hole depends on the length and can be changed', () => {
  const plug = (p: Partial<Selection>) => resolve(sel({ type: 'plug', d: 8, length: 40, ...p }));
  expect(plug({})).toMatchObject({ name: 'Wall plug', drill: 8, depth: 50, use: '4.5-6', errors: [] });
  expect(designation(plug({}))).toBe('8×40');
  expect(plug({ length: 65 }).depth).toBe(75);
  expect(plug({ length: 45, customLength: true })).toMatchObject({ depth: null, errors: [] });
  expect(plug({ overrides: { depth: 60, use: '5-6' } })).toMatchObject({ depth: 60, ownUse: '5-6', errors: [] });
  expect(plug({ overrides: { depth: 30 } }).errors).toEqual([{ field: 'depth', message: 'The hole must be deeper than 40 mm.' }]);
  expect(plug({ overrides: { use: 'W'.repeat(13) } }).errors).toEqual([{ field: 'use', message: 'At most 12 characters.' }]);
});

test('designations with and without M', () => {
  const name = (p: Partial<Selection>) => designation(resolve(sel(p)));
  expect(name({ type: 'din471', d: 20 })).toBe('Ø20');
  expect(name({ type: 'din7', d: 6, length: 32 })).toBe('Ø6×32');
  expect(name({ type: 'boltanchor', d: 10, length: 93 })).toBe('M10×93');
  expect(name({ type: 'cavity', d: 4, length: 32 })).toBe('M4×32');
});

test('set screw: the point can change without losing the size', () => {
  const flat = sel({ type: 'din913', d: 8, length: 20, overrides: { note: 'x' } });
  expect(resolve(flat)).toMatchObject({ name: 'Set screw, flat point', threadLength: 20, errors: [] });
  expect(resolve(switchVariant(flat, 'din916'))).toMatchObject({ name: 'Set screw, cup point', standard: 'DIN 916', length: 20, note: 'x' });
  expect(resolve(sel({ type: 'din913', d: 8, overrides: { drive: { kind: 'hexIn', value: 8 } } })).errors).toEqual([
    { field: 'drive', message: 'The key must be smaller than the thread.' },
  ]);
});

test('a slot is measured in millimetres, not by a bit number', () => {
  const r = (value: number) => resolve(sel({ type: 'din84', d: 5, length: 20, overrides: { drive: { kind: 'SL', value } } }));
  expect(driveText(resolve(sel({ type: 'din84', d: 5 })).drive!)).toBe('slot 1.2');
  expect(r(1.5).errors).toEqual([]);
  expect(r(9).errors).toHaveLength(1);
});

test('low head: partial thread and another kind of key recess', () => {
  const low = sel({ type: 'din7984', d: 8, length: 50, overrides: { note: 'x' } });
  expect(resolve(low)).toMatchObject({ name: 'Low head socket screw', threadLength: 22, errors: [] });
  expect(resolve(switchVariant(low, 'din6912'))).toMatchObject({ standard: 'DIN 6912', drive: { value: 6 }, length: 50, note: 'x' });
});
