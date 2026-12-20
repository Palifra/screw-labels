import { expect, test } from 'vitest';
import { CATALOG } from '../../src/core/catalog.ts';
import { buildPart, pictogram } from '../../src/core/geometry.ts';
import { DEFAULT_SELECTION, change } from '../../src/core/selection.ts';
import { resolve } from '../texts.ts';
import type { Selection } from '../../src/core/types.ts';

const part = (p: Partial<Selection> = {}) => buildPart(resolve(change(DEFAULT_SELECTION, p)));
const BROKEN = /NaN|undefined|Infinity/;

test('bounds of M8×40 DIN 912', () => {
  const p = part();
  expect([p.x0, p.x1, p.halfHeight]).toEqual([-8, 40, 6.5]);
});

test('a countersunk head is part of the length', () => {
  expect(part({ type: 'din7991' }).x0).toBe(0);
});

test('a hexagon is measured across the corners', () => {
  expect(part({ type: 'din933' }).halfHeight).toBeCloseTo(13 / Math.sqrt(3), 5);
});

test('advanced sizes change the drawing', () => {
  const base = part();
  expect(part({ overrides: { head: 16 } }).halfHeight).toBe(8);
  expect(part({ overrides: { height: 10 } }).x0).toBe(-10);
  expect(part({ overrides: { threadLength: 12 } }).solid(1)).not.toBe(base.solid(1));
  expect(part({ overrides: { pitch: 1 } }).side(0.3)).not.toBe(base.side(0.3));
  expect(part({ type: 'din125', overrides: { hole: 9 } }).top()).not.toBe(part({ type: 'din125' }).top());
});

test('every drive has its own pictogram', () => {
  const pict = (p: Partial<Selection>) => pictogram(resolve(change(DEFAULT_SELECTION, p)), 5, 5, 8);
  const all = [
    pict({}),
    pict({ type: 'din933' }),
    pict({ type: 'chipboard', driveKind: 'TX' }),
    pict({ type: 'chipboard', d: 4, driveKind: 'PZ' }),
    pict({ type: 'din7981', driveKind: 'PH' }),
    pict({ type: 'din934' }),
    pict({ type: 'din125' }),
    pict({ type: 'din84' }),
    pict({ type: 'din6912' }),
  ];
  expect(new Set(all).size).toBe(all.length);
});

test('no line gets thinner than 0.25 mm when scaled down a lot', () => {
  for (const scale of [1, 0.5, 0.2]) {
    const widths = [...part({ type: 'din933' }).solid(scale).matchAll(/stroke-width="([\d.]+)"/g)].map((m) => Number(m[1]) * scale);
    expect(Math.min(...widths, 1)).toBeGreaterThanOrEqual(0.249);
  }
});

test('every combination, also with extreme lengths, gives a valid drawing', () => {
  for (const t of CATALOG)
    for (const s of t.sizes) {
      const lengths = s.lengths.length ? [3, ...s.lengths, 300] : [null];
      for (const length of lengths)
        for (const drive of s.drives.length ? s.drives : [null]) {
          const r = resolve(
            change(DEFAULT_SELECTION, {
              type: t.id, d: s.d, length, customLength: length === 3 || length === 300, driveKind: drive?.kind ?? null,
            }),
          );
          const p = buildPart(r);
          const name = `${t.id} ${s.d}×${length}`;
          expect(p.x1, name).toBeGreaterThan(p.x0);
          const out = [p.side(0.3), p.end(0.3), p.solid(0.3), p.top(), pictogram(r, 5, 5, 8)].join('');
          expect(BROKEN.test(out), name).toBe(false);
        }
    }
});

test('a carriage bolt has a square neck, a rod has no head', () => {
  const carriage = part({ type: 'din603', d: 10, length: 80 });
  expect(carriage).toMatchObject({ x0: -5, x1: 80, halfHeight: 12 });
  expect(carriage.end(0.3)).toContain('<circle r="12"');
  expect(carriage.side(0.3)).toContain('M0 -5L6 5M0 5L6 -5');
  const rod = part({ type: 'din975', d: 10 });
  expect(rod).toMatchObject({ x0: 0, x1: 1000, halfHeight: 5 });
  expect(rod.side(0.3)).toContain('M0 -5V5');
  expect(rod.side(0.3)).not.toMatch(/NaN|undefined/);
});

test('carriage bolt: serrated underside and slot are visible in every view', () => {
  const at = (p: Partial<Selection>) => ({ type: 'din603', d: 10, length: 80, ...p });
  const views = [{}, { knurled: true as const }, { slot: true as const }, { knurled: true as const, slot: true as const }].map((p) => {
    const b = part(at(p));
    return [b.side(0.3), b.end(0.3), b.solid(1), pictogram(resolve(change(DEFAULT_SELECTION, at(p))), 5, 5, 8)];
  });
  for (const i of [0, 1, 2]) expect(new Set(views.map((v) => v[i])).size).toBe(4);
  // With a slot the pictogram shows the slot, serrated or not.
  expect(new Set(views.map((v) => v[3])).size).toBe(3);
  // The teeth are also visible when the head has a cross.
  const cross = { cross: true as const };
  expect(part(at({ ...cross, knurled: true })).end(0.3)).not.toBe(part(at(cross)).end(0.3));
  expect(part(at(cross)).end(0.3)).not.toBe(part(at({})).end(0.3));
  expect(views.flat().join()).not.toMatch(/NaN|undefined/);
  // The teeth are under the head, between the edge and the shank, and there is no square neck.
  const side = part(at({ knurled: true })).side(0.3);
  expect(side).toContain('M0 -12L');
  expect(side).toContain('M0 12L');
  expect(side).not.toContain('M0 -5L6 5');
});

test('every type has its own look', () => {
  const at = (t: (typeof CATALOG)[number]) => resolve(change(DEFAULT_SELECTION, { type: t.id, d: 8, length: 30 }));
  const same = [['din933', 'din931']];
  const seen = new Map<string, string>();
  for (const t of CATALOG) {
    const p = buildPart(at(t));
    const look = p.side(0.3) + p.end(0.3);
    const twin = seen.get(look);
    if (twin) expect(same.some((s) => s.includes(twin) && s.includes(t.id)), `${twin} = ${t.id}`).toBe(true);
    seen.set(look, t.id);
  }
});

test('a circlip for a shaft has its ears outside, one for a bore inside', () => {
  expect(part({ type: 'din471', d: 20 }).halfHeight).toBeGreaterThan(10);
  expect(part({ type: 'din472', d: 20 }).halfHeight).toBeCloseTo(21.5 / 2, 5);
});

test('eye bolt: the total height is from the top of the eye to the end of the thread', () => {
  expect(part({ type: 'din580', d: 8 })).toMatchObject({ x0: -36, x1: 13, halfHeight: 18 });
  expect(part({ type: 'din582', d: 8 })).toMatchObject({ x0: -36, x1: 0 });
  expect(part({ type: 'din444', d: 8, length: 60 })).toMatchObject({ x0: -9, x1: 60 });
});
