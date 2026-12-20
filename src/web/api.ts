import type { AppData, PrintRequest, PrintResponse, PrinterConfig, Settings } from '../core/api.ts';
import type { Dpi } from '../core/bitmap.ts';
import type { Lang, Message } from '../core/i18n.ts';
import { UI, t } from './lang.ts';
import { receive } from './state.ts';

export class ApiError extends Error {
  /** true when labels have already left for the printer. */
  readonly sent: boolean;
  /** true when the answer did not arrive, so it is not known what the server did. */
  readonly lost: boolean;
  constructor(message: string, o: { sent?: boolean; lost?: boolean } = {}) {
    super(message);
    this.sent = o.sent ?? false;
    this.lost = o.lost ?? false;
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError(t('error.offline'), { lost: true });
  }
  const reply: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const { message, sent } = (reply ?? {}) as { message?: Message; sent?: boolean };
    throw new ApiError(message ? UI.say(message) : t('error.program'), { sent });
  }
  return reply as T;
}

export const loadState = () => call<AppData>('GET', '/api/state');
export const listQueues = () => call<string[]>('GET', '/api/windows-printers');
export const detectPrinter = (address: string) =>
  call<{ model: string; dpi: Dpi }>('POST', '/api/printers/detect', { address });
export const sendPrint = (job: PrintRequest) =>
  call<Extract<PrintResponse, { ok: true }>>('POST', '/api/print', job);

/** Every change is sent on its own, so that an old page on another device does not erase newer settings. */
async function changeSettings(method: string, path: string, body: unknown): Promise<void> {
  receive({ settings: await call<Settings>(method, path, body) });
}
export const savePrinter = (printer: PrinterConfig) => changeSettings('PUT', '/api/printers', printer);
export const removePrinter = (id: string) => changeSettings('DELETE', '/api/printers', { id });
export const setDefaultPrinter = (id: string) => changeSettings('PUT', '/api/default-printer', { id });
export const saveDriveDefault = (key: string, value: number | null) =>
  changeSettings('PUT', '/api/drive-default', { key, value });

/** labelLanguage: null means “same as the program”. */
export const saveLanguage = async (choice: { language?: Lang; labelLanguage?: Lang | null }): Promise<void> => {
  receive({ settings: await call<Settings>('PUT', '/api/language', choice) });
};
