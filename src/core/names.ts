import type { Texts } from './i18n.ts';
import { isBit, prefixOf } from './selection.ts';
import type { DriveSpec, Resolved, TypeDef } from './types.ts';

// Everything that turns sizes into text in some language.

export const typeName = (type: TypeDef, T: Texts) => T.words.types[type.id]![0];
export const variantName = (type: TypeDef, T: Texts) => T.words.types[type.id]![2] ?? typeName(type, T);

/** Name for the label. For a hex bolt it tells the thread as it really is. */
export function partName(r: Resolved, T: Texts): string {
  let name = T.words.types[r.type.id]![1];
  if (r.type.threadInName) return T.t(r.fullThread ? 'name.threadFull' : 'name.threadPart', { name });
  if (!r.knurled && !r.slot && !r.cross) return name;
  name = typeName(r.type, T);
  if (r.slot) name = T.t('name.slot', { name });
  if (r.cross) name = T.t('name.cross', { name });
  return r.knurled ? T.t('name.serrated', { name }) : name;
}

export const materialText = (r: Resolved, T: Texts) => r.ownMaterial ?? T.material(r.material);

/** What a wall plug is for: “4.5-6” or “max 40”. Text typed by hand stays as it is. */
export function useText(r: Resolved, T: Texts): string {
  if (r.ownUse !== null) return r.ownUse;
  const max = /^max:(\d+)$/.exec(r.use);
  return max ? T.t('label.upTo', { n: Number(max[1]) }) : T.decimal(r.use);
}

export function driveText(d: DriveSpec, T: Texts): string {
  if (isBit(d.kind)) return `${d.kind}${d.value}`;
  return d.kind === 'SL' ? T.t('label.toolSlot', { n: d.value }) : `${T.mm(d.value)} mm`;
}

export function designation(r: Resolved, T: Texts): string {
  const parts = [prefixOf(r.type) + T.mm(r.d)];
  if (r.finePitch) parts.push(T.mm(r.pitch!));
  if (r.length !== null) parts.push(T.mm(r.length));
  return parts.join('×');
}

/** “M8×40, Socket head screw, DIN 912, 8.8 zinc” */
export const describe = (r: Resolved, T: Texts) =>
  [partName(r, T), r.standard, materialText(r, T), r.note].filter(Boolean).join(', ');
