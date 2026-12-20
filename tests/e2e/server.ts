import { test as base } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Address, PrinterConfig, Settings } from '../../src/core/api.ts';
import { createApp } from '../../src/server/app.ts';
import { NetworkPrinter } from '../../src/server/printing/network.ts';
import { Store } from '../../src/server/store.ts';
import { startFakePrinter } from '../server/fake-printer.ts';
import type { FakePrinter, FakePrinterOptions } from '../server/fake-printer.ts';

export interface TestApp {
  url: string;
  store: Store;
  printer: FakePrinter;
  /** Stops the page and the server, as if the program was closed. */
  stop(): Promise<void>;
  useSettings(patch: Partial<Settings>): Promise<void>;
}

export const ZD: PrinterConfig = {
  id: 'zd', name: 'ZD420t', kind: 'network', address: '127.0.0.1', dpi: 203, lastSize: '50x25', shiftX: 0, shiftY: 0,
};
export const GK: PrinterConfig = { ...ZD, id: 'gk', name: 'GK420t', kind: 'windows', address: 'ZDesigner GK420t' };
export const ADDRESSES: Address[] = [
  { label: 'Ethernet', url: 'http://10.0.0.5:4912', preferred: false },
  { label: 'Wi-Fi', url: 'http://192.168.1.20:4912', preferred: true },
];

export const test = base.extend<{ app: TestApp; fake: FakePrinterOptions }>({
  /** Behaviour of the fake printer: test.use({ fake: … }) */
  fake: [{}, { option: true }],
  app: async ({ fake }, use) => {
    const dir = await mkdtemp(join(tmpdir(), 'e2e-'));
    const store = await Store.open(dir);
    await store.saveSettings({ printers: [ZD, GK], defaultPrinterId: 'zd', driveDefaults: {} });
    const printer = await startFakePrinter(fake);
    const server = createApp({
      store,
      webDir: fileURLToPath(new URL('../../dist/web', import.meta.url)),
      hosts: () => ['127.0.0.1'],
      accepts: () => true,
      addresses: () => ADDRESSES,
      usb: true,
      listQueues: async () => ['OneNote', 'ZDesigner GK420t'],
      transportFor: (p) =>
        p.kind === 'network'
          ? new NetworkPrinter({ host: p.address, port: p.address === '127.0.0.1' ? printer.port : 1, pollMs: 20, connectMs: 500 })
          : { print: async () => ({ confirmed: false }), detect: async () => null },
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    let running = true;
    const stop = async () => {
      if (!running) return;
      running = false;
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
    };
    await use({
      url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`,
      store,
      printer,
      stop,
      useSettings: (patch) => store.saveSettings({ ...store.settings(), ...patch }),
    });
    await stop();
    await printer.close();
    // A late write to the history can still be going on, so the deletion is tried again.
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  },
});
export { expect } from '@playwright/test';
