import { de } from './lang/de.ts';
import { en } from './lang/en.ts';
import type { Language, MessageKey } from './lang/en.ts';
import { mk } from './lang/mk.ts';
import { sr } from './lang/sr.ts';

export type { Language, MessageKey } from './lang/en.ts';

/** To add a language, copy lang/en.ts, translate it and add it here. The tests check the rest. */
export const LANGUAGES = { en, mk, de, sr } satisfies Record<string, Language>;
export type Lang = keyof typeof LANGUAGES;
export const LANGS = Object.keys(LANGUAGES) as Lang[];
export const isLang = (v: unknown): v is Lang => typeof v === 'string' && Object.hasOwn(LANGUAGES, v);

/** A text that is translated where it is shown. Numbers are written the way the language writes them. */
export interface Message {
  key: MessageKey;
  params?: Record<string, string | number | Message>;
}

export class Texts {
  readonly lang: Lang;
  readonly words: Language;

  constructor(lang: Lang) {
    this.lang = lang;
    this.words = LANGUAGES[lang];
  }

  t(key: MessageKey, params: Message['params'] = {}): string {
    return this.words.messages[key].replace(/\{(\w+)\}/g, (whole, name: string) => {
      const value = params[name];
      if (value === undefined) return whole;
      return typeof value === 'number' ? this.mm(value) : typeof value === 'string' ? value : this.say(value);
    });
  }

  say(message: Message): string {
    return this.t(message.key, message.params);
  }

  /** At most two decimals, with the decimal sign of the language. */
  mm(n: number): string {
    return this.decimal(String(Math.round(n * 100) / 100));
  }

  decimal(text: string): string {
    return this.words.decimal === '.' ? text : text.replaceAll('.', ',');
  }

  /** Materials are stored as “8.8 zn”; the strength class stays as it is in every language. */
  material(id: string): string {
    const known: Record<string, string> = this.words.materials;
    return id
      .split(' ')
      .map((w) => (Object.hasOwn(known, w) ? known[w] : w))
      .join(' ');
  }

  /** “M8×40, 3 labels”; one label is not counted. */
  count(name: string, n: number): string {
    return n === 1 ? name : this.t(`print.labels.${this.words.plural(n)}`, { name, n });
  }
}

const made = new Map<Lang, Texts>();
export function textsFor(lang: Lang): Texts {
  const known = made.get(lang);
  if (known) return known;
  const texts = new Texts(lang);
  made.set(lang, texts);
  return texts;
}

/** The first supported language from a list like navigator.languages. */
export function pickLang(wanted: readonly string[]): Lang {
  for (const tag of wanted) {
    const code = tag.toLowerCase().split('-')[0]!;
    if (isLang(code)) return code;
    if (['hr', 'bs', 'sh', 'cnr'].includes(code)) return 'sr';
  }
  return 'en';
}
