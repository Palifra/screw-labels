import { LABEL_SIZES } from './label.ts';
import type { LabelSize } from './label.ts';

export type Dpi = 203 | 300;

/** A “203 dpi” print head has exactly 8 dots per millimetre. */
export const DOTS_PER_MM: Record<Dpi, number> = { 203: 8, 300: 11.811 };

/** Black and white image: 1 bit per dot, the highest bit comes first, every row starts on a new byte, 1 = black. */
export interface Bitmap {
  width: number;
  height: number;
  data: Uint8Array;
}

export const toDots = (mm: number, dpi: Dpi) => Math.round(mm * DOTS_PER_MM[dpi]);
export const bytesPerRow = (width: number) => Math.ceil(width / 8);

export function dotsFor(size: LabelSize, dpi: Dpi): { width: number; height: number } {
  const { w, h } = LABEL_SIZES[size];
  return { width: toDots(w, dpi), height: toDots(h, dpi) };
}

export function fromRgba(rgba: Uint8ClampedArray, width: number, height: number): Bitmap {
  const stride = bytesPerRow(width);
  const data = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const luminance = 0.299 * rgba[i]! + 0.587 * rgba[i + 1]! + 0.114 * rgba[i + 2]!;
      const onWhite = 255 + ((luminance - 255) * rgba[i + 3]!) / 255;
      if (onWhite < 127.5) data[y * stride + (x >> 3)]! |= 0x80 >> (x & 7);
    }
  return { width, height, data };
}
