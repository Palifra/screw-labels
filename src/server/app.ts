import { createServer } from 'node:http';
import type { IncomingMessage, Server } from 'node:http';
import { isNetworkAddress } from '../core/api.ts';
import type { Message } from '../core/i18n.ts';
import type { Address, AppData, PrinterConfig } from '../core/api.ts';
import { HttpError, readJson } from './http.ts';
import { PrintJobs } from './print-jobs.ts';
import type { PrintTransport } from './printing/transport.ts';
import { sendFile } from './static.ts';
import type { Store } from './store.ts';
import { isDriveDefault, isLanguageChoice, isPrintRequest, isPrinter } from './validate.ts';

export interface AppOptions {
  store: Store;
  webDir: string;
  /** Names and addresses of this computer that may be used to reach it; without VPN. */
  hosts: () => string[];
  /** Whether the connection comes from this computer or from the home network. */
  accepts: (localAddress: string, remoteAddress: string) => boolean;
  addresses: () => Address[];
  usb: boolean;
  transportFor: (printer: PrinterConfig) => PrintTransport;
  listQueues: () => Promise<string[]>;
}

interface Reply {
  status: number;
  reply: unknown;
}
const ok = (reply: unknown): Reply => ({ status: 200, reply });

/** One field of a body that should be an object; undefined when it is missing. */
const field = (body: unknown, name: string): unknown => (body as Record<string, unknown> | null)?.[name];

export function createApp(o: AppOptions): Server {
  const { store } = o;
  const jobs = new PrintJobs(store, o.transportFor);

  function checkSource(req: IncomingMessage) {
    // The server listens on every link, so the address that the request arrived at is checked apart from Host.
    if (!o.accepts(req.socket.localAddress ?? '', req.socket.remoteAddress ?? ''))
      throw new HttpError(403, 'error.homeOnly');
    const host = req.headers.host ?? '';
    const name = host.replace(/:\d+$/, '').toLowerCase();
    if (!o.hosts().some((h) => h.toLowerCase() === name)) throw new HttpError(403, 'error.unknownHost');
    const origin = req.headers.origin;
    if (origin !== undefined && origin !== `http://${host}`) throw new HttpError(403, 'error.otherSite');
  }

  /** A name like \\\\server\\printer would make Windows sign in to that server, so only installed printers count. */
  async function checkQueue(printer: PrinterConfig) {
    if (printer.kind !== 'windows') return;
    const known = store.settings().printers.some((p) => p.kind === 'windows' && p.address === printer.address);
    if (known || (await o.listQueues()).includes(printer.address)) return;
    throw new HttpError(400, 'error.notInstalled', { name: printer.address });
  }

  const routes: Record<string, (req: IncomingMessage) => Promise<Reply>> = {
    async 'GET /api/state'() {
      const data: AppData = { settings: store.settings(), history: store.history(), addresses: o.addresses(), usb: o.usb };
      return ok(data);
    },

    async 'PUT /api/printers'(req) {
      const printer = await readJson(req);
      if (!isPrinter(printer)) throw new HttpError(400, 'error.request');
      await checkQueue(printer);
      return ok(
        await store.updateSettings((now) => ({
          ...now,
          printers: now.printers.some((p) => p.id === printer.id)
            ? now.printers.map((p) => (p.id === printer.id ? printer : p))
            : [...now.printers, printer],
          defaultPrinterId: now.defaultPrinterId ?? printer.id,
        })),
      );
    },

    async 'DELETE /api/printers'(req) {
      const id = field(await readJson(req), 'id');
      return ok(
        await store.updateSettings((now) => {
          const printers = now.printers.filter((p) => p.id !== id);
          const kept = printers.some((p) => p.id === now.defaultPrinterId);
          return { ...now, printers, defaultPrinterId: kept ? now.defaultPrinterId : (printers[0]?.id ?? null) };
        }),
      );
    },

    async 'PUT /api/default-printer'(req) {
      const id = field(await readJson(req), 'id');
      const printer = store.settings().printers.find((p) => p.id === id);
      if (!printer) throw new HttpError(400, 'error.noPrinter');
      return ok(await store.updateSettings((now) => ({ ...now, defaultPrinterId: printer.id })));
    },

    async 'PUT /api/drive-default'(req) {
      const body = await readJson(req);
      if (!isDriveDefault(body)) throw new HttpError(400, 'error.request');
      const { key, value } = body;
      return ok(
        await store.updateSettings((now) => {
          const { [key]: _old, ...others } = now.driveDefaults;
          return { ...now, driveDefaults: value === null ? others : { ...others, [key]: value } };
        }),
      );
    },

    async 'PUT /api/language'(req) {
      const body = await readJson(req);
      if (!isLanguageChoice(body)) throw new HttpError(400, 'error.request');
      return ok(
        await store.updateSettings((now) => {
          const next = { ...now, ...(body.language ? { language: body.language } : {}) };
          if (body.labelLanguage === null) delete next.labelLanguage;
          else if (body.labelLanguage) next.labelLanguage = body.labelLanguage;
          return next;
        }),
      );
    },

    async 'GET /api/windows-printers'() {
      return ok(await o.listQueues());
    },

    async 'POST /api/printers/detect'(req) {
      const address = field(await readJson(req), 'address');
      if (!isNetworkAddress(address)) throw new HttpError(400, 'printer.badIp');
      const found = await o
        .transportFor({ id: '', name: '', kind: 'network', address, dpi: 203, lastSize: '50x25', shiftX: 0, shiftY: 0 })
        .detect();
      if (!found) throw new HttpError(404, 'error.notFoundAt', { address });
      return ok(found);
    },

    async 'POST /api/print'(req) {
      const body = await readJson(req);
      if (!isPrintRequest(body)) throw new HttpError(400, 'error.request');
      return jobs.submit(body);
    },
  };

  async function api(req: IncomingMessage, path: string): Promise<Reply> {
    const route = `${req.method} ${path}`;
    if (!Object.hasOwn(routes, route)) throw new HttpError(404, 'error.notFound');
    return routes[route]!(req);
  }

  return createServer((req, res) => {
    const path = (req.url ?? '/').split('?')[0]!;
    const send = ({ status, reply }: Reply) => {
      if (!req.complete) req.resume();
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(JSON.stringify(reply));
    };
    (async () => {
      checkSource(req);
      if (path.startsWith('/api/')) send(await api(req, path));
      else if (req.method === 'GET') await sendFile(o.webDir, path, res);
      else throw new HttpError(405, 'error.request');
    })().catch((error: unknown) => {
      const known = error instanceof HttpError;
      if (!known) console.error(error);
      const message: Message = known ? error.text : { key: 'error.program' };
      send({ status: known ? error.status : 500, reply: { ok: false, message, sent: false } });
    });
  });
}
