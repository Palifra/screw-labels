import type { Texts } from './i18n.ts';
import { isHeadless, prefixOf } from './selection.ts';
import type { Resolved } from './types.ts';

type Point = readonly [x: number, y: number];

/** One dimension in the CAD coordinates of its view (y up). */
export interface Dim {
  view: 'side' | 'end';
  /** On which side of the view the dimension is. */
  place: 'below' | 'above' | 'left' | 'right';
  a: Point;
  b: Point;
  /** Text in place of the measured value; <> stands for the value. */
  text: string;
}

/**
 * Sizes that are worth a dimension. Estimated sizes, which serve only the drawing, are left out.
 * The order is from the drawing outwards.
 */
export function dimensionsOf(r: Resolved, x0: number, x1: number, T: Texts): Dim[] {
  const out: Dim[] = [];
  const { shape } = r.type;
  const body = r.drill ?? r.size.wire ?? r.d;
  const diameter = '%%c<>';

  const along = (place: 'below' | 'above', from: number, to: number, half: number, text = '') => {
    const y = place === 'below' ? -half : half;
    out.push({ view: 'side', place, a: [from, y], b: [to, y], text });
  };
  const across = (view: Dim['view'], place: 'left' | 'right', size: number, x: number, text: string, y = 0) =>
    out.push({ view, place, a: [x, y - size / 2], b: [x, y + size / 2], text });
  const wide = (size: number, y: number, text = '') =>
    out.push({ view: 'end', place: 'below', a: [-size / 2, y], b: [size / 2, y], text });

  // For a rope clip only the thickness of the rope is certain.
  if (shape === 'ropeClip') {
    const c = r.size.clip!;
    const bend = -r.size.height / 2 + (c.spacing + c.thread) / 2;
    across('end', 'left', r.d, 0, diameter, -(bend - (c.spacing - c.thread) / 2 + r.d / 2));
    return out;
  }

  if (r.length !== null) {
    const known = r.type.thread !== 'woodPartial' || r.changed.includes('threadLength');
    const partial = r.threadLength !== null && r.threadLength < r.length - r.neck - 1e-6;
    if (known && partial && (!isHeadless(r.type) || shape === 'eyeShank')) along('below', r.length - r.threadLength!, r.length, body / 2);
    along('below', 0, r.length, body / 2);
    const thread = `M${T.mm(r.d)}${r.finePitch ? `x${T.mm(r.pitch!)}` : ''}`;
    across('side', 'right', body, x1, r.drill === null && prefixOf(r.type) === 'M' ? thread : diameter);
  }

  if (r.size.eye) {
    const { outer, inner, thick, thread } = r.size.eye;
    const center = r.length === null ? x0 + outer / 2 : 0;
    along('above', center - inner / 2, center + inner / 2, 0, diameter);
    across('end', 'left', outer, 0, diameter);
    wide(thick, 0);
    if (r.length === null) {
      if (thread !== undefined) {
        along('below', 0, thread, r.d / 2);
        across('side', 'right', r.d, x1, `M${T.mm(r.d)}`);
      }
      along('below', x0, 0, outer / 2);
    }
    return out;
  }

  if (r.length === null) along('below', 0, r.height, r.head / 2);
  else if (!isHeadless(r.type) && r.type.standard !== '')
    along('above', shape === 'countersunk' ? 0 : -r.height, shape === 'countersunk' ? r.height : 0, r.head / 2);

  if (r.drive && (r.drive.kind === 'hexOut' || r.drive.kind === 'hexIn')) wide(r.drive.value, 0);
  if (r.size.flange !== undefined) across('end', 'left', r.size.flange, 0, diameter);
  else if (shape === 'wingNut') wide(r.head, 0);
  else if (r.hole !== null) {
    across('end', 'left', r.hole, 0, diameter);
    across('end', 'left', r.head, 0, diameter);
  } else if (shape === 'splitPin') across('end', 'left', r.head, 0, diameter);
  else if (r.size.ring) across('end', 'left', r.head, 0, diameter);
  else if (r.length !== null && !isHeadless(r.type) && shape !== 'hex') across('end', 'left', r.head, 0, diameter);
  return out;
}
