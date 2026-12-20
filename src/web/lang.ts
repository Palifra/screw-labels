import { isLang, pickLang, textsFor } from '../core/i18n.ts';
import type { Lang } from '../core/i18n.ts';

/** Chosen on this device, and otherwise taken from the program. */
const CHOSEN = 'lang';
const FOLLOWED = 'lang-program';

function read(key: string): Lang | null {
  try {
    const value = localStorage.getItem(key);
    return isLang(value) ? value : null;
  } catch {
    return null;
  }
}

/** The texts are set once, so a new language applies after a reload. */
function reloadWith(key: string, lang: Lang): boolean {
  try {
    localStorage.setItem(key, lang);
  } catch {
    // without storage the page would reload for ever
    return false;
  }
  location.reload();
  return true;
}

/** Language of the program. That of the label is separate, see labelTexts. */
export const UI = textsFor(read(CHOSEN) ?? read(FOLLOWED) ?? pickLang(navigator.languages));
export const t = UI.t.bind(UI);
export const mm = UI.mm.bind(UI);

export const hasOwnLanguage = () => read(CHOSEN) !== null;
export const chooseLanguage = (lang: Lang) => reloadWith(CHOSEN, lang);

/** A device without a choice of its own follows the language saved in the program. Returns true when the page reloads. */
export function followLanguage(lang: Lang | undefined): boolean {
  return lang !== undefined && lang !== UI.lang && !hasOwnLanguage() && reloadWith(FOLLOWED, lang);
}

document.documentElement.lang = UI.lang;
document.title = t('app.title');
