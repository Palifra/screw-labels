import { EMPTY_SETTINGS } from '../core/api.ts';
import type { Address, AppData, HistoryEntry, PrinterConfig, Settings } from '../core/api.ts';
import type { Dpi } from '../core/bitmap.ts';
import { textsFor } from '../core/i18n.ts';
import type { Texts } from '../core/i18n.ts';
import type { LabelSize } from '../core/label.ts';
import { DEFAULT_SELECTION, resolve } from '../core/selection.ts';
import type { Resolved, Selection } from '../core/types.ts';
import { UI } from './lang.ts';

/** Details that open when needed: drawing, natural size and advanced sizes. */
export type Panel = 'draw' | 'real' | 'more' | null;

export interface AppState {
  sel: Selection;
  size: LabelSize;
  printerId: string | null;
  qty: number;
  panel: Panel;
  settings: Settings;
  history: HistoryEntry[];
  addresses: Address[];
  usb: boolean;
  /** Whether the settings have arrived from the server. */
  loaded: boolean;
}

let state: AppState = {
  sel: DEFAULT_SELECTION,
  size: '50x25',
  printerId: null,
  qty: 1,
  // When there is room, the drawing is there at once to check the type.
  panel: matchMedia('(min-width: 900px) and (min-height: 640px)').matches ? 'draw' : null,
  settings: EMPTY_SETTINGS,
  history: [],
  addresses: [],
  usb: false,
  loaded: false,
};
/** The last selection without errors: the drawing and the preview show it while a wrong size is being typed. */
let valid: Resolved = resolve(state.sel);
const listeners = new Set<() => void>();

export const getState = (): AppState => state;
export const current = (): Resolved => resolve(state.sel, state.settings.driveDefaults);
export const lastValid = (): Resolved => valid;

export function update(patch: Partial<AppState>): void {
  state = { ...state, ...patch };
  const r = current();
  if (r.errors.length === 0) valid = r;
  for (const listener of listeners) listener();
}

export function subscribe(listener: () => void): void {
  listeners.add(listener);
}

export const activePrinter = (): PrinterConfig | null =>
  state.settings.printers.find((p) => p.id === state.printerId) ?? null;
export const activeDpi = (): Dpi => activePrinter()?.dpi ?? 203;
/** Language of the label: its own, or the same as the program. */
export const labelTexts = (): Texts => textsFor(state.settings.labelLanguage ?? UI.lang);

/** Takes the data from the server and keeps the chosen printer if it still exists. */
export function receive(data: Pick<AppData, 'settings'> & Partial<AppData>): void {
  const kept = data.settings.printers.find((p) => p.id === state.printerId);
  const printer =
    kept ?? data.settings.printers.find((p) => p.id === data.settings.defaultPrinterId) ?? data.settings.printers[0];
  update({
    ...data,
    loaded: true,
    printerId: printer?.id ?? null,
    size: kept || !printer ? state.size : printer.lastSize,
  });
}
