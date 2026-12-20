import QRCode from 'qrcode';
import { LANGS, LANGUAGES } from '../core/i18n.ts';
import type { Lang } from '../core/i18n.ts';
import { saveLanguage } from './api.ts';
import { drawing, el, selectField } from './dom.ts';
import { UI, chooseLanguage, t } from './lang.ts';
import { blankPrinter, printerCard } from './printer-card.ts';
import { getState, update } from './state.ts';

export function mountSettings() {
  const printers = el('div', { class: 'printers' });
  const network = el('div', { class: 'network' });
  const add = el('button', { type: 'button', class: 'plain', onclick: () => addCard() }, t('settings.add'));
  const close = el('button', { type: 'button', class: 'plain', onclick: () => dialog.close() }, t('settings.close'));
  const languages = LANGS.map((value) => ({ value, text: LANGUAGES[value].name }));
  const languageError = el('p', { class: 'error', role: 'alert', hidden: true });
  const orSay = (work: Promise<void>) =>
    work
      .then(() => (languageError.hidden = true))
      .catch((problem: Error) => {
        languageError.textContent = problem.message;
        languageError.hidden = false;
        showLanguages();
      });
  const appLanguage = selectField<Lang>(t('settings.appLanguage'), (language) =>
    void orSay(saveLanguage({ language }).then(() => void chooseLanguage(language))),
  );
  const labelLanguage = selectField<Lang | ''>(t('settings.labelLanguage'), (value) => void orSay(saveLanguage({ labelLanguage: value || null })));
  function showLanguages() {
    appLanguage.update(languages, UI.lang);
    labelLanguage.update([{ value: '', text: t('settings.sameLanguage') }, ...languages], getState().settings.labelLanguage ?? '');
  }

  const dialog = el(
    'dialog',
    { 'aria-label': t('settings.title'), class: 'settings' },
    el('header', {}, el('h1', {}, t('settings.title')), close),
    el('h2', {}, t('settings.language')),
    el('div', { class: 'fields' }, appLanguage.root, labelLanguage.root),
    languageError,
    el('h2', {}, t('settings.printers')),
    printers,
    el('div', { class: 'actions' }, add),
    el('h2', {}, t('settings.phone')),
    network,
  );

  function addCard() {
    const card = printerCard(blankPrinter(), true, refreshDefaults);
    printers.append(card);
    card.querySelector('input')?.focus();
  }

  /** “Default printer” makes sense only for saved ones. */
  function refreshDefaults() {
    const { defaultPrinterId, printers: all } = getState().settings;
    for (const radio of printers.querySelectorAll<HTMLInputElement>('input[type=radio]')) {
      radio.checked = radio.value === defaultPrinterId;
      radio.parentElement!.hidden = !all.some((p) => p.id === radio.value);
    }
  }

  async function showNetwork() {
    const { addresses } = getState();
    if (addresses.length === 0) {
      network.replaceChildren(el('p', {}, t('settings.noNetwork')));
      return;
    }
    const rows = addresses.map((a) => el('li', {}, `${a.label}: `, el('a', { href: a.url }, a.url)));
    network.replaceChildren(el('ul', {}, ...rows));
    const best = addresses.find((a) => a.preferred);
    if (!best) return;
    const code = el('div', { class: 'qr', role: 'img', 'aria-label': t('settings.qr', { url: best.url }) });
    code.append(drawing(await QRCode.toString(best.url, { type: 'svg', margin: 1 })));
    network.prepend(code);
  }

  function open(addNew = false) {
    printers.replaceChildren(...getState().settings.printers.map((p) => printerCard(p, false, refreshDefaults)));
    refreshDefaults();
    showLanguages();
    void showNetwork();
    dialog.showModal();
    if (addNew) addCard();
  }
  dialog.addEventListener('close', () => update({}));
  return { dialog, open };
}
