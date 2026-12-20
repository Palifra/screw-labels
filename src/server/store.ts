import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { EMPTY_SETTINGS } from '../core/api.ts';
import type { HistoryEntry, Settings } from '../core/api.ts';

const HISTORY_LIMIT = 100;

const isHistory = (v: unknown): v is HistoryEntry[] =>
  Array.isArray(v) && v.every((e) => typeof e === 'object' && e !== null && 'selection' in e);

const isSettings = (v: unknown): v is Settings =>
  typeof v === 'object' &&
  v !== null &&
  Array.isArray((v as Settings).printers) &&
  typeof (v as Settings).driveDefaults === 'object' &&
  (v as Settings).driveDefaults !== null;

/** Reads JSON; a damaged file is renamed to `.bad-…` and the initial value is returned. */
async function load<T>(dir: string, name: string, valid: (v: unknown) => v is T, initial: T): Promise<T> {
  const path = join(dir, `${name}.json`);
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return structuredClone(initial);
    throw error;
  }
  try {
    const value: unknown = JSON.parse(text);
    if (valid(value)) return value;
  } catch {
    // damaged JSON is treated like a wrong shape
  }
  const aside = `${name}.bad-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  await rename(path, join(dir, aside));
  console.error(`The damaged file ${name}.json was kept as ${aside}`);
  return structuredClone(initial);
}

/** Settings and history in JSON files. The writes go one after another. */
export class Store {
  private readonly dir: string;
  private currentSettings: Settings;
  private currentHistory: HistoryEntry[];
  private queue: Promise<void> = Promise.resolve();

  private constructor(dir: string, settings: Settings, history: HistoryEntry[]) {
    this.dir = dir;
    this.currentSettings = settings;
    this.currentHistory = history;
  }

  static async open(dir: string): Promise<Store> {
    await mkdir(dir, { recursive: true });
    const settings = await load(dir, 'settings', isSettings, EMPTY_SETTINGS);
    const history = await load(dir, 'history', isHistory, []);
    return new Store(dir, settings, history);
  }

  settings(): Settings {
    return structuredClone(this.currentSettings);
  }

  async saveSettings(settings: Settings): Promise<void> {
    await this.updateSettings(() => structuredClone(settings));
  }

  /** A change on top of the latest settings; changes made at the same time do not erase each other. */
  async updateSettings(change: (settings: Settings) => Settings): Promise<Settings> {
    this.currentSettings = change(this.settings());
    const saved = this.settings();
    await this.write('settings', () => this.currentSettings);
    return saved;
  }

  history(): HistoryEntry[] {
    return structuredClone(this.currentHistory);
  }

  async addHistory(entry: Omit<HistoryEntry, 'id' | 'at'>): Promise<HistoryEntry> {
    const full: HistoryEntry = { ...structuredClone(entry), id: randomUUID(), at: new Date().toISOString() };
    this.currentHistory = [full, ...this.currentHistory].slice(0, HISTORY_LIMIT);
    await this.write('history', () => this.currentHistory);
    return structuredClone(full);
  }

  private write(name: string, value: () => unknown): Promise<void> {
    const job = this.queue.then(async () => {
      const path = join(this.dir, `${name}.json`);
      // flush: without it a power cut after the rename can leave an empty file.
      await writeFile(`${path}.tmp`, JSON.stringify(value(), null, 2), { flush: true });
      await rename(`${path}.tmp`, path);
    });
    this.queue = job.catch(() => {});
    return job;
  }
}
