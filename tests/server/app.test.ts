import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { NetworkInterfaceInfo } from 'node:os';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import type { PrintRequest, PrinterConfig } from '../../src/core/api.ts';
import { DEFAULT_SELECTION, change } from '../../src/core/selection.ts';
import { isHomePeer, listAddresses } from '../../src/server/addresses.ts';
import { createApp } from '../../src/server/app.ts';
import { PrintError } from '../../src/server/printing/transport.ts';
import type { PrinterProblem } from '../../src/server/printing/transport.ts';
import { Store } from '../../src/server/store.ts';
import { EN } from '../texts.ts';

const zd: PrinterConfig = {
  id: 'zd', name: 'ZD420t', kind: 'network', address: '192.168.1.50', dpi: 203, lastSize: '50x50', shiftX: 0, shiftY: 0,
};
const gk: PrinterConfig = { ...zd, id: 'gk', name: 'GK420t', kind: 'windows', address: 'ZDesigner GK420t' };

let dir = '';
let store: Store;
let server: Server;
let port = 0;
let sent: { printer: string; zpl: string; qty: number }[] = [];
let accepts = (_local: string, _remote: string) => true;
let behave: (printer: PrinterConfig) => Promise<{ confirmed: boolean }> = async () => ({ confirmed: true });

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'app-'));
  await mkdir(join(dir, 'web', 'assets'), { recursive: true });
  await writeFile(join(dir, 'web', 'index.html'), '<!doctype html><title>Screw Labels</title>');
  await writeFile(join(dir, 'web', 'assets', 'a.js'), 'let a;');
  await writeFile(join(dir, 'secret.txt'), 'secret');
  store = await Store.open(join(dir, 'data'));
  await store.saveSettings({ printers: [zd, gk], defaultPrinterId: 'zd', driveDefaults: {} });
  sent = [];
  accepts = () => true;
  behave = async () => ({ confirmed: true });
  server = createApp({
    store,
    webDir: join(dir, 'web'),
    hosts: () => ['localhost', '127.0.0.1'],
    accepts: (local, remote) => accepts(local, remote),
    addresses: () => [],
    usb: true,
    listQueues: async () => ['ZDesigner GK420t'],
    transportFor: (p) => ({
      print: (zpl, qty) => {
        sent.push({ printer: p.id, zpl, qty });
        return behave(p);
      },
      detect: async () => (p.address === '192.168.1.50' ? { model: 'ZD420-300dpi', dpi: 300 } : null),
    }),
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  port = (server.address() as AddressInfo).port;
});
afterEach(async () => {
  await new Promise((done) => server.close(done));
  await rm(dir, { recursive: true, force: true });
});

interface Reply {
  status: number;
  text: string;
  json: any;
}
function call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Reply> {
  const payload = body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const req = request(
      { host: '127.0.0.1', port, method, path, agent: false, headers: { ...(payload ? { 'content-type': 'application/json', 'content-length': String(Buffer.byteLength(payload)) } : {}), ...headers } },
      (res) => {
        let text = '';
        res.setEncoding('utf8');
        res.on('data', (c) => (text += c));
        res.on('end', () => {
          let json: unknown = null;
          try {
            json = JSON.parse(text);
          } catch {
            // not JSON
          }
          resolve({ status: res.statusCode!, text, json });
        });
      },
    );
    req.on('error', reject);
    req.end(payload);
  });
}

let nextJob = 0;
const job = (p: Partial<PrintRequest> = {}): PrintRequest => ({
  jobId: `j${++nextJob}`,
  printerId: 'zd',
  size: '50x25',
  qty: 2,
  selection: DEFAULT_SELECTION,
  lang: 'en',
  bitmap: { width: 400, height: 200, data: Buffer.alloc(50 * 200, 0xff).toString('base64') },
  ...p,
});

test('successful print', async () => {
  const r = await call('POST', '/api/print', job());
  expect(r.status).toBe(200);
  expect(r.json).toMatchObject({ ok: true, confirmed: true, entry: { size: '50x25', qty: 2, printerName: 'ZD420t' } });
  expect(sent).toHaveLength(1);
  expect(sent[0]!.zpl).toContain('^PW400^LL200');
  expect(sent[0]!.zpl).toContain('^PQ2');
  expect(store.history()).toHaveLength(1);
  expect(store.settings().printers[0]!.lastSize).toBe('50x25');
  expect(store.settings().printers[1]!.lastSize).toBe('50x50');
});

test('a shift in mm becomes dots', async () => {
  await store.saveSettings({ ...store.settings(), printers: [{ ...zd, shiftX: 1.5, shiftY: -1 }] });
  await call('POST', '/api/print', job());
  expect(sent[0]!.zpl).toContain('^LS-12^LT-8');
});

test('a test label does not go into the history', async () => {
  const r = await call('POST', '/api/print', job({ test: true, qty: 1 }));
  expect(r.json).toEqual({ ok: true, confirmed: true, entry: null });
  expect(store.history()).toEqual([]);
});

test.each([
  ['unreachable', false, null, 'The printer does not answer at 192.168.1.50. Check that it is switched on.'],
  ['paperOut', false, null, 'The printer is out of labels.'],
  ['ribbonOut', false, null, 'The printer is out of ribbon.'],
  ['headOpen', false, null, 'The printer cover is open.'],
  ['paused', false, null, 'The printer is paused.'],
  ['paperOut', true, 6, 'The printer is out of labels. Printing was cancelled. 6 left.'],
  ['ribbonOut', true, 0, 'The printer is out of ribbon. Printing was cancelled. Check the last label.'],
  ['lostAfterSend', true, null, 'The connection broke after sending. Check what came out before you print again.'],
  ['queueFailed', false, null, 'Windows did not accept the print for ZD420t. Check that the printer is installed.'],
] as [PrinterProblem, boolean, number | null, string][])('message for %s (sent: %s)', async (problem, wasSent, remaining, message) => {
  behave = async () => {
    throw new PrintError(problem, wasSent, remaining);
  };
  const r = await call('POST', '/api/print', job());
  expect(r.status).toBe(502);
  expect(r.json).toMatchObject({ ok: false, sent: wasSent });
  expect(EN.say(r.json.message)).toBe(message);
  expect(store.history()).toEqual([]);
});

test('image with the wrong size', async () => {
  const bitmap = { width: 399, height: 200, data: Buffer.alloc(50 * 200).toString('base64') };
  const r = await call('POST', '/api/print', job({ bitmap }));
  expect(r.status).toBe(409);
  expect(r.json.message).toEqual({ key: 'error.stalePage' });
  expect(sent).toEqual([]);
});

test.each([
  ['no job number', { jobId: '' }],
  ['quantity 0', { qty: 0 }],
  ['quantity 51', { qty: 51 }],
  ['unknown label size', { size: '70x70' }],
  ['unknown printer', { printerId: 'missing' }],
  ['unknown type', { selection: { ...DEFAULT_SELECTION, type: 'din0' } }],
  ['impossible size', { selection: { ...DEFAULT_SELECTION, overrides: { head: 2 } } }],
  ['a length that does not exist', { selection: { ...DEFAULT_SELECTION, length: 41 } }],
  ['unknown advanced field', { selection: { ...DEFAULT_SELECTION, overrides: { toString: 'x' } } }],
  ['a slot on a type that has none', { selection: { ...DEFAULT_SELECTION, slot: true } }],
  ['a hole that is not a number', { selection: { ...change(DEFAULT_SELECTION, { type: 'plug' }), overrides: { depth: '50' } } }],
  ['a cross above M10', { selection: { ...change(DEFAULT_SELECTION, { type: 'din603', d: 12 }), cross: true } }],
  ['both slot and cross', { selection: { ...change(DEFAULT_SELECTION, { type: 'din603' }), cross: true, slot: true } }],
  ['a slot that is not yes or no', { selection: { ...change(DEFAULT_SELECTION, { type: 'din603' }), slot: 'x' } }],
  ['unknown field in the selection', { selection: { ...DEFAULT_SELECTION, extra: 'x' } }],
  ['unknown field in the drive', { selection: { ...DEFAULT_SELECTION, overrides: { drive: { kind: 'hexIn', value: 5, extra: 1 } } } }],
  ['wrong type of value', { selection: { ...DEFAULT_SELECTION, overrides: { note: 5 } } }],
  ['no language', { lang: undefined }],
  ['unknown language', { lang: 'xx' }],
  ['no image', { bitmap: undefined }],
  ['image data too short', { bitmap: { width: 400, height: 200, data: 'AAAA' } }],
])('refuses: %s', async (_name, patch) => {
  const r = await call('POST', '/api/print', { ...job(), ...patch });
  expect(r.status).toBe(400);
  expect(r.json.ok).toBe(false);
  expect(sent).toEqual([]);
});

test('accepts only requests from its own page', async () => {
  expect((await call('POST', '/api/print', job(), { origin: 'http://evil.example' })).status).toBe(403);
  expect((await call('GET', '/api/state', undefined, { host: 'evil.example' })).status).toBe(403);
  expect((await call('POST', '/api/print', JSON.stringify(job()), { 'content-type': 'text/plain' })).status).toBe(415);
  expect(sent).toEqual([]);
  const own = `http://127.0.0.1:${port}`;
  expect((await call('POST', '/api/print', job(), { origin: own })).status).toBe(200);
});

test('refuses a connection through an address outside the home network', async () => {
  const seen: string[][] = [];
  accepts = (...pair) => {
    seen.push(pair);
    return false;
  };
  expect((await call('GET', '/api/state')).status).toBe(403);
  expect(seen).toEqual([['127.0.0.1', '127.0.0.1']]);
});

test('body that is too large or not valid', async () => {
  expect((await call('POST', '/api/print', `"${'x'.repeat(2_100_000)}"`)).status).toBe(413);
  expect((await call('POST', '/api/print', '{broken')).status).toBe(400);
});

test('files only from the folder of the page', async () => {
  expect((await call('GET', '/')).text).toContain('Screw Labels');
  expect((await call('GET', '/assets/a.js')).text).toBe('let a;');
  for (const path of ['/../secret.txt', '/..%2fsecret.txt', '/..%5csecret.txt', '/%2e%2e/secret.txt', '/missing.js', '/%'])
    expect((await call('GET', path)).status, path).toBe(404);
});

test('two prints on the same printer go one after the other', async () => {
  let active = 0;
  let most = 0;
  behave = async () => {
    most = Math.max(most, ++active);
    await new Promise((done) => setTimeout(done, 20));
    active--;
    return { confirmed: true };
  };
  await Promise.all([call('POST', '/api/print', job()), call('POST', '/api/print', job())]);
  expect(most).toBe(1);
  expect(store.history()).toHaveLength(2);
});

test('the same job sent twice is printed once', async () => {
  let finish = () => {};
  behave = () => new Promise((done) => (finish = () => done({ confirmed: true })));
  const same = job();
  const first = call('POST', '/api/print', same);
  await expect.poll(() => sent.length).toBe(1);
  const second = call('POST', '/api/print', same);
  finish();
  const [x, y] = await Promise.all([first, second]);
  expect(y.json).toEqual(x.json);
  expect((await call('POST', '/api/print', same)).json).toEqual(x.json);
  expect(sent).toHaveLength(1);
  expect(store.history()).toHaveLength(1);
});

test('a job that did not start can be repeated with the same number', async () => {
  behave = async () => {
    throw new PrintError('paperOut', false);
  };
  const same = job();
  expect((await call('POST', '/api/print', same)).status).toBe(502);
  behave = async () => ({ confirmed: true });
  expect((await call('POST', '/api/print', same)).status).toBe(200);
});

test('an unexpected error while sending does not claim that nothing came out', async () => {
  behave = async () => {
    throw new Error('unexpected');
  };
  const r = await call('POST', '/api/print', job());
  expect(r.json).toEqual({ ok: false, sent: true, message: { key: 'error.lostAfterSend' } });
});

test('state', async () => {
  const state = (await call('GET', '/api/state')).json;
  expect(state).toMatchObject({ settings: { defaultPrinterId: 'zd' }, history: [], addresses: [] });
});

test('a printer is added and changed without touching the other settings', async () => {
  await store.saveSettings({ printers: [zd], defaultPrinterId: 'zd', driveDefaults: { 'chipboard:5:TX': 25 } });
  expect((await call('PUT', '/api/printers', gk)).json.printers).toEqual([zd, gk]);
  expect((await call('PUT', '/api/printers', { ...zd, shiftX: 1 })).json.printers).toEqual([{ ...zd, shiftX: 1 }, gk]);
  expect(store.settings()).toMatchObject({ defaultPrinterId: 'zd', driveDefaults: { 'chipboard:5:TX': 25 } });
});

test('the first printer becomes the default, and after removing it the next one', async () => {
  await store.saveSettings({ printers: [], defaultPrinterId: null, driveDefaults: {} });
  expect((await call('PUT', '/api/printers', zd)).json.defaultPrinterId).toBe('zd');
  await call('PUT', '/api/printers', gk);
  expect((await call('PUT', '/api/default-printer', { id: 'gk' })).json.defaultPrinterId).toBe('gk');
  expect((await call('PUT', '/api/default-printer', { id: 'missing' })).status).toBe(400);
  expect((await call('DELETE', '/api/printers', { id: 'gk' })).json).toMatchObject({ defaultPrinterId: 'zd', printers: [zd] });
});

test('a default bit is changed separately', async () => {
  expect((await call('PUT', '/api/drive-default', { key: 'chipboard:5:TX', value: 25 })).json.driveDefaults).toEqual({ 'chipboard:5:TX': 25 });
  expect(store.settings().printers).toEqual([zd, gk]);
  expect((await call('PUT', '/api/drive-default', { key: 'chipboard:5:TX', value: null })).json.driveDefaults).toEqual({});
  for (const bad of [{ key: 'chipboard:5:TX', value: 0 }, { key: '__proto__', value: 5 }, { key: 'chipboard:5:TX' }])
    expect((await call('PUT', '/api/drive-default', bad)).status).toBe(400);
});

test('language of the program and of the labels', async () => {
  expect((await call('PUT', '/api/language', { language: 'de' })).json).toMatchObject({ language: 'de', printers: [zd, gk] });
  expect((await call('PUT', '/api/language', { labelLanguage: 'sr' })).json).toMatchObject({ language: 'de', labelLanguage: 'sr' });
  expect((await call('PUT', '/api/language', { labelLanguage: null })).json).not.toHaveProperty('labelLanguage');
  for (const bad of [{ language: 'xx' }, { language: null }, { labelLanguage: '' }, { other: 'mk' }, null])
    expect((await call('PUT', '/api/language', bad)).status).toBe(400);
  expect(store.settings().language).toBe('de');
});

test('the history remembers the language of the label', async () => {
  await call('POST', '/api/print', job({ lang: 'de' }));
  expect(store.history()[0]).toMatchObject({ lang: 'de' });
});

test('changes of the settings at the same time do not undo each other', async () => {
  await Promise.all([
    call('PUT', '/api/printers', { ...zd, shiftX: 2 }),
    call('PUT', '/api/drive-default', { key: 'chipboard:5:TX', value: 25 }),
    call('PUT', '/api/printers', { ...zd, id: 'third', name: 'Third' }),
    call('POST', '/api/print', job()),
  ]);
  const now = store.settings();
  expect(now.printers.map((p) => p.id)).toEqual(['zd', 'gk', 'third']);
  expect(now.driveDefaults).toEqual({ 'chipboard:5:TX': 25 });
});

test.each([
  ['empty name', { ...zd, name: ' ' }],
  ['address with a command', { ...zd, address: '1.2.3.4; rm' }],
  ['shift of 6 mm', { ...zd, shiftX: 6 }],
  ['unknown field', { ...zd, extra: 'x' }],
  ['Windows printer on a foreign server', { ...gk, address: '\\\\evil.example\\p' }],
  ['Windows printer that is not installed', { ...gk, address: 'Other' }],
])('refuses a printer: %s', async (_name, printer) => {
  const before = store.settings();
  expect((await call('PUT', '/api/printers', printer)).status).toBe(400);
  expect(store.settings()).toEqual(before);
});

test('detection and Windows printers', async () => {
  expect((await call('POST', '/api/printers/detect', { address: '192.168.1.50' })).json).toEqual({ model: 'ZD420-300dpi', dpi: 300 });
  expect((await call('POST', '/api/printers/detect', { address: '192.168.1.51' })).status).toBe(404);
  expect((await call('POST', '/api/printers/detect', { address: 'a b' })).status).toBe(400);
  expect((await call('GET', '/api/windows-printers')).json).toEqual(['ZDesigner GK420t']);
  expect((await call('GET', '/api/missing')).status).toBe(404);
});

test('the addresses of the computer are without VPN and virtual links', () => {
  const ip = (address: string, internal = false) =>
    [{ address, internal, family: 'IPv4', netmask: '', mac: '', cidr: null }] as NetworkInterfaceInfo[];
  const list = listAddresses(
    {
      'office-vpn': ip('192.168.90.2'), Ethernet: ip('10.0.0.5'), 'Wi-Fi': ip('192.168.1.20'), Loopback: ip('127.0.0.1', true),
      Dead: ip('169.254.3.4'), 'vEthernet (WSL)': ip('172.20.0.1'), Tailscale: ip('100.64.0.1'),
    },
    4912,
  );
  expect(list).toEqual([
    { label: 'Ethernet', url: 'http://10.0.0.5:4912', preferred: false },
    { label: 'Wi-Fi', url: 'http://192.168.1.20:4912', preferred: true },
  ]);
  expect(listAddresses({ Ethernet: ip('10.0.0.5') }, 80)[0]!.preferred).toBe(true);
  expect(listAddresses({ 'WireGuard x': ip('10.8.0.2') }, 80)).toEqual([]);
});

test('accepts only devices from the same home subnet', () => {
  const ip = (address: string, netmask: string) =>
    [{ address, netmask, internal: false, family: 'IPv4', mac: '', cidr: null }] as NetworkInterfaceInfo[];
  const ifaces = {
    'Wi-Fi': ip('192.168.1.20', '255.255.255.0'),
    'office-vpn': ip('10.8.0.2', '255.255.255.0'),
    'Unknown link': ip('100.64.0.1', '255.192.0.0'),
  };
  const ok = (local: string, remote: string) => isHomePeer(ifaces, local, remote);
  expect(ok('127.0.0.1', '127.0.0.1')).toBe(true);
  expect(ok('::ffff:192.168.1.20', '::ffff:192.168.1.77')).toBe(true);
  expect(ok('192.168.1.20', '192.168.1.20')).toBe(true);
  expect(ok('192.168.1.20', '192.168.2.77')).toBe(false);
  expect(ok('192.168.1.20', '8.8.8.8')).toBe(false);
  expect(ok('10.8.0.2', '10.8.0.9')).toBe(false);
  expect(ok('100.64.0.1', '100.64.0.2')).toBe(false);
  expect(ok('192.168.1.20', '')).toBe(false);
});

test('two entries for the same printer share one queue', async () => {
  await store.saveSettings({ ...store.settings(), printers: [zd, { ...zd, id: 'zd2', name: 'ZD420t, large roll' }, gk] });
  let active = 0;
  let most = 0;
  behave = async () => {
    most = Math.max(most, ++active);
    await new Promise((done) => setTimeout(done, 20));
    active--;
    return { confirmed: true };
  };
  await Promise.all([call('POST', '/api/print', job()), call('POST', '/api/print', job({ printerId: 'zd2' }))]);
  expect(sent.map((s) => s.printer).sort()).toEqual(['zd', 'zd2']);
  expect(most).toBe(1);
});
