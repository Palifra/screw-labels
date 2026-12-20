import { factsOf } from './facts.ts';
import type { Facts } from './facts.ts';
import { FONT_WIDTHS } from './font-metrics.ts';
import { buildPart, pictogram } from './geometry.ts';
import type { Texts } from './i18n.ts';
import { isRod } from './selection.ts';
import type { Resolved } from './types.ts';

export type LabelSize = '50x25' | '50x30' | '50x50';

export const LABEL_SIZES: Record<LabelSize, { w: number; h: number; name: string }> = {
  '50x25': { w: 50, h: 25, name: '50×25 mm' },
  '50x30': { w: 50, h: 30, name: '50×30 mm' },
  '50x50': { w: 50, h: 50, name: '50×50 mm' },
};

type Weight = 500 | 700;

export interface PlacedText {
  text: string;
  x: number;
  y: number;
  size: number;
  weight: Weight;
  anchor: 'start' | 'middle' | 'end';
  /** Width of the printed text in mm, after squeezing if there was any. */
  width: number;
  fill: '#000' | '#fff';
}

export interface Label {
  /** Only the shapes, as an SVG of its own with a viewBox in mm. The text is in texts and is written separately. */
  svg: string;
  w: number;
  h: number;
  trueScale: boolean;
  texts: PlacedText[];
}

const MIN_TEXT = 2.2;
/** Below this diameter the silhouette cannot be read, so a long screw is drawn with a break. */
const MIN_SHANK = 1.8;
/** A rod of one metre is always drawn with a break, so it can be thicker. */
const MIN_ROD = 4.5;

const n = (v: number) => Number(v.toFixed(3));

const widest: Record<Weight, number> = {
  500: Math.max(...Object.values(FONT_WIDTHS[500])),
  700: Math.max(...Object.values(FONT_WIDTHS[700])),
};

export function textWidth(text: string, size: number, weight: Weight): number {
  let em = 0;
  for (const char of text) em += FONT_WIDTHS[weight][char] ?? widest[weight];
  return em * size;
}

interface TextOptions {
  max: number;
  width: number;
  weight?: Weight;
  anchor?: PlacedText['anchor'];
  fill?: PlacedText['fill'];
}

/** Collects the shapes and the text of one label. */
class Canvas {
  readonly texts: PlacedText[] = [];
  private readonly shapes: string[] = [];

  render(): string {
    return this.shapes.join('');
  }

  add(svg: string) {
    this.shapes.push(svg);
  }

  /** Makes the text smaller down to MIN_TEXT, and then squeezes it in width. */
  text(text: string, x: number, y: number, o: TextOptions) {
    if (text === '') return;
    const weight = o.weight ?? 700;
    const size = Math.max(MIN_TEXT, Math.min(o.max, o.width / textWidth(text, 1, weight)));
    const width = Math.min(textWidth(text, size, weight), o.width);
    this.texts.push({ text, x, y, size, weight, anchor: o.anchor ?? 'start', width, fill: o.fill ?? '#000' });
  }

  bar(f: Facts, height: number) {
    this.add(`<rect x="1" y="1" width="48" height="${height}" rx="0.7"/>`);
    const y = 1 + height * 0.73;
    const max = height * 0.64;
    const side = f.side ? Math.min(20, textWidth(f.side, max, 700)) : 0;
    this.text(f.title, 2.4, y, { max, width: 45.2 - (side ? side + 1.5 : 0), fill: '#fff' });
    this.text(f.side, 47.6, y, { max, width: side, anchor: 'end', fill: '#fff' });
  }

  framed(text: string, x: number, y: number, w: number, h: number) {
    this.add(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="0.7" fill="none" stroke="#000" stroke-width="0.35"/>`);
    this.text(text, x + w / 2, y + h * 0.72, { max: h * 0.66, width: w - 1.5, anchor: 'middle' });
  }

  note(text: string, x: number, centerY: number, width: number, height: number) {
    const max = Math.min(3.6, height * 0.6);
    if (textWidth(text, MIN_TEXT + 0.4, 700) <= width) {
      this.text(text, x, centerY + Math.min(max, width / textWidth(text, 1, 700)) * 0.35, { max, width });
      return;
    }
    const [first, second] = splitInTwo(text);
    const lineMax = height * 0.42;
    this.text(first, x, centerY - height * 0.08, { max: lineMax, width });
    this.text(second, x, centerY + height * 0.42, { max: lineMax, width });
  }
}

function splitInTwo(text: string): [string, string] {
  const middle = text.length / 2;
  const spaces = [...text.matchAll(/ /g)].map((m) => m.index);
  const at = spaces.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0];
  if (at !== undefined && Math.abs(at - middle) <= text.length / 4) return [text.slice(0, at), text.slice(at + 1)];
  return [text.slice(0, Math.ceil(middle)), text.slice(Math.ceil(middle))];
}

/** Silhouette aligned left on x and centred on centerY. Returns the scale. */
function silhouette(c: Canvas, r: Resolved, x: number, centerY: number, w: number, h: number): number {
  const part = buildPart(r);
  const span = part.x1 - part.x0;
  if (r.length === null) {
    // Nuts and washers lie flat, and an eye stands with its thread down.
    const scale = Math.min(1, w / (2 * part.halfHeight), h / span);
    const turn = part.sideways ? 1 : -1;
    const middle = ((part.x0 + part.x1) / 2) * scale;
    c.add(
      `<g transform="translate(${n(x + part.halfHeight * scale)} ${n(centerY - turn * middle)}) scale(${n(scale)}) rotate(${turn * 90})">${part.solid(scale)}</g>`,
    );
    return scale;
  }
  const fitHeight = Math.min(1, h / (2 * part.halfHeight));
  let scale = Math.min(fitHeight, w / span);
  let drawn = part;
  let cut = '';
  const thinnest = isRod(r.type) ? MIN_ROD : MIN_SHANK;
  if (r.d * scale < thinnest) {
    const wanted = Math.min(fitHeight, thinnest / r.d);
    const length = Math.min(r.length, w / wanted + part.x0);
    if (length < r.length && length > 2 * r.d) {
      const threadLength = (r.threadLength! * length) / r.length;
      drawn = buildPart({ ...r, length, threadLength });
      scale = wanted;
      const at = threadLength < length * 0.8 ? (length - threadLength) / 2 + (part.x0 === 0 ? r.height / 2 : 0) : length / 2;
      const lean = 0.35 / scale;
      cut = `<path d="M${n(at + lean)} ${n(-r.d)}L${n(at - lean)} ${n(r.d)}" stroke="#fff" stroke-width="${n(0.7 / scale)}"/>`;
    }
  }
  c.add(
    `<g transform="translate(${n(x - drawn.x0 * scale)} ${n(centerY)}) scale(${n(scale)})">${drawn.solid(scale)}${cut}</g>`,
  );
  return cut ? 0 : scale;
}

function small(c: Canvas, r: Resolved, T: Texts, tall: boolean): boolean {
  const f = factsOf(r, T);
  c.bar(f, 5.2);
  // The stroke of Ø is higher than the letters.
  const max = tall ? 12.2 : f.mark.startsWith('Ø') ? 10.8 : 11.8;
  c.text(f.mark, 1.8, tall ? 16.6 : 15.4, { max, width: 36 });
  c.add(pictogram(r, 43.2, tall ? 11.6 : 10.6, tall ? 8.4 : 7.4));
  c.text(f.tool, 43.2, tall ? 19.8 : 17.8, { max: 3.4, width: 10.5, anchor: 'middle' });
  const y = tall ? 23.8 : 20.9;
  const h = tall ? 9.4 : 5.8;
  if (r.note) c.note(r.note, 1.8, y, 30, h);
  else silhouette(c, r, 2, y, r.length === null ? 20 : 29, h);
  c.framed(f.box, 33.5, tall ? 23.2 : 19.2, 15.3, tall ? 5.2 : 4.7);
  return false;
}

function large(c: Canvas, r: Resolved, T: Texts): boolean {
  const f = factsOf(r, T);
  c.bar(f, 6.4);
  c.text(f.mark, 1.8, 20.2, { max: 15.4, width: 46.4 });

  const y = r.note ? 27.4 : 29.8;
  const h = r.note ? 9.4 : 14;
  let scale: number;
  if (r.length === null) {
    const part = buildPart(r);
    scale = Math.min(1, h / (2 * part.halfHeight));
    c.add(`<g transform="translate(${n(2 + part.halfHeight * scale)} ${y}) scale(${n(scale)})">${part.top()}</g>`);
    const sideX = 7 + 2 * part.halfHeight * scale;
    const width = 2 * part.halfHeight * scale;
    silhouette(c, r, sideX, y, width, h);
  } else scale = silhouette(c, r, 2, y, 46, h);
  const trueScale = scale > 0.9999;
  if (r.note) c.text(r.note, 1.8, 36.4, { max: 3.4, width: 42.8 }); // the place on the right is for 1:1

  c.add('<path d="M1 38.2H49M21 39.2V48.6M36.4 39.2V48.6" fill="none" stroke="#000" stroke-width="0.35"/>');
  c.add(pictogram(r, 5.6, 43.8, 8));
  for (const [i, [x, width]] of ([[11, 9.4], [22.2, 13.4], [37.6, 11]] as const).entries()) {
    const [caption, value] = f.cells[i]!;
    if (value === '') continue;
    c.text(caption, x, 41.6, { max: 2.5, width, weight: 500 });
    c.text(value, x, 46.8, { max: 4.3, width });
  }
  if (trueScale) c.text('1:1', 48.6, 37, { max: 2.5, width: 6, weight: 500, anchor: 'end' });
  return trueScale;
}

/** T is the language of the label, which can differ from that of the program. */
export function renderLabel(r: Resolved, size: LabelSize, T: Texts): Label {
  const { w, h } = LABEL_SIZES[size];
  const c = new Canvas();
  const trueScale = size === '50x50' ? large(c, r, T) : small(c, r, T, size === '50x30');
  return { w, h, trueScale, texts: c.texts, svg: wrapSvg(w, h, c) };
}

function wrapSvg(w: number, h: number, c: Canvas): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}mm" height="${h}mm" ` +
    `fill="#000">${c.render()}</svg>`
  );
}
