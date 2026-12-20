// Makes the files that people install, in build/:
//   screw-labels.tar.gz       the program, without Node.js; install.sh downloads it
//   ScrewLabels-Setup.exe     Windows installer with Node.js inside (only with --windows; needs Inno Setup 6)
// Run “npm run build” first.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const build = join(root, 'build');
const app = join(build, 'screw-labels');
const { version, runtime, dependencies } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
  version: string;
  /** Version of Node.js that is delivered with the program. */
  runtime: string;
  dependencies: Record<string, string>;
};

function run(command: string, args: string[], cwd = build): void {
  const { status, error } = spawnSync(command, args, { cwd, stdio: 'inherit' });
  if (error) throw error;
  if (status !== 0) throw new Error(`${command} failed (${status})`);
}
// On Windows a tar from Git would read “C:” as the name of another computer.
const tar = process.platform === 'win32' ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar';

/** The licences of everything that ends up in the page must travel with it. */
function thirdParty(): string {
  const texts: string[] = [];
  const seen = new Set<string>();
  const queue = Object.keys(dependencies);
  for (let name = queue.shift(); name !== undefined; name = queue.shift()) {
    if (seen.has(name)) continue;
    seen.add(name);
    const dir = join(root, 'node_modules', name);
    const about = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { version: string; license: string; dependencies?: object };
    const file = readdirSync(dir).find((f) => /^licen[cs]e/i.test(f));
    texts.push(`${name} ${about.version} (${about.license})\n\n${file ? readFileSync(join(dir, file), 'utf8').trim() : 'No licence file.'}\n`);
    // qrcode also has a command line program; the page uses only the part that draws.
    queue.push(...Object.keys(about.dependencies ?? {}).filter((d) => !['yargs', 'pngjs'].includes(d)));
  }
  return texts.join(`\n${'-'.repeat(78)}\n\n`);
}

function stage(): void {
  if (!existsSync(join(root, 'dist', 'web', 'index.html'))) throw new Error('Run “npm run build” first.');
  rmSync(app, { recursive: true, force: true });
  mkdirSync(app, { recursive: true });
  for (const part of ['src/core', 'src/server', 'dist/web', 'LICENSE']) cpSync(join(root, part), join(app, part), { recursive: true });
  writeFileSync(join(app, 'package.json'), `${JSON.stringify({ name: 'screw-labels', version, license: 'MIT', private: true, type: 'module' }, null, 2)}\n`);
  writeFileSync(join(app, 'THIRD-PARTY.txt'), thirdParty());
  writeFileSync(join(app, 'node-version'), `${runtime}\n`);
}

/** Downloads Node.js once and checks it against the list published with it. */
async function nodeForWindows(): Promise<string> {
  const name = `node-v${runtime}-win-x64`;
  const dir = join(build, name);
  if (existsSync(join(dir, 'node.exe'))) return dir;
  const from = `https://nodejs.org/dist/v${runtime}`;
  const get = async (file: string) => {
    const r = await fetch(`${from}/${file}`);
    if (!r.ok) throw new Error(`${from}/${file}: ${r.status}`);
    return Buffer.from(await r.arrayBuffer());
  };
  const [zip, sums] = await Promise.all([get(`${name}.zip`), get('SHASUMS256.txt')]);
  if (!sums.toString().includes(`${createHash('sha256').update(zip).digest('hex')}  ${name}.zip`)) throw new Error(`${name}.zip is damaged.`);
  writeFileSync(join(build, `${name}.zip`), zip);
  run(tar, ['-xf', `${name}.zip`, `${name}/node.exe`, `${name}/LICENSE`]);
  rmSync(join(build, `${name}.zip`));
  return dir;
}

function innoSetup(): string {
  const places = [process.env.ISCC, ...[process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Programs')].map((p) => p && join(p, 'Inno Setup 6', 'ISCC.exe'))];
  const found = places.find((p) => p && existsSync(p));
  if (!found) throw new Error('Inno Setup 6 is needed: https://jrsoftware.org/isdl.php. If it is in another folder, set ISCC to the path of ISCC.exe.');
  return found;
}

stage();
run(tar, ['-czf', 'screw-labels.tar.gz', 'screw-labels']);
if (process.argv.includes('--windows')) {
  const iscc = innoSetup();
  const node = await nodeForWindows();
  run(iscc, ['/Qp', `/DVersion=${version}`, `/DApp=${app}`, `/DNode=${node}`, `/O${build}`, join(root, 'packaging', 'windows', 'screw-labels.iss')]);
}
console.log(`Ready in ${build}`);
