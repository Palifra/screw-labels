import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { expect, test } from 'vitest';
import { WindowsPrinter, listWindowsPrinters } from '../../src/server/printing/windows.ts';
import type { RunPowerShell } from '../../src/server/printing/windows.ts';

function recorder(result: Partial<Awaited<ReturnType<RunPowerShell>>> = {}) {
  const calls: { args: string[]; path: string; content: string }[] = [];
  const run: RunPowerShell = async (args) => {
    const path = args[args.indexOf('-Path') + 1] ?? '';
    calls.push({ args, path, content: existsSync(path) ? readFileSync(path, 'latin1') : '' });
    return { code: 0, stdout: '', stderr: '', ...result };
  };
  return { calls, run };
}

test('passes the ZPL and the name of the queue unchanged', async () => {
  const { calls, run } = recorder();
  const queue = 'Zebra "A" & B';
  await expect(new WindowsPrinter(queue, run).print('^XA^XZ', 1)).resolves.toEqual({ confirmed: false });
  expect(calls).toHaveLength(1);
  expect(calls[0]!.args[calls[0]!.args.indexOf('-Queue') + 1]).toBe(queue);
  expect(calls[0]!.content).toBe('^XA^XZ');
  expect(existsSync(calls[0]!.path)).toBe(false);
});

test('error from Windows', async () => {
  const { calls, run } = recorder({ code: 1 });
  await expect(new WindowsPrinter('Zebra', run).print('^XA^XZ', 1)).rejects.toMatchObject({ problem: 'queueFailed', sent: false });
  expect(existsSync(calls[0]!.path)).toBe(false);
});

test('the temporary file is deleted also when PowerShell does not start', async () => {
  let path = '';
  const run: RunPowerShell = async (args) => {
    path = args[args.indexOf('-Path') + 1]!;
    throw new Error('no powershell');
  };
  await expect(new WindowsPrinter('Zebra', run).print('^XA^XZ', 1)).rejects.toMatchObject({ problem: 'queueFailed' });
  expect(path).not.toBe('');
  expect(existsSync(path)).toBe(false);
});

test('list of printers: one, several, none', async () => {
  const list = (stdout: string) => listWindowsPrinters(recorder({ stdout }).run);
  expect(await list('"ZDesigner GK420t"\r\n')).toEqual(['ZDesigner GK420t']);
  expect(await list('["A","Büro"]')).toEqual(['A', 'Büro']);
  expect(await list('')).toEqual([]);
});

test('the resolution is not read through Windows', async () => {
  expect(await new WindowsPrinter('Zebra', recorder().run).detect()).toBe(null);
});

test('a sent label is not an error when the temporary folder cannot be deleted', async () => {
  const { error } = console;
  console.error = () => {};
  let holder: ChildProcess | undefined;
  const run: RunPowerShell = async (args) => {
    // A process that works in the folder blocks the deletion, like an antivirus does.
    holder = spawn(process.execPath, ['-e', 'console.log(1); setInterval(() => {}, 1000)'], {
      cwd: dirname(args[args.indexOf('-Path') + 1]!),
    });
    await once(holder.stdout!, 'data');
    return { code: 0, stdout: '', stderr: '' };
  };
  try {
    await expect(new WindowsPrinter('Zebra', run).print('^XA^XZ', 1)).resolves.toEqual({ confirmed: false });
  } finally {
    console.error = error;
    holder!.kill();
    await once(holder!, 'close');
  }
});

test('sending that was cut off by the time limit does not claim that nothing came out', async () => {
  const { run } = recorder({ code: null });
  await expect(new WindowsPrinter('Zebra', run).print('^XA^XZ', 1)).rejects.toMatchObject({ problem: 'lostAfterSend', sent: true });
});

test('a failed read of the list does not look like there are no printers', async () => {
  await expect(listWindowsPrinters(recorder({ code: 1, stderr: 'The spooler service is not running.' }).run)).rejects.toThrow(/spooler/);
});
