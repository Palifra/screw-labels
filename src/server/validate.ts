import { MAX_SHIFT, isNetworkAddress } from '../core/api.ts';
import type { PrintRequest, PrinterConfig } from '../core/api.ts';
import { bytesPerRow } from '../core/bitmap.ts';
import { CATALOG } from '../core/catalog.ts';
import { isLang } from '../core/i18n.ts';
import type { Lang } from '../core/i18n.ts';
import { LABEL_SIZES } from '../core/label.ts';
import { DRIVE_KINDS, isBitNumber, resolve } from '../core/selection.ts';
import type { DriveKind, Selection } from '../core/types.ts';
import { MAX_QTY } from '../core/zpl.ts';

type Dict = Record<string, unknown>;
const isDict = (v: unknown): v is Dict => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
/** Unknown fields are refused, so that they do not get into the saved data. */
const onlyKeys = (v: Dict, keys: string[]) => Object.keys(v).every((k) => keys.includes(k));
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

const isDriveKind = (v: unknown): v is DriveKind => DRIVE_KINDS.includes(v as DriveKind);

const OVERRIDES: Record<string, (v: unknown) => boolean> = {
  pitch: isNumber,
  threadLength: (v) => v === 'full' || isNumber(v),
  head: isNumber,
  height: isNumber,
  hole: isNumber,
  drive: (v) => isDict(v) && onlyKeys(v, ['kind', 'value']) && isDriveKind(v.kind) && isNumber(v.value),
  material: (v) => isText(v, 100),
  standard: (v) => isText(v, 100),
  note: (v) => isText(v, 100),
  use: (v) => isText(v, 100),
  depth: isNumber,
};

/** True when the selection exists in the catalogue and has no impossible sizes. */
export function isSelection(v: unknown): v is Selection {
  if (!isDict(v) || !isDict(v.overrides)) return false;
  if (!onlyKeys(v, ['type', 'd', 'length', 'customLength', 'material', 'driveKind', 'knurled', 'slot', 'cross', 'overrides'])) return false;
  const type = CATALOG.find((t) => t.id === v.type);
  const size = type?.sizes.find((s) => s.d === v.d);
  if (!size || typeof v.customLength !== 'boolean' || !isText(v.material, 100)) return false;
  for (const extra of [v.knurled, v.slot])
    if (extra !== undefined && (extra !== true || type?.shape !== 'carriage')) return false;
  if (v.cross !== undefined && (v.cross !== true || v.slot || size?.cross === undefined)) return false;
  if (v.driveKind !== null && !isDriveKind(v.driveKind)) return false;
  if (size.lengths.length === 0 ? v.length !== null : !isNumber(v.length)) return false;
  if (size.lengths.length > 0 && !v.customLength && !size.lengths.includes(v.length as number)) return false;
  if (!Object.entries(v.overrides).every(([key, value]) => Object.hasOwn(OVERRIDES, key) && OVERRIDES[key]!(value))) return false;
  return resolve(v as unknown as Selection).errors.length === 0;
}

export function isPrintRequest(v: unknown): v is PrintRequest {
  if (!isDict(v) || !isDict(v.bitmap)) return false;
  const { width, height, data } = v.bitmap;
  return (
    isText(v.jobId, 100) &&
    v.jobId !== '' &&
    isText(v.printerId, 100) &&
    Object.hasOwn(LABEL_SIZES, String(v.size)) &&
    Number.isInteger(v.qty) &&
    (v.qty as number) >= 1 &&
    (v.qty as number) <= MAX_QTY &&
    isSelection(v.selection) &&
    isLang(v.lang) &&
    Number.isInteger(width) &&
    Number.isInteger(height) &&
    typeof data === 'string' &&
    Buffer.from(data, 'base64').length === bytesPerRow(width as number) * (height as number) &&
    (v.test === undefined || v.test === true)
  );
}

export function isPrinter(v: unknown): v is PrinterConfig {
  return (
    isDict(v) &&
    onlyKeys(v, ['id', 'name', 'kind', 'address', 'dpi', 'lastSize', 'shiftX', 'shiftY']) &&
    isText(v.id, 100) &&
    v.id !== '' &&
    isText(v.name, 40) &&
    v.name.trim() !== '' &&
    (v.kind === 'network' ? isNetworkAddress(v.address) : v.kind === 'windows' && isText(v.address, 220) && v.address !== '') &&
    (v.dpi === 203 || v.dpi === 300) &&
    Object.hasOwn(LABEL_SIZES, String(v.lastSize)) &&
    [v.shiftX, v.shiftY].every((s) => isNumber(s) && Math.abs(s) <= MAX_SHIFT)
  );
}

/** value null removes the saved bit. */
export function isDriveDefault(v: unknown): v is { key: string; value: number | null } {
  return (
    isDict(v) &&
    isText(v.key, 60) &&
    /^[a-z0-9]+:[\d.]+:(TX|PZ|PH)$/.test(v.key) &&
    (v.value === null || isBitNumber(v.value))
  );
}

/** labelLanguage: null means “same as the program”. */
export function isLanguageChoice(v: unknown): v is { language?: Lang; labelLanguage?: Lang | null } {
  return (
    isDict(v) &&
    onlyKeys(v, ['language', 'labelLanguage']) &&
    (v.language === undefined || isLang(v.language)) &&
    (v.labelLanguage === undefined || v.labelLanguage === null || isLang(v.labelLanguage))
  );
}
