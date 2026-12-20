import { bytesPerRow } from './bitmap.ts';
import type { Bitmap } from './bitmap.ts';

export const MAX_QTY = 50;

/**
 * ZPL for one label as an image: ribbon (^MTT), roll with gaps (^MNY).
 * shiftX and shiftY are in dots; positive is right and down.
 */
export function buildZpl(b: Bitmap, o: { qty: number; shiftX?: number; shiftY?: number }): string {
  if (!Number.isInteger(o.qty) || o.qty < 1 || o.qty > MAX_QTY)
    throw new RangeError(`The number of labels must be from 1 to ${MAX_QTY}.`);
  const row = bytesPerRow(b.width);
  const total = row * b.height;
  if (b.data.length !== total) throw new RangeError('Bad image: the length does not match its size.');
  let hex = '';
  for (const byte of b.data) hex += byte.toString(16).padStart(2, '0');
  const left = -(o.shiftX ?? 0) || 0; // ^LS shifts to the left
  return (
    `^XA^MNY^MTT^PON^LH0,0^PW${b.width}^LL${b.height}^LS${left}^LT${o.shiftY ?? 0}` +
    `^FO0,0^GFA,${total},${total},${row},${hex.toUpperCase()}^FS^PQ${o.qty}^XZ`
  );
}
