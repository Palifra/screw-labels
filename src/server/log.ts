import { appendFileSync, mkdirSync, renameSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { format } from 'node:util';

const LIMIT = 1_000_000;

/** Writes console.log and console.error to screw-labels.log too; a log that is too large moves to screw-labels.old.log. */
export function logToFile(dir: string): void {
  mkdirSync(dir, { recursive: true });
  const path = join(dir, 'screw-labels.log');
  try {
    if (statSync(path).size > LIMIT) renameSync(path, join(dir, 'screw-labels.old.log'));
  } catch {
    // there is no log yet
  }
  for (const level of ['log', 'error'] as const) {
    const original = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      original(...args);
      try {
        appendFileSync(path, `${new Date().toISOString()} ${format(...args)}\n`);
      } catch {
        // a failed write must not stop the program
      }
    };
  }
  // Node.js itself prints a crash, past console, so without this the reason would be kept nowhere.
  process.on('uncaughtExceptionMonitor', (error) => console.error('The program crashed:', error));
}
