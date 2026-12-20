import { el } from './dom.ts';
import { getState, subscribe } from './state.ts';

export interface Notice {
  kind: 'ok' | 'error' | 'busy';
  text: string;
  action?: { text: string; run: () => void };
}

export const noticeRoot = el('div', { class: 'notice', 'data-testid': 'notice' });

export function showNotice(n: Notice | null): void {
  noticeRoot.replaceChildren();
  noticeRoot.hidden = n === null;
  if (!n) return;
  noticeRoot.dataset.kind = n.kind;
  noticeRoot.append(el('p', { role: n.kind === 'error' ? 'alert' : 'status' }, n.text));
  if (n.action) noticeRoot.append(el('button', { type: 'button', class: 'plain', onclick: n.action.run }, n.action.text));
}
showNotice(null);

/** The message about success is for the previous box, so it goes away when the next one is chosen. */
let chosen: unknown = null;
subscribe(() => {
  const { sel, size } = getState();
  const now = JSON.stringify([sel, size]);
  if (chosen !== null && chosen !== now && noticeRoot.dataset.kind === 'ok') showNotice(null);
  chosen = now;
});
