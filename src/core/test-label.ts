import { LABEL_SIZES, textWidth } from './label.ts';
import type { Label, LabelSize, PlacedText } from './label.ts';

const RULER = 40;

/** Label for checking shift and scale: a frame 1 mm from the edge, crosses in the corners and a ruler. */
export function renderTestLabel(size: LabelSize): Label {
  const { w, h, name } = LABEL_SIZES[size];
  const x0 = (w - RULER) / 2;
  const y0 = h / 2 + 1;
  const cross = (x: number, y: number) => `M${x - 2} ${y}H${x + 2}M${x} ${y - 2}V${y + 2}`;
  let ticks = '';
  for (let mm = 0; mm <= RULER; mm++)
    ticks += `<path data-mm="${mm}" d="M${x0 + mm} ${y0}v${mm % 10 === 0 ? 4 : mm % 5 === 0 ? 3 : 2}"/>`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}mm" height="${h}mm" fill="none" stroke="#000" stroke-width="0.25">` +
    `<rect x="1" y="1" width="${w - 2}" height="${h - 2}"/>` +
    `<path d="${cross(4, 4)}${cross(w - 4, 4)}${cross(4, h - 4)}${cross(w - 4, h - 4)}"/>${ticks}</svg>`;
  const text = (value: string, y: number, fontSize: number): PlacedText => ({
    text: value,
    x: w / 2,
    y,
    size: fontSize,
    weight: 700,
    anchor: 'middle',
    width: textWidth(value, fontSize, 700),
    fill: '#000',
  });
  return { w, h, svg, trueScale: true, texts: [text(name, y0 - 3.5, 4.5), text('40 mm', y0 + 8, 3)] };
}
