import type { HistoryEntry } from './api.ts';
import { CATALOG } from './catalog.ts';
import { LANGS, LANGUAGES, textsFor } from './i18n.ts';
import type { Language } from './i18n.ts';
import { LABEL_SIZES } from './label.ts';
import type { LabelSize } from './label.ts';
import { DEFAULT_SELECTION, change, prefixOf, resolve, sizeOf } from './selection.ts';
import type { Selection, TypeDef } from './types.ts';

// Quick input: “m8x40 933”, “socket 8 40”, “tipla 8”.

const CYRILLIC: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', ѓ: 'g', е: 'e', ж: 'z', з: 'z', ѕ: 'z', и: 'i', ј: 'j', к: 'k', л: 'l', љ: 'l', м: 'm',
  н: 'n', њ: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', ќ: 'k', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'c', џ: 'z', ш: 's', й: 'j', ђ: 'd', ћ: 'c', đ: 'd', ß: 'ss',
};

/** The same key for Cyrillic and Latin script: “Подлошка”, “podloška” and “podloshka” are equal, and so are “Dübel” and “Duebel”. */
const key = (text: string) =>
  [...text.toLowerCase().replaceAll('\u00ad', '')]
    .map((ch) => CYRILLIC[ch] ?? ch)
    .join('')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/([szc])h/g, '$1')
    .replace(/([aou])e/g, '$1')
    .replace(/dz/g, 'z')
    .replace(/([gknl])j/g, '$1');
const words = (text: string) => key(text).split(/[^a-z0-9.]+/).filter((w) => w !== '');

const ALL = Object.values(LANGUAGES).map((l): Language => l);
const IGNORED = new Set(words('din iso mm mit für für the for sa so со за и'));
/** Words that choose a kind of carriage bolt. */
const EXTRAS: [keyof Pick<Selection, 'slot' | 'cross' | 'knurled'>, string[]][] = [
  ['slot', ALL.flatMap((l) => words(l.words.slot))],
  ['cross', ALL.flatMap((l) => words(l.words.cross))],
  ['knurled', ALL.flatMap((l) => words(l.words.serrated))],
];
/** The name of the material in every language, split into words. */
const materialWords = (id: string) => LANGS.map((lang) => words(textsFor(lang).material(id)));

interface Entry {
  type: TypeDef;
  order: number;
  standard: string;
  words: string[];
  names: string[];
}
const INDEX: Entry[] = CATALOG.map((type, order) => ({
  type,
  order,
  standard: /\d+/.exec(type.standard)?.[0] ?? '',
  words: [
    ...new Set(
      ALL.flatMap((l) =>
        words([...l.types[type.id]!.filter((x) => x !== undefined), l.groups[type.group], l.words.groups[type.group] ?? '', (l.words.types as Record<string, string | undefined>)[type.id] ?? ''].join(' ')),
      ),
    ),
    ...words(type.standard),
  ],
  names: ALL.flatMap((l) => l.types[type.id]!.slice(0, 2).map((s) => words(s!).join(' '))),
}));

interface Query {
  /** A number that is certainly a standard, because DIN or ISO is written before it. */
  standard: string | null;
  prefix: 'M' | 'Ø' | null;
  dims: number[];
  loose: string[];
  materials: string[];
  words: string[];
}

function parse(text: string): Query {
  let rest = ` ${text.toLowerCase().replace(/(\d),(\d)/g, '$1.$2').replace(/ø|⌀/g, ' ø').replace(/\s+/g, ' ')} `;
  const take = (pattern: RegExp) => {
    const m = pattern.exec(rest);
    if (m) rest = `${rest.slice(0, m.index)} ${rest.slice(m.index + m[0].length)}`;
    return m;
  };
  const q: Query = { standard: null, prefix: null, dims: [], loose: [], materials: [], words: [] };
  q.standard = take(/\s(?:din|iso|дин|исо)\s*(\d+)/)?.[1] ?? null;
  const N = String.raw`(\d+(?:\.\d+)?)`;
  const X = String.raw`\s*[x×х*]\s*`;
  const size = take(new RegExp(`\\s([mмø])?\\s?${N}${X}${N}(?:${X}${N})?(?=\\s)`)) ?? take(new RegExp(`\\s([mмø])\\s?${N}(?=\\s)`));
  if (size) {
    q.prefix = size[1] === undefined ? null : size[1] === 'ø' ? 'Ø' : 'M';
    q.dims = size.slice(2).filter((v) => v !== undefined).map(Number);
  }
  for (const w of words(rest)) {
    if (/^(a[124]|45h|8\.8|10\.9|12\.9)$/.test(w)) q.materials.push(w);
    else if (/^\d+(\.\d+)?$/.test(w)) q.loose.push(w);
    else if (w.length > 1 && !IGNORED.has(w)) q.words.push(w);
  }
  return q;
}

const STANDARD_SCORE = 1000;

/** Selection of one type for the query, or null when it does not match. */
function match(entry: Entry, q: Query): { selection: Selection; score: number } | null {
  const { type } = entry;
  let score = -entry.order * 0.1;
  if (q.standard !== null) {
    if (q.standard !== entry.standard) return null;
    score += STANDARD_SCORE;
  }
  if (q.prefix && (prefixOf(type) === 'M') !== (q.prefix === 'M')) return null;

  // A number equal to the standard of this type is the standard, not a size.
  const loose = [...q.loose];
  const at = q.standard === null && entry.standard ? loose.indexOf(entry.standard) : -1;
  if (at >= 0) {
    loose.splice(at, 1);
    score += STANDARD_SCORE;
  }
  const dims = [...q.dims, ...loose.map(Number)];
  const pitch = q.dims.length === 3 ? dims.splice(1, 1)[0] : undefined;
  if (dims.length > 2) return null;
  const [d, length] = dims;

  const extras: Partial<Selection> = {};
  const wanted: string[] = [...q.materials];
  for (const w of q.words) {
    if (entry.words.some((x) => x.startsWith(w))) continue;
    const extra = type.shape === 'carriage' ? EXTRAS.find(([, names]) => names.some((x) => x.startsWith(w))) : undefined;
    if (extra) extras[extra[0]] = true;
    else if (type.materials.some((m) => materialWords(m).some((all) => all.some((x) => x.startsWith(w))))) wanted.push(w);
    else return null;
  }
  const fits = type.materials.filter((m) => materialWords(m).some((all) => wanted.every((w) => all.some((x) => x.startsWith(w)))));
  if (fits.length === 0) return null;
  if (entry.names.includes(q.words.join(' '))) score += 20;

  if (d !== undefined && !type.sizes.some((s) => s.d === d)) return null;
  const base = change(DEFAULT_SELECTION, { type: type.id, ...(d === undefined ? {} : { d }) });
  const { lengths } = sizeOf(base);
  const patch: Partial<Selection> = { ...extras, overrides: {} };
  if (wanted.length > 0) patch.material = fits.find((m) => materialWords(m).some((all) => all.join(' ') === wanted.join(' '))) ?? fits[0]!;
  if (length !== undefined) {
    if (lengths.length === 0) return null;
    const own = !lengths.includes(length);
    Object.assign(patch, { length, customLength: own });
    if (!own) score += 50;
  }
  if (pitch !== undefined && pitch !== sizeOf(base).pitch) patch.overrides = { pitch };
  const selection = change(base, patch);
  // The kind of carriage bolt may not exist in this size, for example a cross above M10.
  if ((Object.keys(extras) as (keyof Selection)[]).some((k) => !selection[k])) return null;
  return resolve(selection).errors.length === 0 ? { selection, score } : null;
}

export interface SearchOptions {
  limit?: number;
  /** How many times each type was printed; the more frequent ones come first. */
  used?: ReadonlyMap<string, number>;
}

export function search(text: string, { limit = 8, used }: SearchOptions = {}): Selection[] {
  const q = parse(text);
  if (q.standard === null && q.dims.length + q.loose.length + q.words.length + q.materials.length === 0) return [];
  const all = INDEX.flatMap((entry) => match(entry, q) ?? []);
  // When some type matches by its standard, the number is not read as a size too.
  const exact = all.filter((m) => m.score >= STANDARD_SCORE / 2);
  return (exact.length > 0 ? exact : all)
    .map((m) => ({ ...m, score: m.score + Math.min(used?.get(m.selection.type) ?? 0, 10) * 3 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((m) => m.selection);
}

export interface Often {
  selection: Selection;
  size: LabelSize;
  count: number;
}

/** The labels printed most; with equal counts the newest comes first. The history runs from newest to oldest. */
export function oftenUsed(history: HistoryEntry[], limit: number): Often[] {
  const all = new Map<string, Often>();
  for (const { selection, size } of history) {
    if (!Object.hasOwn(LABEL_SIZES, String(size))) continue;
    const id = JSON.stringify([selection, size]);
    const known = all.get(id);
    if (known) {
      known.count += 1;
      continue;
    }
    try {
      if (resolve(selection).errors.length === 0) all.set(id, { selection, size, count: 1 });
    } catch {
      // an entry for a type that is not in the catalogue
    }
  }
  return [...all.values()].sort((a, b) => b.count - a.count).slice(0, limit);
}
