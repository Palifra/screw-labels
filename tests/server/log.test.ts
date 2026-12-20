import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { logToFile } from '../../src/server/log.ts';

test('errors are written down, and a log that is too big is moved away', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'log-'));
  const { log, error } = console;
  console.log = console.error = () => {};
  try {
    await writeFile(join(dir, 'screw-labels.log'), 'x'.repeat(1_000_001));
    logToFile(dir);
    console.error('Büro printer:', new Error('broken'));
    expect((await readdir(dir)).sort()).toEqual(['screw-labels.log', 'screw-labels.old.log']);
    expect(await readFile(join(dir, 'screw-labels.log'), 'utf8')).toMatch(/^\d{4}-.* Büro printer: Error: broken/);
  } finally {
    Object.assign(console, { log, error });
    await rm(dir, { recursive: true, force: true });
  }
});

test.each([
  ['exception', "setTimeout(() => { throw new Error('crashed') })"],
  ['rejected promise', "Promise.reject(new Error('crashed'))"],
  ['error at start', "await Promise.reject(new Error('crashed'))"],
])('a crash of the program stays in the log: %s', async (_name, crash) => {
  const dir = await mkdtemp(join(tmpdir(), 'log-'));
  try {
    const log = new URL('../../src/server/log.ts', import.meta.url).href;
    const code = `import { logToFile } from ${JSON.stringify(log)}; logToFile(${JSON.stringify(dir)}); ${crash}`;
    const { status } = spawnSync(process.execPath, ['--input-type=module', '-e', code]);
    expect(status).not.toBe(0);
    expect(await readFile(join(dir, 'screw-labels.log'), 'utf8')).toContain('Error: crashed');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
