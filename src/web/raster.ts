import cyrillic500 from '@fontsource/fira-sans/files/fira-sans-cyrillic-500-normal.woff2?url';
import cyrillic700 from '@fontsource/fira-sans/files/fira-sans-cyrillic-700-normal.woff2?url';
import latinExt500 from '@fontsource/fira-sans/files/fira-sans-latin-ext-500-normal.woff2?url';
import latinExt700 from '@fontsource/fira-sans/files/fira-sans-latin-ext-700-normal.woff2?url';
import latin500 from '@fontsource/fira-sans/files/fira-sans-latin-500-normal.woff2?url';
import latin700 from '@fontsource/fira-sans/files/fira-sans-latin-700-normal.woff2?url';
import { DOTS_PER_MM, bytesPerRow, fromRgba, toDots } from '../core/bitmap.ts';
import type { Bitmap, Dpi } from '../core/bitmap.ts';
import type { Label, PlacedText } from '../core/label.ts';

const LATIN = 'U+0000-00FF, U+0131, U+0152-0153, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2212, U+2215';
const LATIN_EXT = 'U+0100-0130, U+0132-0151, U+0154-02BA';
const CYRILLIC = 'U+0400-045F, U+0490-0491, U+2116';
const FILES = [
  { url: latin500, weight: '500', unicodeRange: LATIN },
  { url: latin700, weight: '700', unicodeRange: LATIN },
  { url: latinExt500, weight: '500', unicodeRange: LATIN_EXT },
  { url: latinExt700, weight: '700', unicodeRange: LATIN_EXT },
  { url: cyrillic500, weight: '500', unicodeRange: CYRILLIC },
  { url: cyrillic700, weight: '700', unicodeRange: CYRILLIC },
];
const FAMILY = 'Fira Sans Label';

let fonts: Promise<void> | null = null;
/** Waits for the real loading: a label without its font must not be printed. */
function loadFonts(): Promise<void> {
  fonts ??= Promise.all(
    FILES.map(({ url, ...descriptors }) => new FontFace(FAMILY, `url("${url}") format("woff2")`, descriptors).load()),
  )
    .then((faces) => faces.forEach((face) => document.fonts.add(face)))
    .catch((error: unknown) => {
      fonts = null;
      throw error;
    });
  return fonts;
}

function drawText(context: CanvasRenderingContext2D, t: PlacedText, dots: number) {
  context.save();
  context.font = `${t.weight} ${t.size * dots}px "${FAMILY}", sans-serif`;
  context.fontKerning = 'none';
  context.textRendering = 'geometricPrecision';
  context.fillStyle = t.fill;
  const width = t.width * dots;
  const offset = t.anchor === 'start' ? 0 : t.anchor === 'end' ? width : width / 2;
  context.translate(t.x * dots - offset, t.y * dots);
  // Squeeze only when the text is really wider than the place for it.
  const natural = context.measureText(t.text).width;
  if (natural > width) context.scale(width / natural, 1);
  context.fillText(t.text, 0, 0);
  context.restore();
}

/** Draws the label in the dots of the printer. The same image is both the preview and the print. */
export async function rasterize(label: Label, dpi: Dpi): Promise<{ canvas: HTMLCanvasElement; bitmap: Bitmap }> {
  const width = toDots(label.w, dpi);
  const height = toDots(label.h, dpi);
  await loadFonts();
  const svg = label.svg.replace(/width="[\d.]+mm" height="[\d.]+mm"/, `width="${width}" height="${height}" preserveAspectRatio="none"`);
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    for (const text of label.texts) drawText(context, text, DOTS_PER_MM[dpi]);

    const pixels = context.getImageData(0, 0, width, height);
    const bitmap = fromRgba(pixels.data, width, height);
    const row = bytesPerRow(width);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const black = bitmap.data[y * row + (x >> 3)]! & (0x80 >> (x & 7));
        const i = (y * width + x) * 4;
        pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = black ? 0 : 255;
        pixels.data[i + 3] = 255;
      }
    context.putImageData(pixels, 0, 0);
    return { canvas, bitmap };
  } finally {
    URL.revokeObjectURL(url);
  }
}
