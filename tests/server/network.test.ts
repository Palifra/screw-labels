import { createServer } from 'node:net';
import type { AddressInfo, Socket } from 'node:net';
import { afterEach, expect, test } from 'vitest';
import { NetworkPrinter, parseHostStatus } from '../../src/server/printing/network.ts';
import { startFakePrinter } from './fake-printer.ts';
import type { FakePrinter, FakePrinterOptions } from './fake-printer.ts';

const open: FakePrinter[] = [];
afterEach(async () => void (await Promise.all(open.splice(0).map((p) => p.close()))));

async function fake(o: FakePrinterOptions = {}) {
  const printer = await startFakePrinter(o);
  open.push(printer);
  return printer;
}
const client = (p: { port: number }) =>
  new NetworkPrinter({ host: '127.0.0.1', port: p.port, pollMs: 10, connectMs: 300, replyMs: 300 });
const printTo = (p: { port: number }, qty: number) => client(p).print(`^XA^PQ${qty}^XZ`, qty);

test('reads the status', () => {
  const ok = '\x02030,0,0,0200,000,0,0,0,000,0,0,0\x03\r\n\x02000,0,0,0,1,2,4,0,00000000,1,000\x03\r\n\x021234,0\x03\r\n';
  expect(parseHostStatus(ok)).toEqual({ problem: null, remaining: 0, busy: false });
  const busy = ok.replace('0200,000', '0200,002').replace('00000000', '00000003');
  expect(parseHostStatus(busy)).toEqual({ problem: null, remaining: 3, busy: true });
  const several = ok.replace('030,0,0', '030,1,1');
  expect(parseHostStatus(several).problem).toBe('paperOut');
});

test('confirmed print', async () => {
  const p = await fake();
  await expect(printTo(p, 2)).resolves.toEqual({ confirmed: true });
  expect(p.received.join('')).toContain('^PQ2');
  expect(p.printed()).toBe(2);
});

test('reply in pieces', async () => {
  await expect(printTo(await fake({ trickle: true }), 1)).resolves.toEqual({ confirmed: true });
});

test.each(['paperOut', 'ribbonOut', 'headOpen', 'paused'] as const)('%s: nothing is sent', async (problem) => {
  const p = await fake({ status: { [problem]: true } });
  await expect(printTo(p, 1)).rejects.toMatchObject({ problem, sent: false });
  expect(p.received.join('')).not.toContain('^XA');
});

test('labels run out halfway: the rest is cancelled', async () => {
  const p = await fake({ failAfterLabels: 4 });
  await expect(printTo(p, 10)).rejects.toMatchObject({ problem: 'paperOut', sent: true, remaining: 6 });
  await expect.poll(() => p.received.join('')).toContain('~JA');
  p.setStatus({ paperOut: false, paused: false });
  await client(p).print('^XA^PQ1^XZ', 1);
  expect(p.printed()).toBe(5); // 4 before it stopped and 1 new, without the 6 left over
});

test('a problem that shows up right after the last label', async () => {
  await expect(printTo(await fake({ lateFault: 'ribbonOut' }), 1)).rejects.toMatchObject({ problem: 'ribbonOut', sent: true });
});

test('connection lost after sending', async () => {
  await expect(printTo(await fake({ dropAfterSend: true }), 1)).rejects.toMatchObject({ problem: 'lostAfterSend', sent: true });
});

test('printer switched off', async () => {
  await expect(printTo({ port: 1 }, 1)).rejects.toMatchObject({ problem: 'unreachable', sent: false });
});

test('a device that does not answer like a Zebra', async () => {
  const p = await fake({ silent: true });
  await expect(printTo(p, 1)).rejects.toMatchObject({ problem: 'unreachable', sent: false });
  expect(p.received.join('')).not.toContain('^XA');
});

test('recognises the model and the resolution', async () => {
  expect(await client(await fake({ model: 'ZD420-300dpi', dotsPerMm: 12 })).detect()).toEqual({ model: 'ZD420-300dpi', dpi: 300 });
  expect(await client(await fake()).detect()).toEqual({ model: 'ZD420-203dpi', dpi: 203 });
  expect(await client({ port: 1 }).detect()).toBe(null);
});

test('a device that never stops sending is cut off', async () => {
  let sent = 0;
  const sockets: Socket[] = [];
  const server = createServer((socket) => {
    sockets.push(socket);
    const chunk = Buffer.alloc(16_384, 'x');
    const timer = setInterval(() => (sent += socket.write(chunk) ? chunk.length : 0), 1);
    socket.on('error', () => {}).on('close', () => clearInterval(timer));
    socket.resume();
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  try {
    const printer = new NetworkPrinter({ host: '127.0.0.1', port: (server.address() as AddressInfo).port, connectMs: 300, replyMs: 1500 });
    const started = Date.now();
    expect(await printer.detect()).toBe(null);
    expect(Date.now() - started).toBeLessThan(1000); // long before the time for a reply is up
    await expect.poll(() => sockets.every((s) => s.destroyed)).toBe(true);
    expect(sent).toBeLessThan(2_000_000);
  } finally {
    for (const s of sockets) s.destroy();
    server.close();
  }
});

test('a device that keeps the connection open is let go', async () => {
  const sockets: Socket[] = [];
  const server = createServer({ allowHalfOpen: true }, (socket) => {
    sockets.push(socket);
    // A reply, and then a little data for ever, so that the connection is never idle.
    socket.write('\x02ZD420,V1,8,8192KB\x03');
    const timer = setInterval(() => socket.write('x'), 100);
    socket.on('error', () => {}).on('close', () => clearInterval(timer));
    socket.resume();
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  try {
    const printer = new NetworkPrinter({ host: '127.0.0.1', port: (server.address() as AddressInfo).port, connectMs: 300, replyMs: 300 });
    expect(await printer.detect()).toEqual({ model: 'ZD420', dpi: 203 });
    await expect.poll(() => sockets.every((s) => s.destroyed), { timeout: 4000 }).toBe(true);
  } finally {
    for (const s of sockets) s.destroy();
    server.close();
  }
});
