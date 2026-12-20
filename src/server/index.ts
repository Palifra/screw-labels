import { hostname, networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { isHomePeer, listAddresses, parsePeers, realInterfaces } from './addresses.ts';
import { createApp } from './app.ts';
import { dataDir } from './data-dir.ts';
import { logToFile } from './log.ts';
import { openBrowser } from './open-browser.ts';
import { NetworkPrinter } from './printing/network.ts';
import { WindowsPrinter, listWindowsPrinters } from './printing/windows.ts';
import { Store } from './store.ts';

const PORT = Number(process.env.SCREW_LABELS_PORT) || 4912;
const URL_HERE = `http://localhost:${PORT}`;
/** With --open the page is shown as well; a program that is already running is enough for that. */
const open = process.argv.includes('--open');
const dir = dataDir();

const isRunning = () =>
  fetch(`${URL_HERE}/api/state`, { signal: AbortSignal.timeout(5000) }).then((r) => r.ok, () => false);

if (open && (await isRunning())) {
  openBrowser(URL_HERE);
  process.exit(0);
}

logToFile(dir);
const allowed = parsePeers(process.env.SCREW_LABELS_ALLOW);
const links = () => realInterfaces(networkInterfaces());
const addresses = () => listAddresses(links(), PORT);
const name = hostname();
const server = createApp({
  store: await Store.open(dir),
  webDir: fileURLToPath(new URL('../../dist/web', import.meta.url)),
  hosts: () => ['localhost', '127.0.0.1', name, `${name}.local`, ...addresses().map((a) => new URL(a.url).hostname)],
  accepts: (local, remote) => isHomePeer(links(), local, remote, allowed),
  addresses,
  usb: process.platform === 'win32',
  transportFor: (p) => (p.kind === 'network' ? new NetworkPrinter({ host: p.address }) : new WindowsPrinter(p.address)),
  listQueues: () => listWindowsPrinters(),
});

server.on('error', async (error: NodeJS.ErrnoException) => {
  // Two starts at the same moment: the other one won, and its page is the right one.
  if (open && error.code === 'EADDRINUSE' && (await isRunning())) openBrowser(URL_HERE);
  else
    console.error(
      error.code === 'EADDRINUSE' ? `Port ${PORT} is in use. The program is probably already running.` : error.message,
    );
  process.exit(1);
});
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Screw Labels: ${URL_HERE}`);
  console.log(`Data: ${dir}`);
  if (allowed.length > 0) console.log(`Also allowed: ${allowed.join(', ')}`);
  if (open) openBrowser(URL_HERE);
});
// In a container the program is process 1, which ignores these signals unless told otherwise.
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.on(signal, () => process.exit(0));
