import { textsFor } from '../src/core/i18n.ts';
import type { Message } from '../src/core/i18n.ts';
import { toDxf as toDxfIn } from '../src/core/dxf.ts';
import { renderLabel as renderLabelIn } from '../src/core/label.ts';
import type { LabelSize } from '../src/core/label.ts';
import * as names from '../src/core/names.ts';
import { resolve as resolveAny } from '../src/core/selection.ts';
import type { DriveDefaults, DriveSpec, Resolved, Selection } from '../src/core/types.ts';

/** English, so that the tests read like the label. */
export const EN = textsFor('en');

/** With the name and the messages as text, to compare them in the tests. */
export function resolve(sel: Selection, defaults?: DriveDefaults): Resolved & { name: string } {
  const r = resolveAny(sel, defaults);
  const errors = r.errors.map((e) => ({ field: e.field, message: EN.say(e.message) as unknown as Message }));
  return { ...r, name: names.partName(r, EN), errors };
}
export const designation = (r: Resolved) => names.designation(r, EN);
export const driveText = (d: DriveSpec) => names.driveText(d, EN);
export const formatMm = (n: number) => EN.mm(n);
export const renderLabel = (r: Resolved, size: LabelSize) => renderLabelIn(r, size, EN);
export const toDxf = (r: Resolved) => toDxfIn(r, EN);
