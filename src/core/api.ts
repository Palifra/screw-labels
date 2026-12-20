import type { Dpi } from './bitmap.ts';
import type { Lang, Message } from './i18n.ts';
import type { LabelSize } from './label.ts';
import type { DriveDefaults, Selection } from './types.ts';

export interface PrinterConfig {
  id: string;
  name: string;
  kind: 'network' | 'windows';
  /** IP address, or the name of a Windows printer. */
  address: string;
  dpi: Dpi;
  /** Size of the last print, for the reminder about the roll. */
  lastSize: LabelSize;
  /** Shift of the print in mm; positive is right and down. */
  shiftX: number;
  shiftY: number;
}

/** Largest shift of the print, in mm. */
export const MAX_SHIFT = 5;

/** IP address or name of a device in the network, without a port and without a path. */
export const isNetworkAddress = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= 253 && /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/i.test(v);

export interface Settings {
  printers: PrinterConfig[];
  defaultPrinterId: string | null;
  driveDefaults: DriveDefaults;
  /** Language for a device that has no choice of its own yet. */
  language?: Lang;
  /** Language of the labels; when absent, the same as the program. */
  labelLanguage?: Lang;
}

export const EMPTY_SETTINGS: Settings = { printers: [], defaultPrinterId: null, driveDefaults: {} };

export interface HistoryEntry {
  id: string;
  /** ISO time. */
  at: string;
  selection: Selection;
  size: LabelSize;
  qty: number;
  printerName: string;
  /** Language of the printed label, so that “Print again” gives the same one. */
  lang?: Lang;
}

export interface Address {
  /** Name of the network link, for example “Wi-Fi”. */
  label: string;
  url: string;
  preferred: boolean;
}

export interface AppData {
  settings: Settings;
  history: HistoryEntry[];
  addresses: Address[];
  /** Whether the program can print on a USB printer; so far only on Windows. */
  usb: boolean;
}

export interface PrintRequest {
  /** The same number is the same job: the server does not print it twice. */
  jobId: string;
  printerId: string;
  size: LabelSize;
  qty: number;
  selection: Selection;
  lang: Lang;
  /** data is base64 of a 1-bit image, see Bitmap. */
  bitmap: { width: number; height: number; data: string };
  /** Test label: it does not go into the history. */
  test?: true;
}

export type PrintResponse =
  | { ok: true; confirmed: boolean; entry: HistoryEntry | null }
  | { ok: false; message: Message; sent: boolean };
