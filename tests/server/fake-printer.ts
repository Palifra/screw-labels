import { createServer } from 'node:net';
import type { AddressInfo, Socket } from 'node:net';

type Fault = 'paperOut' | 'ribbonOut' | 'headOpen' | 'paused';

export interface FakePrinterOptions {
  status?: Partial<Record<Fault, boolean>>;
  /** Runs out of paper after this many labels. */
  failAfterLabels?: number;
  dropAfterSend?: boolean;
  /** The problem shows up only on the second question after everything is printed. */
  lateFault?: Fault;
  /** Accepts the connection but answers nothing. */
  silent?: boolean;
  /** The reply goes out one byte at a time. */
  trickle?: boolean;
  model?: string;
  dotsPerMm?: number;
}

export interface FakePrinter {
  port: number;
  received: string[];
  /** All labels printed so far. */
  printed: () => number;
  setStatus(status: Partial<Record<Fault, boolean>>): void;
  close(): Promise<void>;
}

/** Zebra printer for tests: answers ~HS and ~HI and “prints” one label on every ~HS. */
export async function startFakePrinter(o: FakePrinterOptions = {}): Promise<FakePrinter> {
  const received: string[] = [];
  const sockets = new Set<Socket>();
  const status = { ...o.status };
  let remaining = 0;
  let printed = 0;
  let failAfter = o.failAfterLabels;
  let idleReads = 0;

  const flag = (on: boolean | undefined) => (on ? '1' : '0');
  const hostStatus = () => {
    if (remaining > 0 && !status.paperOut) {
      if (failAfter !== undefined && printed >= failAfter) {
        status.paperOut = true;
        status.paused = true;
      } else {
        printed++;
        remaining--;
      }
    } else if (printed > 0 && o.lateFault && ++idleReads === 1) status[o.lateFault] = true;
    const left = String(remaining).padStart(8, '0');
    return (
      `\x02030,${flag(status.paperOut)},${flag(status.paused)},0200,000,0,0,0,000,0,0,0\x03\r\n` +
      `\x02000,0,${flag(status.headOpen)},${flag(status.ribbonOut)},1,2,4,0,${left},1,000\x03\r\n` +
      `\x021234,0\x03\r\n`
    );
  };

  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => {});
    let buffer = '';
    const reply = async (text: string) => {
      if (o.silent) return;
      if (!o.trickle) {
        socket.write(text, 'latin1');
        return;
      }
      for (const char of text) {
        socket.write(char, 'latin1');
        await new Promise((done) => setImmediate(done));
      }
    };
    socket.on('data', (chunk) => {
      const text = chunk.toString('latin1');
      received.push(text);
      buffer += text;
      for (;;) {
        const match = /~HS|~HI|~JA|\^XA[\s\S]*?\^XZ/.exec(buffer);
        if (!match) break;
        buffer = buffer.slice(match.index + match[0].length);
        if (match[0] === '~HS') void reply(hostStatus());
        else if (match[0] === '~HI') void reply(`\x02${o.model ?? 'ZD420-203dpi'},V84.20.18Z,${o.dotsPerMm ?? 8},8192KB\x03\r\n`);
        else if (match[0] === '~JA') remaining = 0;
        else {
          if (o.dropAfterSend) {
            socket.destroy();
            return;
          }
          remaining += Number(/\^PQ(\d+)/.exec(match[0])?.[1] ?? 1);
        }
      }
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return {
    port: (server.address() as AddressInfo).port,
    received,
    printed: () => printed,
    setStatus: (s) => {
      Object.assign(status, s);
      if (s.paperOut === false) failAfter = undefined;
    },
    close: () =>
      new Promise((done) => {
        for (const socket of sockets) socket.destroy();
        server.close(() => done());
      }),
  };
}
