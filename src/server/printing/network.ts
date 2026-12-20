import { connect } from 'node:net';
import type { Socket } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Dpi } from '../../core/bitmap.ts';
import { PrintError } from './transport.ts';
import type { PrintTransport, PrinterProblem } from './transport.ts';

const ETX = '\x03';

export interface HostStatus {
  problem: PrinterProblem | null;
  remaining: number;
  busy: boolean;
}

/** Reads the answer to ~HS: three lines between STX and ETX. */
export function parseHostStatus(raw: string): HostStatus {
  const [first = [], second = []] = [...raw.matchAll(/\x02([^\x03]*)\x03/g)].map((m) => m[1]!.split(','));
  const on = (value: string | undefined) => value?.trim() === '1';
  // When the roll runs out the printer is paused as well; the first reason in this order counts.
  const problem: PrinterProblem | null = on(first[1])
    ? 'paperOut'
    : on(second[3])
      ? 'ribbonOut'
      : on(second[2])
        ? 'headOpen'
        : on(first[2])
          ? 'paused'
          : null;
  return { problem, remaining: Number(second[8] ?? 0) || 0, busy: Number(first[4] ?? 0) > 0 };
}

/** The answers are a few hundred characters. A device that sends more than this is not a printer. */
const MAX_REPLY = 64_000;
/** How long the last data may take to leave before the connection is cut. */
const CLOSE_MS = 2000;

/** One TCP connection to the printer. */
class Session {
  private buffer = '';
  private closed = false;
  private wake: () => void = () => {};
  private readonly socket: Socket;
  private readonly replyMs: number;

  private constructor(socket: Socket, replyMs: number) {
    this.socket = socket;
    this.replyMs = replyMs;
    socket.on('data', (chunk) => {
      this.buffer += chunk.toString('latin1');
      if (this.buffer.length > MAX_REPLY) socket.destroy();
      this.wake();
    });
    const stop = () => {
      this.closed = true;
      this.wake();
    };
    socket.on('close', stop);
    socket.on('error', stop);
  }

  static open(host: string, port: number, connectMs: number, replyMs: number): Promise<Session> {
    return new Promise((resolve, reject) => {
      const socket = connect({ host, port });
      const fail = () => {
        socket.destroy();
        reject(new PrintError('unreachable', false));
      };
      const timer = setTimeout(fail, connectMs);
      socket.once('error', fail);
      socket.once('connect', () => {
        clearTimeout(timer);
        socket.off('error', fail);
        resolve(new Session(socket, replyMs));
      });
      socket.once('close', () => clearTimeout(timer));
    });
  }

  send(text: string) {
    this.socket.write(text, 'latin1');
  }

  /** Sends a question and waits for that many ETX characters; null when the connection broke or there is no answer. */
  async ask(command: string, frames: number): Promise<string | null> {
    this.buffer = '';
    this.send(command);
    const deadline = Date.now() + this.replyMs;
    while (this.buffer.split(ETX).length - 1 < frames) {
      const left = deadline - Date.now();
      if (this.closed || left <= 0) return null;
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, left);
        this.wake = () => {
          clearTimeout(timer);
          resolve();
        };
      });
    }
    return this.buffer;
  }

  async status(): Promise<HostStatus | null> {
    const raw = await this.ask('~HS', 3);
    return raw === null ? null : parseHostStatus(raw);
  }

  /** Sends the remaining data and closes the connection. */
  close() {
    // Whatever still comes in is thrown away, and a device that keeps sending cannot hold the connection open.
    this.socket.removeAllListeners('data').resume();
    const timer = setTimeout(() => this.socket.destroy(), CLOSE_MS);
    this.socket.once('close', () => clearTimeout(timer));
    this.socket.end();
  }
}

export interface NetworkPrinterOptions {
  host: string;
  port?: number;
  connectMs?: number;
  replyMs?: number;
  pollMs?: number;
}

export class NetworkPrinter implements PrintTransport {
  private readonly o: Required<NetworkPrinterOptions>;

  constructor(o: NetworkPrinterOptions) {
    this.o = { port: 9100, connectMs: 3000, replyMs: 3000, pollMs: 300, ...o };
  }

  private open() {
    return Session.open(this.o.host, this.o.port, this.o.connectMs, this.o.replyMs);
  }

  async print(zpl: string, qty: number): Promise<{ confirmed: boolean }> {
    const session = await this.open();
    try {
      const before = await session.status();
      if (!before) throw new PrintError('unreachable', false);
      if (before.problem) throw new PrintError(before.problem, false);

      session.send(zpl);
      const deadline = Date.now() + 10_000 + 2_000 * qty;
      // For a moment the printer can report that it is done while the last label is still coming out.
      let idle = 0;
      for (;;) {
        const now = await session.status();
        if (!now) throw new PrintError('lostAfterSend', true);
        if (now.problem) {
          session.send('~JA');
          throw new PrintError(now.problem, true, now.remaining);
        }
        idle = !now.busy && now.remaining === 0 ? idle + 1 : 0;
        if (idle === 2) return { confirmed: true };
        if (Date.now() > deadline) return { confirmed: false };
        await sleep(this.o.pollMs);
      }
    } finally {
      session.close();
    }
  }

  async detect(): Promise<{ model: string; dpi: Dpi } | null> {
    try {
      const session = await this.open();
      try {
        const raw = await session.ask('~HI', 1);
        const [model, , dots] = /\x02([^\x03]*)\x03/.exec(raw ?? '')?.[1]?.split(',') ?? [];
        if (!model || !dots) return null;
        return { model: model.trim(), dpi: Number(dots) >= 11 ? 300 : 203 };
      } finally {
        session.close();
      }
    } catch {
      return null;
    }
  }
}
