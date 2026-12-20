import { expect, test } from 'vitest';
import { CATALOG } from '../../src/core/catalog.ts';
import { dxfName, toDxf as toDxfIn } from '../../src/core/dxf.ts';
import { buildPart } from '../../src/core/geometry.ts';
import { textsFor } from '../../src/core/i18n.ts';
import { DEFAULT_SELECTION, change } from '../../src/core/selection.ts';
import { resolve, toDxf } from '../texts.ts';
import type { Selection } from '../../src/core/types.ts';

const part = (p: Partial<Selection>) => resolve(change(DEFAULT_SELECTION, p));

/** Pairs of code and value, the way a CAD program reads them. */
function pairs(text: string): [number, string][] {
  const lines = text.split('\r\n');
  expect(lines.at(-1)).toBe('');
  expect((lines.length - 1) % 2).toBe(0);
  const out: [number, string][] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) out.push([Number(lines[i]), lines[i + 1]!]);
  return out;
}

interface Entity {
  type: string;
  layer: string;
  get(code: number): number;
  text: string;
}

function entities(text: string): Entity[] {
  const all = pairs(text);
  const from = all.findIndex(([c, v], i) => c === 2 && v === 'ENTITIES' && all[i - 1]![1] === 'SECTION');
  const out: Entity[] = [];
  let fields = new Map<number, string>();
  for (const [code, value] of all.slice(from + 1)) {
    if (code === 0) {
      if (value === 'ENDSEC') break;
      fields = new Map();
      const own = fields;
      out.push({
        type: value,
        get layer() { return own.get(8) ?? ''; },
        get: (c) => Number(own.get(c)),
        get text() { return own.get(1) ?? ''; },
      });
    } else fields.set(code, value);
  }
  return out;
}

const lines = (all: Entity[], layer: string) => all.filter((e) => e.type === 'LINE' && e.layer === layer);

test('the screw is drawn 1:1 in millimetres, and its length starts at zero', () => {
  const all = lines(entities(toDxf(part({ type: 'din933', d: 8, length: 40 }))), 'OUTLINE');
  const xs = all.flatMap((e) => [e.get(10), e.get(11)]);
  expect(Math.max(...xs)).toBeCloseTo(40, 3);
  // There must be empty space between the head and the view from above.
  expect(xs).toContain(-5.3);
  expect(xs.filter((x) => x < -5.31 && x > -14)).toEqual([]);
  const shank = all.filter((e) => Math.abs(e.get(20)) === 4 && e.get(20) === e.get(21));
  expect(shank.length).toBe(2);
});

test('a rod of 3 metres is exported in full length', () => {
  const all = entities(toDxf(part({ type: 'din975', d: 10, length: 3000 })));
  expect(Math.max(...lines(all, 'OUTLINE').flatMap((e) => [e.get(10), e.get(11)]))).toBeCloseTo(3000, 3);
});

test('up on the screen is up in CAD too', () => {
  // The ears of the circlip are at the top, so their y is positive.
  const all = entities(toDxf(part({ type: 'din471', d: 20 })));
  const beads = all.filter((e) => e.type === 'CIRCLE' && e.get(40) < 3);
  expect(beads.length).toBeGreaterThanOrEqual(2);
  for (const b of beads) expect(b.get(20)).toBeGreaterThan(0);
});

test('arcs and circles stay arcs and circles', () => {
  const all = entities(toDxf(part({ type: 'din471', d: 20 })));
  const radii = all.filter((e) => e.type === 'ARC').map((e) => e.get(40));
  expect(radii.sort((a, b) => a - b)[0]).toBeCloseTo(9.25, 3);
  expect(entities(toDxf(part({ type: 'din125', d: 8 }))).filter((e) => e.type === 'CIRCLE').map((e) => e.get(40))).toEqual([8, 4.2]);
});

test('thin, hidden and centre lines have their own layers', () => {
  const layers = new Set(entities(toDxf(part({ type: 'din603', d: 8, length: 40 }))).map((e) => e.layer));
  expect([...layers].sort()).toEqual(['CENTER', 'DIMENSIONS', 'HIDDEN', 'OUTLINE', 'TEXT', 'THIN']);
});

test('Cyrillic and special characters are written with ASCII only', () => {
  const text = toDxfIn(part({ type: 'din471', d: 20 }), textsFor('mk'));
  expect(/^[\x00-\x7f]*$/.test(text)).toBe(true);
  expect(entities(text).find((e) => e.type === 'TEXT')!.text).toMatch(/^%%c20, \\U\+0421/);
});

test('there are no double lines', () => {
  for (const p of [{ type: 'din912' }, { type: 'nailplug' }, { type: 'din6923' }, { type: 'din580' }]) {
    const keys = entities(toDxf(part(p)))
      .filter((e) => e.type === 'LINE')
      .map((e) => [[e.get(10), e.get(20)], [e.get(11), e.get(21)]].map((v) => v.join()).sort().join('|'));
    expect(new Set(keys).size, p.type).toBe(keys.length);
  }
});

test('every type gives a valid file, and nothing relies on a colour to cover lines', () => {
  for (const t of CATALOG)
    for (const s of [t.sizes[0]!, t.sizes.at(-1)!]) {
      const r = part({ type: t.id, d: s.d });
      const name = `${t.id} ${s.d}`;
      const p = buildPart(r);
      expect(p.side(1) + p.end(1), name).not.toMatch(/fill="(?!none)/);
      const text = toDxf(r);
      expect(text, name).not.toMatch(/NaN|undefined|Infinity/);
      expect(entities(text).length, name).toBeGreaterThan(4);
    }
});

test('file name without Cyrillic and special characters', () => {
  expect(dxfName(part({ type: 'din933', d: 8, length: 40 }))).toBe('M8x40_DIN933.dxf');
  expect(dxfName(part({ type: 'din94', d: 3.2, length: 40 }))).toBe('D3.2x40_DIN94.dxf');
  expect(dxfName(part({ type: 'plug', d: 8, length: 40, overrides: { standard: 'Фишер' } }))).toBe('8x40_plug.dxf');
});

/** Dimensions the way CAD measures them: the distance along the dimension and its text. */
const dims = (p: Partial<Selection>) =>
  entities(toDxf(part(p)))
    .filter((e) => e.type === 'DIMENSION')
    .map((e) => {
      const vertical = e.get(50) === 90;
      const size = vertical ? Math.abs(e.get(24) - e.get(23)) : Math.abs(e.get(14) - e.get(13));
      return `${e.text.replace('<>', '') || '='}${Math.round(size * 100) / 100}`;
    })
    .sort();

test('dimensions of a screw: length, thread, head and key', () => {
  // = is a plain size, M8 is the text of the thread dimension.
  expect(dims({ type: 'din931', d: 8, length: 80 })).toEqual(['=13', '=22', '=5.3', '=80', 'M88'].sort());
  expect(dims({ type: 'din912', d: 8, length: 20 })).toEqual(['%%c13', '=20', '=6', '=8', 'M88'].sort());
  expect(dims({ type: 'din7991', d: 8, length: 20 })).toEqual(['%%c16', '=20', '=4.4', '=5', 'M88'].sort());
});

test('dimensions of a nut, washer, ring and wall plug', () => {
  expect(dims({ type: 'din934', d: 8 })).toEqual(['=13', '=6.5']);
  expect(dims({ type: 'din125', d: 8 })).toEqual(['%%c16', '%%c8.4', '=1.6']);
  expect(dims({ type: 'din471', d: 20 })).toEqual(['%%c18.5', '=1.2']);
  expect(dims({ type: 'plug', d: 8, length: 40 })).toEqual(['%%c8', '=40']);
  expect(dims({ type: 'din580', d: 8 })).toEqual(['%%c20', '%%c36', '=13', '=36', '=8', 'M88'].sort());
});

test('estimated sizes get no dimension', () => {
  // Head height and thread of a chipboard screw are not from a table; on the rope clip only the rope is certain.
  expect(dims({ type: 'chipboard', d: 5, length: 80 })).toEqual(['%%c5', '%%c9.7', '=80']);
  expect(dims({ type: 'chipboard', d: 5, length: 80, overrides: { threadLength: 50 } })).toContain('=50');
  expect(dims({ type: 'din741', d: 8 })).toEqual(['%%c8']);
});

test('every dimension has its own block with a drawing', () => {
  for (const t of CATALOG) {
    const text = toDxf(part({ type: t.id }));
    const blocks = new Set([...text.matchAll(/\r\nBLOCK\r\n8\r\n[^\r]*\r\n2\r\n(\*D\d+)\r\n/g)].map((m) => m[1]));
    const used = [...text.matchAll(/\r\nDIMENSION\r\n8\r\nDIMENSIONS\r\n2\r\n(\*D\d+)\r\n/g)].map((m) => m[1]);
    expect(used.length, t.id).toBeGreaterThan(0);
    expect(new Set(used), t.id).toEqual(blocks);
    expect(used.length, t.id).toBe(blocks.size);
  }
});

test('dimensions do not cross the drawing', () => {
  const all = entities(toDxf(part({ type: 'din912', d: 8, length: 40 })));
  const ys = lines(all, 'OUTLINE').flatMap((e) => [e.get(20), e.get(21)]);
  const xs = lines(all, 'OUTLINE').flatMap((e) => [e.get(10), e.get(11)]);
  for (const d of all.filter((e) => e.type === 'DIMENSION')) {
    if (d.get(50) === 90) expect(d.get(10) > Math.max(...xs) || d.get(10) < Math.min(...xs)).toBe(true);
    else expect(d.get(20) > Math.max(...ys) || d.get(20) < Math.min(...ys)).toBe(true);
  }
});

test('the diameter dimension matches the drawn body', () => {
  // For a split pin d is the hole, and the wire is thinner.
  expect(dims({ type: 'din94', d: 8, length: 40 })).toContain('%%c7.5');
  for (const t of CATALOG) {
    const all = entities(toDxf(part({ type: t.id })));
    const ys = new Set(
      all.flatMap((e) => (e.type === 'LINE' ? [e.get(20), e.get(21)] : e.type === 'CIRCLE' || e.type === 'ARC' ? [e.get(20) + e.get(40), e.get(20) - e.get(40)] : e.type === 'VERTEX' ? [e.get(20)] : [])).map((y) => y.toFixed(2)),
    );
    for (const d of all.filter((e) => e.type === 'DIMENSION' && e.get(50) === 90))
      for (const code of [23, 24]) expect(ys.has(d.get(code).toFixed(2)), `${t.id} ${d.text} y=${d.get(code)}`).toBe(true);
  }
});
