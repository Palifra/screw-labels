import { GROUPS, findType } from './catalog.ts';
import type { MessageKey, Message } from './i18n.ts';
import type {
  DriveDefaults,
  DriveKind,
  DriveSpec,
  FieldError,
  Overrides,
  Resolved,
  Selection,
  Shape,
  SizeDef,
  TypeDef,
} from './types.ts';

export const LENGTH_LIMITS = { min: 3, max: 300, step: 0.5 };
export const TEXT_LIMITS = { material: 12, standard: 12, note: 24, use: 12 } as const;
const BIT_LIMITS = { min: 1, max: 100 };

export const DRIVE_KINDS: readonly DriveKind[] = ['hexIn', 'hexOut', 'TX', 'PZ', 'PH', 'SL'];
/** TX, PZ and PH are measured by bit number, not in millimetres. */
export const isBit = (kind: DriveKind) => kind === 'TX' || kind === 'PZ' || kind === 'PH';
export const isBitNumber = (v: unknown): v is number =>
  Number.isInteger(v) && (v as number) >= BIT_LIMITS.min && (v as number) <= BIT_LIMITS.max;

export const nearest = (values: number[], target: number) =>
  values.reduce((best, v) => (Math.abs(v - target) < Math.abs(best - target) ? v : best));

export const isRod = (type: TypeDef) => type.shape === 'rod';
/** Parts without a head: the size d is their thickness as well. */
export const HEADLESS: ReadonlySet<Shape> = new Set<Shape>([
  'rod', 'setScrew', 'plug', 'framePlug', 'cavity', 'boltAnchor', 'dropIn', 'ringShaft', 'ringBore', 'splitPin', 'pin', 'springPin',
  'eyeBolt', 'eyeNut', 'eyeShank', 'ropeClip',
]);
export const isHeadless = (type: TypeDef) => HEADLESS.has(type.shape);
export const hasLength = (type: TypeDef) => type.sizes[0]!.lengths.length > 0;

export const groupOf = (type: TypeDef) => GROUPS.find((g) => g.id === type.group)!;
export const prefixOf = (type: TypeDef) => type.prefix ?? groupOf(type).prefix;

export function sizeOf(sel: Pick<Selection, 'type' | 'd'>): SizeDef {
  const size = findType(sel.type).sizes.find((s) => s.d === sel.d);
  if (!size) throw new Error(`No size ${sel.d} for ${sel.type}`);
  return size;
}

/** Drives that the chosen size offers. A carriage bolt has one only with a cross. */
export function drivesOf(sel: Pick<Selection, 'type' | 'd' | 'cross'>): DriveSpec[] {
  const size = sizeOf(sel);
  return sel.cross && size.cross !== undefined ? [{ kind: 'PH', value: size.cross }] : size.drives;
}

export const driveKey = (type: string, d: number, kind: DriveKind) => `${type}:${d}:${kind}`;

/** Takes a change and returns a selection that exists in the catalogue. */
export function change(sel: Selection, patch: Partial<Selection>): Selection {
  const next = { ...sel, ...patch };
  if (next.type !== sel.type || next.d !== sel.d) {
    next.overrides = patch.overrides ?? {};
    next.customLength = patch.customLength ?? false;
  }
  const type = findType(next.type);
  next.d = nearest(type.sizes.map((s) => s.d), next.d);
  const size = sizeOf(next);

  if (size.lengths.length === 0) {
    next.length = null;
    next.customLength = false;
  } else if (!next.customLength) {
    // A rod of one metre says nothing about the length of the next screw.
    const wanted = isRod(findType(sel.type)) && !isRod(type) ? 40 : (next.length ?? 40);
    next.length = nearest(size.lengths, wanted);
  }
  const carriage = type.shape === 'carriage';
  if (!carriage || !next.knurled) delete next.knurled;
  if (!carriage || !next.slot) delete next.slot;
  if (!next.cross || next.slot || size.cross === undefined) delete next.cross;
  if (!type.materials.includes(next.material)) next.material = type.materials[0]!;
  const drives = drivesOf(next);
  if (!drives.some((d) => d.kind === next.driveKind)) next.driveKind = drives[0]?.kind ?? null;
  if (drives.length === 0 && next.overrides.drive) {
    const { drive: _drive, ...overrides } = next.overrides;
    next.overrides = overrides;
  }
  return next;
}

/** The same screw with another thread or point: everything that does not depend on the thread stays. */
export function switchVariant(sel: Selection, type: string): Selection {
  const { threadLength: _thread, standard: _standard, ...overrides } = sel.overrides;
  const next = change(sel, { type, overrides, customLength: sel.customLength });
  return resolve(next).errors.some((e) => e.field === 'length') ? change(next, { customLength: false }) : next;
}

export const DEFAULT_SELECTION: Selection = change(
  { type: 'din912', d: 8, length: 40, customLength: false, material: '', driveKind: null, overrides: {} },
  {},
);

const WRENCHED: ReadonlySet<Shape> = new Set<Shape>(['hex', 'nut', 'flangeNut', 'capNut', 'squareNut']);
/** For these shapes the key size is the size of the head as well. */
export const headIsDrive = (type: TypeDef) => WRENCHED.has(type.shape);

function defaultThreadLength(type: TypeDef, d: number, length: number, pitch: number | null): number {
  if (type.thread === 'metricPartial') {
    const longer = !type.threadGrows || length <= 125 ? 0 : length <= 200 ? 6 : 19;
    const b = 2 * d + (type.threadExtra ?? 12) + longer;
    return length > b + 3 * (pitch ?? 0) ? b : length;
  }
  if (type.thread === 'woodPartial' && length >= 50) return length * 0.6;
  return length;
}

/** The standard without a change by hand. DIN 603 has only a square neck and no slot. */
export const standardOf = (sel: Selection): string => (sel.knurled || sel.slot || sel.cross ? '' : findType(sel.type).standard);

export function resolve(sel: Selection, defaults: DriveDefaults = {}): Resolved {
  const type = findType(sel.type);
  const size = sizeOf(sel);
  const o = sel.overrides;

  let drive: DriveSpec | null = null;
  const drives = drivesOf(sel);
  if (drives.length > 0) {
    const base = drives.find((d) => d.kind === sel.driveKind) ?? drives[0]!;
    drive = o.drive ?? { kind: base.kind, value: defaults[driveKey(sel.type, sel.d, base.kind)] ?? base.value };
  }
  const head = headIsDrive(type) ? drive!.value : (o.head ?? size.head);
  const height = o.height ?? size.height;
  const hole = size.hole === undefined ? null : (o.hole ?? size.hole);
  const pitch = size.pitch === undefined ? null : (o.pitch ?? size.pitch);
  const neck = sel.knurled ? 0 : (size.neck ?? 0);
  const length = sel.length;
  let threadLength: number | null = null;
  if (length !== null)
    threadLength =
      o.threadLength === 'full' ? length - neck : (o.threadLength ?? Math.min(length - neck, defaultThreadLength(type, sel.d, length, pitch)));

  const resolved: Resolved = {
    type,
    size,
    d: sel.d,
    length,
    head,
    height,
    hole,
    neck,
    knurled: sel.knurled === true,
    slot: sel.slot === true,
    cross: sel.cross === true,
    pitch,
    finePitch: pitch !== null && pitch !== size.pitch,
    threadLength,
    fullThread: threadLength === length,
    drive,
    material: sel.material,
    ownMaterial: o.material ?? null,
    standard: o.standard ?? standardOf(sel),
    note: o.note ?? '',
    drill: size.drill ?? null,
    depth: o.depth ?? (length === null ? null : (size.depth?.[length] ?? null)),
    use: typeof size.use === 'object' ? (size.use[length ?? 0] ?? '') : (size.use ?? ''),
    ownUse: o.use ?? null,
    changed: (Object.keys(o) as (keyof Overrides)[]).filter((k) => o[k] !== undefined),
    errors: [],
  };
  resolved.errors = validate(resolved);
  return resolved;
}

/**
 * The selection with its drive written so that, with the default bits `to`, it gives what it gives with `from`.
 * Without this the same label would change when the user saves another default bit.
 */
export function pinDrive(sel: Selection, from: DriveDefaults, to: DriveDefaults): Selection {
  const { drive } = resolve(sel, from);
  if (!drive || drive.value === resolve(sel, to).drive!.value) return sel;
  return { ...sel, overrides: { ...sel.overrides, drive } };
}

function validate(r: Resolved): FieldError[] {
  const errors: FieldError[] = [];
  const fail = (field: FieldError['field'], key: MessageKey, params?: Message['params']) =>
    errors.push({ field, message: params ? { key, params } : { key } });

  if (hasLength(r.type)) {
    const { min, step } = LENGTH_LIMITS;
    const max = r.type.maxLength ?? LENGTH_LIMITS.max;
    if (r.length === null || r.length < min || r.length > max || !Number.isInteger(r.length / step))
      fail('length', 'bad.length', { min, max });
    else if (r.type.shape === 'countersunk' && r.length <= r.height)
      fail('length', 'bad.lengthHead', { n: r.height });
    else if (r.length <= r.neck)
      fail('length', 'bad.lengthNeck', { n: r.neck });
    else if (r.threadLength! > r.length - r.neck)
      fail('threadLength', r.neck > 0 ? 'bad.threadMax' : 'bad.threadScrew', { n: r.length - r.neck });
    else if (r.type.partialOnly && r.threadLength === r.length) fail('length', 'bad.lengthFull');
    if (r.threadLength !== null && r.length !== null && r.length > r.neck && !(r.threadLength > 0))
      fail('threadLength', 'bad.threadMin');
  }
  if (isHeadless(r.type)) {
    if (r.drive && !isBit(r.drive.kind) && r.drive.value >= r.d) fail('drive', 'bad.keyThread');
  } else if (!(r.head > r.d))
    fail(headIsDrive(r.type) ? 'drive' : 'head', 'bad.head', { n: r.d });
  else if (r.drive && !headIsDrive(r.type) && !isBit(r.drive.kind) && r.drive.value >= r.head)
    fail('drive', 'bad.keyHead');
  if (r.drive && isBit(r.drive.kind)) {
    if (!isBitNumber(r.drive.value)) fail('drive', 'bad.bit', BIT_LIMITS);
  } else if (r.drive && !(r.drive.value > 0)) fail('drive', 'bad.keyMin');
  if (!(isHeadless(r.type) && r.length !== null) && !(r.height > 0)) fail('height', 'bad.height');
  if (r.hole !== null) {
    if (r.hole >= r.head) fail('hole', 'bad.holeMax');
    else if (!(r.hole > 0)) fail('hole', 'bad.holeMin');
  }
  if (r.pitch !== null && !(r.pitch >= 0.2 && r.pitch <= r.d / 2))
    fail('pitch', 'bad.pitch', { min: 0.2, max: r.d / 2 });
  if (r.depth !== null && !(r.depth > (r.length ?? 0) * 0.85))
    fail('depth', 'bad.depth', { n: r.length ?? 0 });
  const typed = { material: r.ownMaterial ?? '', standard: r.standard, note: r.note, use: r.ownUse ?? '' };
  for (const field of ['material', 'standard', 'note', 'use'] as const)
    if ([...typed[field]].length > TEXT_LIMITS[field]) fail(field, 'bad.text', { n: TEXT_LIMITS[field] });
  return errors;
}

/** Accepts a comma and a point. Returns null when it is not a positive number. */
export function parseDecimal(text: string): number | null {
  const t = text.trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}
