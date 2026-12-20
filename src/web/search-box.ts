import { search } from '../core/search.ts';
import { designation, materialText, partName } from '../core/names.ts';
import { resolve } from '../core/selection.ts';
import type { Selection } from '../core/types.ts';
import { el } from './dom.ts';
import { UI, t } from './lang.ts';
import { getState, subscribe, update } from './state.ts';

const same = (a: Selection, b: Selection) => JSON.stringify(a) === JSON.stringify(b);

/** How many times each type was printed, so that the frequent ones come first. */
function usedTypes(): Map<string, number> {
  const used = new Map<string, number>();
  for (const { selection } of getState().history) used.set(selection.type, (used.get(selection.type) ?? 0) + 1);
  return used;
}

/** Field for quick input: the first Enter chooses, the second prints. */
export function mountSearch(onChosen: () => void, print: () => void): HTMLElement {
  const input = el('input', {
    id: 'search',
    type: 'text',
    role: 'combobox',
    'aria-expanded': 'false',
    'aria-controls': 'found',
    'aria-autocomplete': 'list',
    autocomplete: 'off',
    autocapitalize: 'off',
    spellcheck: 'false',
    enterkeyhint: 'go',
    placeholder: t('search.placeholder'),
  });
  const list = el('ul', { id: 'found', role: 'listbox', 'aria-label': t('search.results') });
  const none = el('p', { role: 'status' }, t('search.none'));
  const ready = el('span', { class: 'ready', hidden: true }, t('search.enter'));
  const panel = el('div', { class: 'found', hidden: true }, list, none);
  const root = el('div', { class: 'search', role: 'search' }, el('label', { for: 'search' }, t('search.label')), input, ready, panel);

  let results: Selection[] = [];
  let active = 0;
  /** The selection made from this field; only that one may be printed by the next Enter. */
  let chosen: Selection | null = null;

  const isOpen = () => !panel.hidden;
  function setOpen(open: boolean) {
    panel.hidden = !open;
    input.setAttribute('aria-expanded', String(open));
    if (!open) input.removeAttribute('aria-activedescendant');
  }

  function mark(index: number) {
    active = index;
    for (const [i, node] of [...list.children].entries()) node.setAttribute('aria-selected', String(i === active));
    input.setAttribute('aria-activedescendant', `found-${active}`);
    list.children[active]?.scrollIntoView({ block: 'nearest' });
  }

  function choose(index: number) {
    const selection = results[index];
    if (!selection) return;
    chosen = selection;
    setOpen(false);
    update({ sel: selection });
    // The next typing replaces the size for the previous box.
    if (document.activeElement === input) input.select();
    onChosen();
  }

  function lookUp() {
    chosen = null;
    ready.hidden = true;
    results = search(input.value, { used: usedTypes() });
    list.replaceChildren(
      ...results.map((selection, i) => {
        const r = resolve(selection);
        return el(
          'li',
          {
            id: `found-${i}`,
            role: 'option',
            // The field keeps the focus, so that Enter prints right away.
            onpointerdown: (event: PointerEvent) => event.preventDefault(),
            onclick: () => {
              choose(i);
              // On touch the keyboard is no longer needed, and it covers the label.
              if (matchMedia('(pointer: coarse)').matches) input.blur();
            },
          },
          el('strong', {}, designation(r, UI)),
          el('span', {}, [partName(r, UI), r.standard].filter(Boolean).join(', ')),
          el('small', {}, materialText(r, UI)),
        );
      }),
    );
    list.hidden = results.length === 0;
    none.hidden = results.length > 0;
    setOpen(input.value.trim() !== '');
    if (results.length > 0) mark(0);
  }

  input.addEventListener('input', lookUp);
  input.addEventListener('focus', () => input.select());
  input.addEventListener('blur', () => setOpen(false));
  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isOpen()) return lookUp();
      if (results.length > 0) mark((active + (event.key === 'ArrowDown' ? 1 : results.length - 1)) % results.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      // Holding Enter must not print right away.
      if (event.repeat) return;
      if (isOpen()) choose(active);
      else if (chosen && same(chosen, getState().sel)) print();
      else lookUp();
    } else if (event.key === 'Escape') {
      if (isOpen()) setOpen(false);
      else input.value = '';
    }
  });

  document.addEventListener('keydown', (event) => {
    const target = event.target as HTMLElement;
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
    if (target.closest('input, select, textarea, dialog')) return;
    event.preventDefault();
    input.focus();
  });
  subscribe(() => (ready.hidden = isOpen() || !chosen || !same(chosen, getState().sel)));

  // On a phone the keyboard would cover the choices, so there the field waits for a tap.
  if (matchMedia('(pointer: fine)').matches) queueMicrotask(() => input.focus());
  return root;
}
