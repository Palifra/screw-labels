import type { HistoryEntry, PrintRequest, PrintResponse, PrinterConfig } from '../core/api.ts';
import { dotsFor, toDots } from '../core/bitmap.ts';
import type { Message } from '../core/i18n.ts';
import { buildZpl } from '../core/zpl.ts';
import { HttpError } from './http.ts';
import { PrintError } from './printing/transport.ts';
import type { PrintTransport } from './printing/transport.ts';
import type { Store } from './store.ts';

const JOBS_KEPT = 200;

export interface PrintResult {
  status: number;
  reply: PrintResponse;
}

/** A message for the user; the page translates it. */
function explain(error: PrintError, printer: PrinterConfig): Message {
  const { problem, sent, remaining } = error;
  if (problem === 'unreachable') return { key: 'error.unreachable', params: { address: printer.address } };
  if (problem === 'lostAfterSend') return { key: 'error.lostAfterSend' };
  if (problem === 'queueFailed') return { key: 'error.queueFailed', params: { name: printer.name } };
  const reason: Message = { key: `error.${problem}` };
  if (!sent) return reason;
  return remaining ? { key: 'error.cancelledLeft', params: { reason, n: remaining } } : { key: 'error.cancelledCheck', params: { reason } };
}

/** Prints the jobs: one after another on the same printer, and each of them only once. */
export class PrintJobs {
  private readonly store: Store;
  private readonly transportFor: (printer: PrinterConfig) => PrintTransport;
  /** The last job of each device, so that two series do not mix. */
  private readonly queues = new Map<string, Promise<unknown>>();
  /** The latest jobs, so that a request repeated after a broken connection gets the same answer. */
  private readonly jobs = new Map<string, Promise<PrintResult>>();

  constructor(store: Store, transportFor: (printer: PrinterConfig) => PrintTransport) {
    this.store = store;
    this.transportFor = transportFor;
  }

  submit(request: PrintRequest): Promise<PrintResult> {
    const { jobId } = request;
    const known = this.jobs.get(jobId);
    if (known) return known;
    const job = this.print(request);
    this.jobs.set(jobId, job);
    const forget = () => void this.jobs.delete(jobId);
    // When nothing has left for the printer, the job may be repeated.
    job.then(({ reply }) => {
      if (!reply.ok && !reply.sent) forget();
    }, forget);
    if (this.jobs.size > JOBS_KEPT) this.jobs.delete(this.jobs.keys().next().value!);
    return job;
  }

  private async print(request: PrintRequest): Promise<PrintResult> {
    const { size, qty, selection, lang } = request;
    const printer = this.store.settings().printers.find((p) => p.id === request.printerId);
    if (!printer) throw new HttpError(400, 'error.noPrinter');
    const { width, height } = dotsFor(size, printer.dpi);
    if (request.bitmap.width !== width || request.bitmap.height !== height)
      throw new HttpError(409, 'error.stalePage');

    const zpl = buildZpl(
      { width, height, data: Buffer.from(request.bitmap.data, 'base64') },
      { qty, shiftX: toDots(printer.shiftX, printer.dpi), shiftY: toDots(printer.shiftY, printer.dpi) },
    );
    let confirmed: boolean;
    try {
      ({ confirmed } = await this.inQueue(printer, () => this.transportFor(printer).print(zpl, qty)));
    } catch (problem) {
      // An unexpected error: it is not known whether anything came out.
      if (!(problem instanceof PrintError)) console.error(problem);
      const error = problem instanceof PrintError ? problem : new PrintError('lostAfterSend', true);
      return { status: 502, reply: { ok: false, message: explain(error, printer), sent: error.sent } };
    }

    // The label has already come out: a failed write must not look like a failed print.
    let entry: HistoryEntry | null = null;
    try {
      await this.rememberRoll(printer.id, size);
      if (!request.test) entry = await this.store.addHistory({ selection, size, qty, printerName: printer.name, lang });
    } catch (error) {
      console.error('The history was not saved:', error);
    }
    return { status: 200, reply: { ok: true, confirmed, entry } };
  }

  /** The same device can be entered twice, for example for two rolls, so the queue goes by address. */
  private inQueue<T>(printer: PrinterConfig, work: () => Promise<T>): Promise<T> {
    const key = `${printer.kind}:${printer.address.toLowerCase()}`;
    const job = (this.queues.get(key) ?? Promise.resolve()).then(work);
    this.queues.set(key, job.catch(() => {}));
    return job;
  }

  private async rememberRoll(id: string, size: PrintRequest['size']): Promise<void> {
    if (!this.store.settings().printers.some((p) => p.id === id && p.lastSize !== size)) return;
    await this.store.updateSettings((now) => ({
      ...now,
      printers: now.printers.map((p) => (p.id === id ? { ...p, lastSize: size } : p)),
    }));
  }
}
