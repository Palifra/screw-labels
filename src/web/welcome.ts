import { LANGS, LANGUAGES } from '../core/i18n.ts';
import type { Lang } from '../core/i18n.ts';
import type { Settings } from '../core/api.ts';
import { saveLanguage } from './api.ts';
import { el } from './dom.ts';
import { UI, followLanguage, hasOwnLanguage, t } from './lang.ts';

/** Remembers over the reload for the new language that a printer is still to be added. */
const NEXT = 'setup-printer';

function askLanguage(addPrinter: () => void): void {
  const error = el('p', { class: 'error', role: 'alert', hidden: true });
  async function choose(language: Lang) {
    try {
      await saveLanguage({ language });
    } catch (problem) {
      error.textContent = (problem as Error).message;
      error.hidden = false;
      return;
    }
    dialog.close();
    try {
      sessionStorage.setItem(NEXT, '1');
    } catch {
      // without storage the printer is added later, with the button in place of “Print”
    }
    if (!followLanguage(language)) continueSetup(addPrinter);
  }
  const dialog = el(
    'dialog',
    { class: 'welcome', 'aria-label': t('settings.language'), onclose: () => dialog.remove() },
    el('h1', {}, t('app.title')),
    el(
      'div',
      { class: 'languages' },
      ...LANGS.map((lang) => el('button', { type: 'button', class: 'plain', lang, autofocus: lang === UI.lang, onclick: () => void choose(lang) }, LANGUAGES[lang].name)),
    ),
    error,
  );
  document.body.append(dialog);
  dialog.showModal();
}

function continueSetup(addPrinter: () => void): void {
  try {
    if (sessionStorage.getItem(NEXT) === null) return;
    sessionStorage.removeItem(NEXT);
  } catch {
    return;
  }
  addPrinter();
}

/** The first time, before anything is saved: first the language, then the printer. */
export function welcome(settings: Settings, addPrinter: () => void): void {
  if (settings.printers.length > 0) return;
  if (settings.language === undefined && !hasOwnLanguage()) askLanguage(addPrinter);
  else continueSetup(addPrinter);
}
