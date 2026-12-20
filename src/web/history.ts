import type { HistoryEntry } from '../core/api.ts';
import { LABEL_SIZES } from '../core/label.ts';
import { describe, designation } from '../core/names.ts';
import { pinDrive, resolve } from '../core/selection.ts';
import type { Resolved } from '../core/types.ts';
import { el } from './dom.ts';
import { UI, t } from './lang.ts';
import { reprint } from './print.ts';
import { getState, subscribe, update } from './state.ts';

const two = (n: number) => String(n).padStart(2, '0');
/** “19.12. 23:27”. By hand, because Edge has no Macedonian format and falls back to the American one. */
const time = (iso: string) => {
  const at = new Date(iso);
  return `${at.getDate()}.${at.getMonth() + 1}. ${two(at.getHours())}:${two(at.getMinutes())}`;
};

/** A damaged entry, or one for a type that is not in the catalogue, is skipped. */
function read(entry: HistoryEntry): Resolved | null {
  if (!Object.hasOwn(LABEL_SIZES, entry.size)) return null;
  try {
    return resolve(entry.selection);
  } catch {
    return null;
  }
}

export function mountHistory(root: HTMLElement, onRestore: () => void): void {
  const list = el('ul', { class: 'history' });
  const section = el('section', { class: 'below' }, el('h2', {}, t('history.title')), list);
  root.append(section);

  function row(entry: HistoryEntry): HTMLElement[] {
    const r = read(entry);
    if (!r) return [];
    const name = designation(r, UI);
    const details = describe(r, UI);
    const restore = () => {
      update({ sel: pinDrive(entry.selection, {}, getState().settings.driveDefaults), size: entry.size });
      onRestore();
      window.scrollTo({ top: 0 });
    };
    const again = () => void reprint(entry.selection, entry.size, entry.lang);
    return [
      el(
        'li',
        {},
        el(
          'button',
          { type: 'button', class: 'restore', 'aria-label': t('history.restore', { name, details }), onclick: restore },
          el('strong', {}, name),
          el('span', {}, details),
          el('small', {}, `${LABEL_SIZES[entry.size].name}, ${time(entry.at)}`),
        ),
        el('button', { type: 'button', class: 'plain', 'aria-label': t('history.againItem', { name }), onclick: again }, t('history.again')),
      ),
    ];
  }

  let shown: HistoryEntry[] | null = null;
  function render() {
    const { history } = getState();
    section.hidden = history.length === 0;
    if (history === shown) return;
    shown = history;
    list.replaceChildren(...history.flatMap(row));
  }
  subscribe(render);
  render();
}
