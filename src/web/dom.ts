type Child = Node | string | null | undefined;
type Attrs = Record<string, string | number | boolean | null | undefined | ((e: never) => void)>;

/** A different id on every call. crypto.randomUUID is missing on an http address in a home network. */
export const uid = (prefix: string) =>
  `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;

/** Makes an element. Text always goes in as text, never as HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value as EventListener);
    else if (value === true) node.setAttribute(key, '');
    else if (value !== false && value !== null && value !== undefined) node.setAttribute(key, String(value));
  }
  node.append(...children.filter((c): c is Node | string => c !== null && c !== undefined));
  return node;
}

/** SVG from the core; it holds no text typed by a user. */
export function drawing(svg: string): Node {
  const holder = document.createElement('template');
  holder.innerHTML = svg;
  return holder.content;
}

/** Replaces the drawing only when it differs, so that focus and a touch in progress are not lost for nothing. */
export function drawingSlot(root: HTMLElement): (svg: string) => boolean {
  let shown = '';
  return (svg) => {
    if (svg === shown) return false;
    shown = svg;
    root.replaceChildren(drawing(svg));
    return true;
  };
}

export interface Choice<T> {
  value: T;
  text: string;
  /** SVG sign before the text. */
  icon?: string;
  /** Second line. */
  detail?: string;
}

/**
 * A group of buttons of which one is chosen. While the choices are the same the buttons stay
 * in the document, so focus is not lost.
 */
export function choiceGroup<T extends string | number>(label: string, className: string, onPick: (value: T) => void) {
  const root = el('div', { role: 'group', 'aria-label': label, class: className });
  let signature = '';
  let buttons = new Map<T, HTMLButtonElement>();
  return {
    root,
    button: (value: T) => buttons.get(value),
    update(choices: Choice<T>[], selected: T | null, name = label) {
      root.setAttribute('aria-label', name);
      const next = JSON.stringify(choices);
      if (next !== signature) {
        signature = next;
        buttons = new Map(
          choices.map((c) => [
            c.value,
            el(
              'button',
              { type: 'button', 'aria-label': c.detail ? `${c.text}, ${c.detail}` : null, onclick: () => onPick(c.value) },
              c.icon ? drawing(c.icon) : null,
              el('span', {}, c.text, c.detail ? el('small', {}, c.detail) : null),
            ),
          ]),
        );
        root.replaceChildren(...buttons.values());
      }
      for (const [value, button] of buttons) button.setAttribute('aria-pressed', String(value === selected));
    },
  };
}

/** A select whose options change only when they differ. */
export function selectField<T extends string>(label: string, onPick: (value: T) => void) {
  const id = uid('f-');
  const select = el('select', { id, onchange: () => onPick(select.value as T) });
  const root = el('div', { class: 'field' }, el('label', { for: id }, label), select);
  let signature = '';
  return {
    root,
    select,
    update(options: { value: T; text: string }[], selected: T | null) {
      const next = JSON.stringify(options);
      if (next !== signature) {
        signature = next;
        select.replaceChildren(...options.map((o) => el('option', { value: o.value }, o.text)));
      }
      if (selected !== null) select.value = selected;
    },
  };
}
