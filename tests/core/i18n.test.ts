import { describe, expect, test } from 'vitest';
import { CATALOG } from '../../src/core/catalog.ts';
import { toDxf } from '../../src/core/dxf.ts';
import { FONT_WIDTHS } from '../../src/core/font-metrics.ts';
import { LANGS, LANGUAGES, isLang, pickLang, textsFor } from '../../src/core/i18n.ts';
import type { Language } from '../../src/core/i18n.ts';
import { LABEL_SIZES, renderLabel, textWidth } from '../../src/core/label.ts';
import type { LabelSize, PlacedText } from '../../src/core/label.ts';
import { partName } from '../../src/core/names.ts';
import { search } from '../../src/core/search.ts';
import { DEFAULT_SELECTION, change, resolve } from '../../src/core/selection.ts';
import type { Selection } from '../../src/core/types.ts';

const en: Language = LANGUAGES.en;
const holes = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const sel = (p: Partial<Selection>) => change(DEFAULT_SELECTION, p);

/** Every type in every size and material, and every kind of carriage bolt. */
function* parts(): Generator<Selection> {
  for (const t of CATALOG)
    for (const s of t.sizes)
      for (const material of t.materials)
        for (const length of new Set([s.lengths[0] ?? null, s.lengths.at(-1) ?? null]))
          for (const drive of s.drives.length ? s.drives : [null])
            yield sel({ type: t.id, d: s.d, ...(length === null ? {} : { length }), material, driveKind: drive?.kind ?? null });
  for (const s of CATALOG.find((t) => t.id === 'din603')!.sizes)
    for (const extra of [{ knurled: true }, { slot: true }, { knurled: true, slot: true }, { cross: true }, { knurled: true, cross: true }] as const)
      yield sel({ type: 'din603', d: s.d, ...extra });
}
const span = (t: PlacedText): [number, number] => {
  const x = t.anchor === 'start' ? t.x : t.anchor === 'end' ? t.x - t.width : t.x - t.width / 2;
  return [x, x + t.width];
};

describe.each(LANGS)('language %s', (lang) => {
  const words: Language = LANGUAGES[lang];
  const T = textsFor(lang);

  test('has every text, with the same placeholders as English', () => {
    expect(Object.keys(words.messages).sort()).toEqual(Object.keys(en.messages).sort());
    for (const [key, text] of Object.entries(words.messages)) {
      expect(text.trim(), key).not.toBe('');
      expect(holes(text), key).toEqual(holes(en.messages[key as keyof typeof en.messages]));
    }
  });

  test('names every type and every variant', () => {
    expect(Object.keys(words.types).sort()).toEqual(CATALOG.map((t) => t.id).sort());
    for (const t of CATALOG) {
      expect(words.types[t.id]!.every((x) => x?.trim()), t.id).toBe(true);
      expect(words.types[t.id]!.length, t.id).toBe(en.types[t.id]!.length);
    }
  });

  test('long names have a place to break: \\u00ad', () => {
    const long = Object.values(words.types).flatMap(([name]) => name.split(/[ \u00ad-]/)).filter((w) => w.length > 12);
    expect(long).toEqual([]);
  });

  test('uses only characters that the label font has', () => {
    const printed = Object.entries(words.messages).filter(([key]) => /^(name|label)\./.test(key));
    const all = JSON.stringify([words.types, words.materials, printed]);
    const missing = [...new Set(all)].filter((ch) => !(ch in FONT_WIDTHS[700]));
    expect(missing).toEqual([]);
  });

  test('material names are short', () => {
    for (const id of new Set(CATALOG.flatMap((t) => t.materials))) expect(T.material(id).length, id).toBeLessThanOrEqual(12);
  });

  test('types in one group have different names', () => {
    const label = new Set(CATALOG.map((t) => `${t.group} ${partName(resolve(sel({ type: t.id })), T)}`));
    expect(label.size).toBe(CATALOG.length);
  });

  test('every label is readable: inside, not squeezed, nothing overlaps', () => {
    const bad = new Set<string>();
    for (const s of parts()) {
      const r = resolve(s);
      expect(r.errors).toEqual([]);
      for (const size of Object.keys(LABEL_SIZES) as LabelSize[]) {
        const l = renderLabel(r, size, T);
        for (const a of l.texts) {
          const [from, to] = span(a);
          if (from < 1 || to > l.w - 1) bad.add(`${size} outside: ${a.text}`);
          if (a.width < 0.85 * textWidth(a.text, a.size, a.weight)) bad.add(`${size} squeezed: ${a.text}`);
          if (/\{|undefined|NaN/.test(a.text)) bad.add(`${size} text: ${a.text}`);
          for (const b of l.texts) {
            const sameRow = a.y - a.size * 0.7 < b.y && b.y - b.size * 0.7 < a.y;
            if (a !== b && sameRow && from <= span(b)[0] && to > span(b)[0]) bad.add(`${size} overlap: ${a.text} | ${b.text}`);
          }
        }
      }
    }
    expect([...bad]).toEqual([]);
  });

  test('the drawing has no empty texts', () => {
    for (const t of CATALOG) expect(toDxf(resolve(sel({ type: t.id })), T), t.id).not.toMatch(/undefined|NaN|\{\w+\}/);
  });

  test('every type is found by its own name', () => {
    for (const t of CATALOG) {
      const found = search(`${words.types[t.id]![1]} ${t.sizes[0]!.d}`, { limit: 50 }).map((s) => s.type);
      expect(found, words.types[t.id]![1]).toContain(t.id);
    }
  });
});

test.each([
  ['socket 8 40', 'din912'],
  ['washer m8', 'din125'],
  ['wing nut 8', 'din315'],
  ['dübel 8', 'plug'],
  ['duebel 8', 'plug'],
  ['mutter m8', 'din934'],
  ['vijak m8x40 933', 'din933'],
  ['подлошка 8', 'din125'],
  ['podloška m8', 'din125'],
])('search “%s”', (text, type) => {
  expect(search(text, { limit: 50 }).map((s) => s.type)).toContain(type);
});

test('numbers and plurals follow the language', () => {
  expect(textsFor('en').mm(4.5)).toBe('4.5');
  expect(textsFor('de').mm(4.5)).toBe('4,5');
  const labels = (lang: 'en' | 'mk' | 'sr', n: number) => textsFor(lang).count('M8', n);
  expect([1, 3].map((n) => labels('en', n))).toEqual(['M8', 'M8, 3 labels']);
  expect([2, 5, 21].map((n) => labels('mk', n))).toEqual(['M8, 2 етикети', 'M8, 5 етикети', 'M8, 21 етикета']);
  expect([2, 5, 11, 21, 22].map((n) => labels('sr', n))).toEqual(['M8, 2 etikete', 'M8, 5 etiketa', 'M8, 11 etiketa', 'M8, 21 etiketa', 'M8, 22 etikete']);
});

test('the language is chosen from what the browser prefers', () => {
  expect(pickLang(['de-AT', 'en'])).toBe('de');
  expect(pickLang(['fr-FR', 'sr-Latn-RS'])).toBe('sr');
  expect(pickLang(['hr'])).toBe('sr');
  expect(pickLang(['mk-MK'])).toBe('mk');
  expect(pickLang(['ja'])).toBe('en');
  expect(pickLang([])).toBe('en');
  expect(isLang('toString')).toBe(false);
});

test('materials are stored without words of any language', () => {
  const known = new Set(CATALOG.flatMap((t) => t.materials));
  expect([...known].filter((id) => /[^\x20-\x7e]/.test(id))).toEqual([]);
});
