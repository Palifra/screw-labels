import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrintError } from './transport.ts';
import type { PrintTransport } from './transport.ts';

/** code is null when the command was stopped because its time ran out. */
export type RunPowerShell = (args: string[]) => Promise<{ code: number | null; stdout: string; stderr: string }>;

const SCRIPT = fileURLToPath(new URL('./raw-print.ps1', import.meta.url));

// The full path, so that it does not depend on PATH when started at sign-in.
const POWERSHELL = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');

const runPowerShell: RunPowerShell = (args) =>
  new Promise((resolve, reject) => {
    execFile(
      POWERSHELL,
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', ...args],
      { windowsHide: true, timeout: 30_000, encoding: 'utf8' },
      (error, stdout, stderr) => {
        if (!error) resolve({ code: 0, stdout, stderr });
        else if (typeof error.code === 'number') resolve({ code: error.code, stdout, stderr });
        else if (error.killed) resolve({ code: null, stdout, stderr });
        else reject(error);
      },
    );
  });

/** A printer installed in Windows. Windows does not report whether the label really came out. */
export class WindowsPrinter implements PrintTransport {
  private readonly queue: string;
  private readonly run: RunPowerShell;

  constructor(queue: string, run: RunPowerShell = runPowerShell) {
    this.queue = queue;
    this.run = run;
  }

  async print(zpl: string, _qty: number): Promise<{ confirmed: boolean }> {
    const dir = await mkdtemp(join(tmpdir(), 'screw-labels-'));
    try {
      const path = join(dir, 'label.zpl');
      await writeFile(path, zpl, 'latin1');
      const { code, stderr } = await this.run(['-File', SCRIPT, '-Queue', this.queue, '-Path', path]);
      if (code !== 0) {
        console.error(`Windows printer "${this.queue}": ${code === null ? 'timed out' : stderr.trim()}`);
        // After a stop it is not known whether Windows had already taken the data.
        throw code === null ? new PrintError('lostAfterSend', true) : new PrintError('queueFailed', false);
      }
      return { confirmed: false };
    } catch (error) {
      if (error instanceof PrintError) throw error;
      console.error(error);
      throw new PrintError('queueFailed', false);
    } finally {
      // The label has already been sent: a file left behind must not look like a failed print.
      await rm(dir, { recursive: true, force: true, maxRetries: 3 }).catch(console.error);
    }
  }

  async detect(): Promise<null> {
    return null;
  }
}

export async function listWindowsPrinters(run: RunPowerShell = runPowerShell): Promise<string[]> {
  const { code, stdout, stderr } = await run([
    '-Command',
    "$ErrorActionPreference = 'Stop'; [Console]::OutputEncoding = [Text.Encoding]::UTF8; Get-Printer | Select-Object -ExpandProperty Name | ConvertTo-Json",
  ]);
  if (code !== 0) throw new Error(`The list of Windows printers could not be read: ${stderr.trim()}`);
  if (stdout.trim() === '') return [];
  const names: unknown = JSON.parse(stdout);
  return Array.isArray(names) ? names.map(String) : [String(names)];
}
