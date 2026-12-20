import { homedir } from 'node:os';
import { join } from 'node:path';

/**
 * Folder for the settings, the history and the log: %LOCALAPPDATA%\ScrewLabels on Windows,
 * ~/.local/share/screw-labels elsewhere. SCREW_LABELS_DATA names another folder.
 */
export function dataDir(env: NodeJS.ProcessEnv = process.env, home = homedir()): string {
  if (env.SCREW_LABELS_DATA) return env.SCREW_LABELS_DATA;
  if (env.LOCALAPPDATA) return join(env.LOCALAPPDATA, 'ScrewLabels');
  return join(env.XDG_DATA_HOME || join(home, '.local', 'share'), 'screw-labels');
}
