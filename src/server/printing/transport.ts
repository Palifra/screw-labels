import type { Dpi } from '../../core/bitmap.ts';

export type PrinterProblem =
  | 'unreachable'
  | 'paperOut'
  | 'ribbonOut'
  | 'headOpen'
  | 'paused'
  | 'lostAfterSend'
  | 'queueFailed';

export class PrintError extends Error {
  readonly problem: PrinterProblem;
  /** true when ZPL has already left for the printer. */
  readonly sent: boolean;
  /** Labels that were not printed, when the printer reported them. */
  readonly remaining: number | null;

  constructor(problem: PrinterProblem, sent: boolean, remaining: number | null = null) {
    super(`Printing failed: ${problem}`);
    this.name = 'PrintError';
    this.problem = problem;
    this.sent = sent;
    this.remaining = remaining;
  }
}

export interface PrintTransport {
  /** confirmed is true only when the printer reported that it printed all the labels. Throws PrintError. */
  print(zpl: string, qty: number): Promise<{ confirmed: boolean }>;
  detect(): Promise<{ model: string; dpi: Dpi } | null>;
}
