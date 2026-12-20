import { MAX_SHIFT, isNetworkAddress } from '../core/api.ts';
import type { PrinterConfig } from '../core/api.ts';
import { LABEL_SIZES } from '../core/label.ts';
import type { LabelSize } from '../core/label.ts';
import { parseDecimal } from '../core/selection.ts';
import { detectPrinter, listQueues, removePrinter, savePrinter, setDefaultPrinter } from './api.ts';
import { el, selectField, uid } from './dom.ts';
import { mm, t } from './lang.ts';
import { printTest } from './print.ts';
import { getState, update } from './state.ts';

const signed = (text: string): number | null => {
  const typed = text.trim().replace('−', '-');
  const value = parseDecimal(typed.replace(/^-/, ''));
  return value === null ? null : typed.startsWith('-') ? -value : value;
};

export const blankPrinter = (): PrinterConfig => ({
  id: uid('p'),
  name: '',
  kind: 'network',
  address: '',
  dpi: 203,
  lastSize: '50x25',
  shiftX: 0,
  shiftY: 0,
});

function input(label: string, value: string, attrs: Record<string, string> = {}) {
  const id = uid('s-');
  const node = el('input', { id, type: 'text', autocomplete: 'off', value, ...attrs });
  return { node, root: el('div', { class: 'field' }, el('label', { for: id }, label), node) };
}

/**
 * Card of one printer. fresh: not saved yet.
 * onChange is called when the settings on the server changed, or when the change failed.
 */
export function printerCard(p: PrinterConfig, fresh: boolean, onChange: () => void): HTMLElement {
  const status = el('p', { role: 'status' });
  const error = el('p', { role: 'alert', class: 'error' });
  const say = (text: string) => {
    status.textContent = text;
    error.remove();
  };
  const fail = (text: string) => {
    status.textContent = '';
    error.textContent = text;
    card.append(error);
  };

  const name = input(t('printer.name'), p.name, { maxlength: '40' });
  const kind = selectField<PrinterConfig['kind']>(t('printer.kind'), () => void showKind());
  kind.update([{ value: 'network', text: t('printer.network') }, { value: 'windows', text: t('printer.usb') }], p.kind);
  kind.root.hidden = !getState().usb && p.kind === 'network';
  const ip = input(t('printer.ip'), p.kind === 'network' ? p.address : '', { placeholder: '192.168.1.50' });
  const queue = selectField<string>(t('printer.queue'), () => {});
  if (p.kind === 'windows') queue.update([{ value: p.address, text: p.address }], p.address);
  const dpi = selectField<'203' | '300'>(t('printer.dpi'), () => {});
  dpi.update([{ value: '203', text: '203 dpi' }, { value: '300', text: '300 dpi' }], p.dpi === 300 ? '300' : '203');
  const roll = selectField<LabelSize>(t('printer.roll'), () => {});
  roll.update((Object.keys(LABEL_SIZES) as LabelSize[]).map((v) => ({ value: v, text: LABEL_SIZES[v].name })), p.lastSize);
  const shiftX = input(t('printer.right'), mm(p.shiftX), { placeholder: 'mm' });
  const shiftY = input(t('printer.down'), mm(p.shiftY), { placeholder: 'mm' });

  /** The detection in progress; saving waits for it, so that an old resolution is not written. */
  let detecting: Promise<void> = Promise.resolve();
  ip.node.addEventListener('change', () => void (detecting = detect()));
  async function detect() {
    const address = ip.node.value.trim();
    if (!address) return;
    const stillSame = () => ip.node.value.trim() === address;
    say(t('printer.looking'));
    try {
      const found = await detectPrinter(address);
      if (!stillSame()) return;
      dpi.select.value = String(found.dpi);
      say(t('printer.found', { model: found.model }));
    } catch (problem) {
      if (stillSame()) fail((problem as Error).message);
    }
  }

  async function showKind() {
    const usb = kind.select.value === 'windows';
    ip.root.hidden = usb;
    queue.root.hidden = !usb;
    if (!usb) return;
    try {
      const names = await listQueues();
      const now = queue.select.value;
      queue.update(names.map((n) => ({ value: n, text: n })), names.includes(now) ? now : (names[0] ?? null));
      if (names.length === 0) fail(t('printer.noQueues'));
    } catch (problem) {
      fail((problem as Error).message);
    }
  }

  /** Reads the fields; null with a message when something is not valid. */
  function read(): PrinterConfig | null {
    const x = signed(shiftX.node.value);
    const y = signed(shiftY.node.value);
    const usb = kind.select.value === 'windows';
    const address = usb ? queue.select.value : ip.node.value.trim();
    let problem = '';
    if (!name.node.value.trim()) problem = t('printer.needName');
    else if (!address) problem = t(usb ? 'printer.needQueue' : 'printer.needIp');
    else if (!usb && !isNetworkAddress(address)) problem = t('printer.badIp');
    else if (x === null || y === null || Math.abs(x) > MAX_SHIFT || Math.abs(y) > MAX_SHIFT)
      problem = t('printer.badShift', { max: MAX_SHIFT });
    if (problem) {
      fail(problem);
      return null;
    }
    return {
      id: p.id,
      name: name.node.value.trim(),
      kind: usb ? 'windows' : 'network',
      address,
      dpi: dpi.select.value === '300' ? 300 : 203,
      lastSize: roll.select.value as LabelSize,
      shiftX: x!,
      shiftY: y!,
    };
  }

  async function save(): Promise<PrinterConfig | null> {
    await detecting;
    const next = read();
    if (!next) return null;
    await savePrinter(next);
    // The chosen printer now prints on the roll that was just given.
    if (getState().printerId === next.id) update({ size: next.lastSize });
    fresh = false;
    card.setAttribute('aria-label', next.name);
    onChange();
    return next;
  }

  const buttons: HTMLButtonElement[] = [];
  const action = (text: string, run: () => Promise<void>) => {
    const button = el('button', { type: 'button', class: 'plain' }, text);
    button.addEventListener('click', async () => {
      for (const b of buttons) b.disabled = true;
      try {
        await run();
      } catch (problem) {
        fail((problem as Error).message);
      } finally {
        for (const b of buttons) b.disabled = false;
      }
    });
    buttons.push(button);
    return button;
  };

  const isDefault = el('input', { type: 'radio', name: 'default-printer', value: p.id, id: `d-${p.id}` });
  isDefault.addEventListener('change', () => {
    setDefaultPrinter(p.id)
      .catch((problem: Error) => fail(problem.message))
      .finally(onChange);
  });

  const card: HTMLElement = el(
    'div',
    { role: 'group', 'aria-label': p.name || t('printer.new'), class: 'printer' },
    el('div', { class: 'fields' }, name.root, kind.root, ip.root, queue.root, dpi.root, roll.root, shiftX.root, shiftY.root),
    el('div', { class: 'radio' }, isDefault, el('label', { for: `d-${p.id}` }, t('printer.default'))),
    el(
      'div',
      { class: 'actions' },
      action(t('printer.save'), async () => {
        if (await save()) say(t('printer.saved'));
      }),
      action(t('printer.testLabel'), async () => {
        const printer = await save();
        if (!printer) return;
        say(t('printer.testing'));
        say(await printTest(printer));
      }),
      action(t('printer.remove'), async () => {
        if (!fresh) await removePrinter(p.id);
        card.remove();
        onChange();
      }),
    ),
    status,
  );
  void showKind();
  return card;
}
