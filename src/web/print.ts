import type { PrinterConfig } from '../core/api.ts';
import { textsFor } from '../core/i18n.ts';
import type { Lang } from '../core/i18n.ts';
import { LABEL_SIZES, renderLabel } from '../core/label.ts';
import type { Label, LabelSize } from '../core/label.ts';
import { designation } from '../core/names.ts';
import { DEFAULT_SELECTION, pinDrive, resolve } from '../core/selection.ts';
import { renderTestLabel } from '../core/test-label.ts';
import type { Selection } from '../core/types.ts';
import { MAX_QTY } from '../core/zpl.ts';
import { ApiError, loadState, sendPrint } from './api.ts';
import { el, selectField, uid } from './dom.ts';
import { UI, t } from './lang.ts';
import { showNotice } from './notice.ts';
import { rasterize } from './raster.ts';
import { activePrinter, current, getState, labelTexts, receive, subscribe, update } from './state.ts';

/** One job at a time: a second tap on “Print” does nothing. */
let busy = false;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

interface Job {
  jobId: string;
  selection: Selection;
  size: LabelSize;
  qty: number;
  lang: Lang;
  test?: true;
}

async function send(printer: PrinterConfig, label: Label, job: Job, name: string): Promise<string> {
  const { bitmap } = await rasterize(label, printer.dpi);
  const reply = await sendPrint({
    ...job,
    printerId: printer.id,
    bitmap: { width: bitmap.width, height: bitmap.height, data: toBase64(bitmap.data) },
  });
  // The label has come out; if refreshing the history fails, that is not a printing error.
  await loadState().then(receive).catch(console.error);
  return t(reply.confirmed ? 'print.done' : 'print.sent', { name });
}

/**
 * Prints and writes the selection to the history. selection must be pinned to the catalogue (pinDrive):
 * the saved default bits do not apply here, so that “Print again” always gives the same label.
 */
export async function printLabel(
  selection: Selection,
  size: LabelSize,
  qty: number,
  lang: Lang = labelTexts().lang,
  jobId = uid('j'),
): Promise<void> {
  const printer = activePrinter();
  if (busy || !printer) return;
  busy = true;
  const r = resolve(selection);
  const name = designation(r, UI);
  showNotice({ kind: 'busy', text: t('print.busyWith', { name }) });
  update({});
  try {
    const label = renderLabel(r, size, textsFor(lang));
    showNotice({ kind: 'ok', text: await send(printer, label, { jobId, selection, size, qty, lang }, UI.count(name, qty)) });
  } catch (error) {
    const sent = error instanceof ApiError && error.sent;
    // When the answer did not arrive, the same job number prevents printing twice.
    const again = error instanceof ApiError && error.lost ? jobId : undefined;
    // The name is on the button, because the selection on the screen may already be for another box.
    const retry = { text: t('print.retry', { name }), run: () => void printLabel(selection, size, qty, lang, again) };
    // When a part has already come out, repeating the whole series would make extra labels.
    showNotice({ kind: 'error', text: (error as Error).message, ...(sent ? {} : { action: retry }) });
  } finally {
    busy = false;
    update({});
  }
}

/** Prints a test label and returns the message for the settings. */
export async function printTest(printer: PrinterConfig): Promise<string> {
  if (busy) throw new Error(t('print.wait'));
  busy = true;
  update({});
  try {
    const size = printer.lastSize;
    const job: Job = { jobId: uid('j'), selection: DEFAULT_SELECTION, size, qty: 1, lang: labelTexts().lang, test: true };
    return await send(printer, renderTestLabel(size), job, t('print.test', { size: LABEL_SIZES[size].name }));
  } finally {
    busy = false;
    update({});
  }
}

const confirmDialog = el('dialog', { 'aria-label': t('print.rollTitle'), class: 'confirm' });

function askForRoll(size: LabelSize): Promise<boolean> {
  return new Promise((done) => {
    const close = (answer: boolean) => {
      confirmDialog.onclose = null;
      confirmDialog.close();
      done(answer);
    };
    confirmDialog.replaceChildren(
      el('p', {}, t('print.rollAsk', { size: LABEL_SIZES[size].name })),
      el(
        'div',
        { class: 'actions' },
        el('button', { type: 'button', class: 'plain strong', onclick: () => close(true) }, t('print.go')),
        el('button', { type: 'button', class: 'plain', onclick: () => close(false) }, t('print.cancel')),
      ),
    );
    confirmDialog.onclose = () => done(false);
    confirmDialog.showModal();
  });
}

export async function reprint(selection: Selection, size: LabelSize, lang?: Lang): Promise<void> {
  const printer = activePrinter();
  if (busy || !printer) return;
  if (printer.lastSize !== size && !(await askForRoll(size))) return;
  await printLabel(selection, size, 1, lang);
}

/** The “Printer” field, the number of labels and the main button. */
export function mountPrint(openSettings: (addNew: boolean) => void) {
  const printer = selectField<string>(t('print.printer'), (id) => {
    const chosen = getState().settings.printers.find((p) => p.id === id)!;
    update({ printerId: id, size: chosen.lastSize });
  });
  const qtyError = el('p', { class: 'error', role: 'alert' }, t('print.badQty', { max: MAX_QTY }));
  const qty = el('input', {
    id: 'qty',
    type: 'number',
    min: 1,
    max: MAX_QTY,
    step: 1,
    inputmode: 'numeric',
    value: 1,
    oninput: () => update({ qty: qty.value === '' ? Number.NaN : Number(qty.value) }),
  });
  const step = (by: number) => () => {
    const now = Number.isFinite(getState().qty) ? Math.round(getState().qty) : 1;
    qty.value = String(Math.min(MAX_QTY, Math.max(1, now + by)));
    update({ qty: Number(qty.value) });
  };
  const qtyField = el(
    'div',
    { class: 'qty' },
    el('label', { for: 'qty' }, t('print.qty')),
    el('button', { type: 'button', 'aria-label': t('print.less'), onclick: step(-1) }, '−'),
    qty,
    el('button', { type: 'button', 'aria-label': t('print.more'), onclick: step(1) }, '+'),
  );
  const go = el('button', { type: 'button', class: 'go', 'aria-describedby': 'blocked' });
  const blocked = el('p', { class: 'blocked', id: 'blocked', 'data-testid': 'blocked', hidden: true });
  go.addEventListener('click', () => {
    if (!activePrinter()) return openSettings(true);
    const { sel, size, qty: n, settings } = getState();
    void printLabel(pinDrive(sel, settings.driveDefaults, {}), size, n);
  });

  function render() {
    const { settings, printerId, qty: n, loaded } = getState();
    const none = settings.printers.length === 0 && loaded;
    printer.root.hidden = settings.printers.length === 0;
    printer.update(settings.printers.map((p) => ({ value: p.id, text: p.name })), printerId);
    const validQty = Number.isInteger(n) && n >= 1 && n <= MAX_QTY;
    qty.setAttribute('aria-invalid', String(!validQty));
    if (validQty) qtyError.remove();
    else if (!qtyError.isConnected) qtyField.append(qtyError);
    const text = none ? t('settings.add') : busy ? t('print.busy') : t('print.go');
    if (go.textContent !== text) go.textContent = text;
    const { errors } = current();
    const reason = errors[0] ? UI.say(errors[0].message) : '';
    blocked.textContent = reason;
    blocked.hidden = none || reason === '';
    go.disabled = !none && (busy || !validQty || !activePrinter() || errors.length > 0);
  }
  subscribe(render);
  render();
  return { printer: printer.root, qty: qtyField, go, blocked, dialog: confirmDialog };
}
