import { dimensionsOf } from './dimensions.ts';
import type { Dim } from './dimensions.ts';
import { buildPart } from './geometry.ts';
import type { Texts } from './i18n.ts';
import { designation, materialText, partName } from './names.ts';
import { prefixOf } from './selection.ts';
import type { Resolved } from './types.ts';

// The drawing as DXF in millimetres, 1:1. Format R12 (AC1009), because every CAD program opens it.

type Layer = 'OUTLINE' | 'THIN' | 'HIDDEN' | 'CENTER' | 'DIMENSIONS' | 'TEXT';
type Point = readonly [x: number, y: number];
type Entity =
  | { kind: 'line'; layer: Layer; a: Point; b: Point }
  | { kind: 'arc'; layer: Layer; c: Point; r: number; from: number; to: number }
  | { kind: 'circle'; layer: Layer; c: Point; r: number }
  | { kind: 'polyline'; layer: Layer; points: Point[]; closed: boolean };

/** Colour as a CAD number, and the line type. */
const LAYERS: Record<Layer, { color: number; type: string }> = {
  OUTLINE: { color: 7, type: 'CONTINUOUS' },
  THIN: { color: 8, type: 'CONTINUOUS' },
  HIDDEN: { color: 3, type: 'HIDDEN' },
  CENTER: { color: 1, type: 'CENTER' },
  DIMENSIONS: { color: 4, type: 'CONTINUOUS' },
  TEXT: { color: 2, type: 'CONTINUOUS' },
};
const LINE_TYPES: [name: string, text: string, dashes: number[]][] = [
  ['CONTINUOUS', 'Solid line', []],
  ['CENTER', 'Center ____ _ ____', [8, -1.5, 1.5, -1.5]],
  ['HIDDEN', 'Hidden __ __ __', [2, -1]],
];
const CURVE_STEPS = 16;

const num = (v: number) => {
  const s = (Math.abs(v) < 5e-7 ? 0 : v).toFixed(6).replace(/0+$/, '');
  return s.endsWith('.') ? `${s}0` : s;
};
const degrees = (rad: number) => (((rad * 180) / Math.PI) % 360 + 360) % 360;

/** The shapes of the SVG drawing. In SVG y grows downwards and in CAD upwards, so it is flipped. */
function read(svg: string): Entity[] {
  const out: Entity[] = [];
  for (const [, tag, body] of svg.matchAll(/<(path|circle|ellipse|rect|polygon)\b([^>]*?)\/>/g)) {
    const attr = (name: string) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(body!)?.[1];
    const value = (name: string) => Number(attr(name) ?? 0);
    // The drawing is asked for with line width 1, so anything thinner is a thin line.
    const layer: Layer = attr('stroke-dasharray') ? 'HIDDEN' : value('stroke-width') < 0.95 ? 'THIN' : 'OUTLINE';
    const center: Point = [value('cx'), -value('cy')];
    if (tag === 'path') readPath(attr('d')!, layer, out);
    else if (tag === 'circle') out.push({ kind: 'circle', layer, c: center, r: value('r') });
    else if (tag === 'ellipse') {
      const [rx, ry] = [value('rx'), value('ry')];
      const points = Array.from({ length: 64 }, (_, i): Point => {
        const a = (Math.PI * i) / 32;
        return [center[0] + rx * Math.cos(a), center[1] + ry * Math.sin(a)];
      });
      out.push(Math.abs(rx - ry) < 1e-6 ? { kind: 'circle', layer, c: center, r: rx } : { kind: 'polyline', layer, points, closed: true });
    } else if (tag === 'polygon') {
      const points = attr('points')!.split(' ').map((p): Point => {
        const [x, y] = p.split(',').map(Number);
        return [x!, -y!];
      });
      points.forEach((a, i) => out.push({ kind: 'line', layer, a, b: points[(i + 1) % points.length]! }));
    } else {
      const [x, y, w, h, r] = [value('x'), value('y'), value('width'), value('height'), value('rx')];
      readPath(
        r > 0
          ? `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}` +
              `H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`
          : `M${x} ${y}H${x + w}V${y + h}H${x}Z`,
        layer,
        out,
      );
    }
  }
  return out;
}

/** The paths of the core use only absolute M, L, H, V, Q, C, A and Z. */
function readPath(d: string, layer: Layer, out: Entity[]): void {
  let at: Point = [0, 0];
  let start: Point = at;
  const flip = ([x, y]: Point): Point => [x, -y];
  const lineTo = (to: Point) => {
    out.push({ kind: 'line', layer, a: flip(at), b: flip(to) });
    at = to;
  };
  for (const [, command, args] of d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)) {
    const v = (args!.match(/-?\d*\.?\d+(?:e-?\d+)?/g) ?? []).map(Number);
    switch (command) {
      case 'M':
        at = start = [v[0]!, v[1]!];
        break;
      case 'L':
        for (let i = 0; i + 1 < v.length; i += 2) lineTo([v[i]!, v[i + 1]!]);
        break;
      case 'H':
        lineTo([v[0]!, at[1]]);
        break;
      case 'V':
        lineTo([at[0], v[0]!]);
        break;
      case 'Z':
        lineTo(start);
        break;
      case 'Q':
      case 'C': {
        const p: Point[] = [at];
        for (let i = 0; i + 1 < v.length; i += 2) p.push([v[i]!, v[i + 1]!]);
        const points = Array.from({ length: CURVE_STEPS + 1 }, (_, i) => flip(bezier(p, i / CURVE_STEPS)));
        out.push({ kind: 'polyline', layer, points, closed: false });
        at = p.at(-1)!;
        break;
      }
      case 'A': {
        const to: Point = [v[5]!, v[6]!];
        out.push(arc(at, to, v[0]!, v[3] === 1, v[4] === 1, layer));
        at = to;
        break;
      }
      default:
        throw new Error(`Unknown SVG command ${command}`);
    }
  }
}

function bezier(points: Point[], t: number): Point {
  let p = points;
  while (p.length > 1)
    p = p.slice(1).map((b, i): Point => {
      const a = p[i]!;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    });
  return p[0]!;
}

function arc(a: Point, b: Point, radius: number, large: boolean, sweep: boolean, layer: Layer): Entity {
  const [hx, hy] = [(b[0] - a[0]) / 2, (b[1] - a[1]) / 2];
  const half = Math.hypot(hx, hy);
  const r = Math.max(radius, half);
  const k = (Math.sqrt(r * r - half * half) / half) * (large === sweep ? -1 : 1);
  const c: Point = [a[0] + hx - hy * k, -(a[1] + hy + hx * k)];
  const angle = (p: Point) => degrees(Math.atan2(-p[1] - c[1], p[0] - c[0]));
  // A DXF arc always runs anticlockwise.
  const [from, to] = sweep ? [angle(b), angle(a)] : [angle(a), angle(b)];
  return { kind: 'arc', layer, c, r, from, to };
}

/** Equal lines of two shapes that touch are kept once, in the stronger layer. */
function unique(all: Entity[]): Entity[] {
  const rank = Object.keys(LAYERS) as Layer[];
  const seen = new Map<string, number>();
  const out: (Entity | null)[] = [];
  for (const e of all) {
    if (e.kind !== 'line') {
      out.push(e);
      continue;
    }
    if (Math.hypot(e.a[0] - e.b[0], e.a[1] - e.b[1]) < 1e-6) continue;
    const key = [e.a, e.b].map(([x, y]) => `${num(x)},${num(y)}`).sort().join('|');
    const before = seen.get(key);
    if (before === undefined) {
      seen.set(key, out.length);
      out.push(e);
    } else if (rank.indexOf(e.layer) < rank.indexOf(out[before]!.layer)) out[before] = e;
  }
  return out.filter((e) => e !== null);
}

const move = (e: Entity, dx: number): Entity => {
  const by = ([x, y]: Point): Point => [x + dx, y];
  if (e.kind === 'line') return { ...e, a: by(e.a), b: by(e.b) };
  if (e.kind === 'polyline') return { ...e, points: e.points.map(by) };
  return { ...e, c: by(e.c) };
};

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
function bounds(all: Entity[]): Box {
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const add = ([x, y]: Point, r = 0) => {
    box.x0 = Math.min(box.x0, x - r);
    box.x1 = Math.max(box.x1, x + r);
    box.y0 = Math.min(box.y0, y - r);
    box.y1 = Math.max(box.y1, y + r);
  };
  for (const e of all) {
    if (e.kind === 'line') [e.a, e.b].forEach((p) => add(p));
    else if (e.kind === 'polyline') e.points.forEach((p) => add(p));
    else add(e.c, e.r);
  }
  return box;
}

/** R12 has no Unicode, so whatever is not ASCII goes as \U+XXXX, and Ø as %%c. */
const encode = (text: string) =>
  [...text.replaceAll('Ø', '%%c')]
    .map((ch) => (/[\x20-\x7e]/.test(ch) ? ch : `\\U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`))
    .join('');

type Pair = [code: number, value: string | number];

function write(e: Entity): Pair[] {
  const point = ([x, y]: Point, at = 0): Pair[] => [[10 + at, num(x)], [20 + at, num(y)], [30 + at, '0.0']];
  switch (e.kind) {
    case 'line':
      return [[0, 'LINE'], [8, e.layer], ...point(e.a), ...point(e.b, 1)];
    case 'circle':
      return [[0, 'CIRCLE'], [8, e.layer], ...point(e.c), [40, num(e.r)]];
    case 'arc':
      return [[0, 'ARC'], [8, e.layer], ...point(e.c), [40, num(e.r)], [50, num(e.from)], [51, num(e.to)]];
    case 'polyline':
      return [
        [0, 'POLYLINE'], [8, e.layer], [66, 1], ...point([0, 0]), [70, e.closed ? 1 : 0],
        ...e.points.flatMap((p): Pair[] => [[0, 'VERTEX'], [8, e.layer], ...point(p)]),
        [0, 'SEQEND'], [8, e.layer],
      ];
  }
}

/** A dimension placed on the drawing: directions, place of the line and text. */
interface Placed {
  vertical: boolean;
  a: Point;
  b: Point;
  /** y of a horizontal line or x of a vertical one. */
  line: number;
  text: string;
  shown: string;
  middle: Point;
  /** The arrows come from outside when there is no room between them. */
  outside: boolean;
}

/** Every next dimension on the same side goes further out. */
function place(dims: Dim[], shift: number, side: Box, end: Box, h: number, T: Texts): Placed[] {
  const taken = new Map<string, number>();
  return dims.map((d) => {
    const box = d.view === 'side' ? side : end;
    const dx = d.view === 'side' ? 0 : shift;
    const level = taken.get(d.view + d.place) ?? 0;
    taken.set(d.view + d.place, level + 1);
    const away = h * (3 + 2.6 * level);
    const vertical = d.place === 'left' || d.place === 'right';
    const line = { below: box.y0 - away, above: box.y1 + away, left: box.x0 + dx - away, right: box.x1 + dx + away }[d.place];
    const [a, b]: Point[] = [[d.a[0] + dx, d.a[1]], [d.b[0] + dx, d.b[1]]];
    const i = vertical ? 1 : 0;
    const [from, to] = [Math.min(a![i], b![i]), Math.max(a![i], b![i])];
    const shown = (d.text || '<>').replace('<>', T.mm(to - from));
    const width = shown.replace('%%c', 'O').length * h * 0.85;
    const outside = to - from < width + h;
    // The text is above the line, and when it does not fit it stands right after it.
    const center = outside ? to + 2 * h + width / 2 : (from + to) / 2;
    const middle: Point = vertical ? [line - h, center] : [center, line + h];
    return { vertical, a: a!, b: b!, line, text: d.text, shown, middle, outside };
  });
}

/** A block with the picture of the dimension, and the dimension itself, so that CAD can edit it. */
function writeDim(d: Placed, name: string, h: number): { block: Pair[]; entity: Pair[]; corners: Point[] } {
  const layer = 'DIMENSIONS';
  const on = (p: Point): Point => (d.vertical ? [d.line, p[1]] : [p[0], d.line]);
  const [p, q] = [on(d.a), on(d.b)];
  const i = d.vertical ? 1 : 0;
  const [low, high] = p[i] <= q[i] ? [p, q] : [q, p];
  const step = (from: Point, by: number, aside = 0): Point => (d.vertical ? [from[0] + aside, from[1] + by] : [from[0] + by, from[1] + aside]);
  const xyz = ([x, y]: Point, at = 0): Pair[] => [[10 + at, num(x)], [20 + at, num(y)], [30 + at, '0.0']];
  const lineOf = (a: Point, b: Point): Pair[] => write({ kind: 'line', layer, a, b });
  /** Extension line: a small gap from the part and a little beyond the dimension line. */
  const helper = (from: Point, to: Point): Pair[] => {
    const k = d.vertical ? 0 : 1;
    const way = Math.sign(to[k] - from[k]) || 1;
    const move = (v: Point, by: number): Point => (d.vertical ? [v[0] + by, v[1]] : [v[0], v[1] + by]);
    return lineOf(move(from, way * h * 0.3), move(to, way * h * 0.5));
  };
  const arrow = (tip: Point, way: 1 | -1): Pair[] => {
    const [left, right] = [step(tip, way * h, h / 6), step(tip, way * h, -h / 6)];
    return [[0, 'SOLID'], [8, layer], ...xyz(left), ...xyz(right, 1), ...xyz(tip, 2), ...xyz(tip, 3)];
  };
  const reach = d.outside ? 2 * h : 0;
  const block: Pair[] = [
    [0, 'BLOCK'], [8, layer], [2, name], [70, 1], ...xyz([0, 0]), [3, name], [1, ''],
    ...helper(d.a, p),
    ...helper(d.b, q),
    ...lineOf(step(low, -reach), step(high, reach)),
    ...arrow(low, d.outside ? -1 : 1),
    ...arrow(high, d.outside ? 1 : -1),
    [0, 'TEXT'], [8, layer], ...xyz(d.middle), [40, num(h)], [1, encode(d.shown)], [50, d.vertical ? '90.0' : '0.0'],
    [72, 4], ...xyz(d.middle, 1),
    ...[d.a, d.b, q].flatMap((v): Pair[] => [[0, 'POINT'], [8, 'DEFPOINTS'], ...xyz(v)]),
    [0, 'ENDBLK'], [8, layer],
  ];
  const entity: Pair[] = [
    [0, 'DIMENSION'], [8, layer], [2, name], ...xyz(q), ...xyz(d.middle, 1), [70, d.outside ? 128 : 0], [1, encode(d.text)], [3, 'STANDARD'],
    ...xyz(d.a, 3), ...xyz(d.b, 4), [50, d.vertical ? '90.0' : '0.0'],
  ];
  const half = (d.shown.length * h * 0.85) / 2;
  const [tx, ty] = d.middle;
  const text: Point[] = d.vertical ? [[tx - h / 2, ty - half], [tx + h / 2, ty + half]] : [[tx - half, ty - h / 2], [tx + half, ty + h / 2]];
  return { block, entity, corners: [p, q, step(low, -reach), step(high, reach), ...text] };
}

const section = (name: string, body: Pair[]): Pair[] => [[0, 'SECTION'], [2, name], ...body, [0, 'ENDSEC']];
const table = (name: string, count: number, body: Pair[]): Pair[] => [[0, 'TABLE'], [2, name], [70, count], ...body, [0, 'ENDTAB']];

/** Side view with its origin on the plane from which the length is measured, and the top view left of it. */
export function toDxf(r: Resolved, T: Texts): string {
  const part = buildPart(r);
  const side = unique(read(part.side(1)));
  const end = unique(read(part.end(1)));
  const [a, b] = [bounds(side), bounds(end)];
  // The texts of the dimensions must fit between the views as well.
  const gap = Math.max(10, r.d);
  const shift = a.x0 - gap - b.x1;
  const over = 3;
  const axis = (p: Point, q: Point): Entity => ({ kind: 'line', layer: 'CENTER', a: p, b: q });
  const drawn: Entity[] = [
    ...side,
    ...end.map((e) => move(e, shift)),
    axis([a.x0 - over, 0], [a.x1 + over, 0]),
    axis([shift + b.x0 - over, 0], [shift + b.x1 + over, 0]),
    axis([shift, b.y0 - over], [shift, b.y1 + over]),
  ];
  const height = Math.min(5, Math.max(2.5, r.d * 0.4));
  // The dimensions are placed from the views without the centre lines, to stand equally far from the part.
  const dims = place(dimensionsOf(r, part.x0, part.x1, T), shift, a, b, height, T).map((d, i) => writeDim(d, `*D${i + 1}`, height));
  const box = bounds([...drawn, { kind: 'polyline', layer: 'DIMENSIONS', closed: false, points: dims.flatMap((d) => d.corners) }]);
  const textY = box.y0 - 3 * height;
  const text = [designation(r, T), partName(r, T), r.standard, materialText(r, T), r.note].filter(Boolean).join(', ');
  const view = Math.max(box.y1 - textY, (box.x1 - box.x0) / 1.6) * 1.15;

  const pairs: Pair[] = [
    ...section('HEADER', [
      [9, '$ACADVER'], [1, 'AC1009'],
      [9, '$INSBASE'], [10, '0.0'], [20, '0.0'], [30, '0.0'],
      [9, '$DIMSTYLE'], [2, 'STANDARD'], [9, '$LUNITS'], [70, 2], [9, '$LUPREC'], [70, 2],
      [9, '$EXTMIN'], [10, num(box.x0)], [20, num(textY)], [30, '0.0'],
      [9, '$EXTMAX'], [10, num(box.x1)], [20, num(box.y1)], [30, '0.0'],
    ]),
    ...section('TABLES', [
      ...table('VPORT', 1, [
        [0, 'VPORT'], [2, '*ACTIVE'], [70, 0], [10, '0.0'], [20, '0.0'], [11, '1.0'], [21, '1.0'],
        [12, num((box.x0 + box.x1) / 2)], [22, num((box.y1 + textY) / 2)],
        [13, '0.0'], [23, '0.0'], [14, '10.0'], [24, '10.0'], [15, '10.0'], [25, '10.0'],
        [16, '0.0'], [26, '0.0'], [36, '1.0'], [17, '0.0'], [27, '0.0'], [37, '0.0'],
        [40, num(view)], [41, '1.6'], [42, '50.0'], [43, '0.0'], [44, '0.0'], [50, '0.0'], [51, '0.0'],
        [71, 0], [72, 100], [73, 1], [74, 1], [75, 0], [76, 0], [77, 0], [78, 0],
      ]),
      ...table('LTYPE', LINE_TYPES.length, LINE_TYPES.flatMap(([name, label, dashes]): Pair[] => [
        [0, 'LTYPE'], [2, name], [70, 0], [3, label], [72, 65], [73, dashes.length],
        [40, num(dashes.reduce((s, v) => s + Math.abs(v), 0))], ...dashes.map((v): Pair => [49, num(v)]),
      ])),
      ...table('LAYER', Object.keys(LAYERS).length + 2, [
        ...['0', 'DEFPOINTS'].flatMap((name): Pair[] => [[0, 'LAYER'], [2, name], [70, 0], [62, 7], [6, 'CONTINUOUS']]),
        ...Object.entries(LAYERS).flatMap(([name, l]): Pair[] => [[0, 'LAYER'], [2, name], [70, 0], [62, l.color], [6, l.type]]),
      ]),
      ...table('STYLE', 1, [
        [0, 'STYLE'], [2, 'STANDARD'], [70, 0], [40, '0.0'], [41, '1.0'], [50, '0.0'], [71, 0], [42, '2.5'], [3, 'arial.ttf'], [4, ''],
      ]),
      // Dimension style: sizes, text above the line and aligned with it, no trailing zeros.
      ...table('DIMSTYLE', 1, [
        [0, 'DIMSTYLE'], [2, 'STANDARD'], [70, 0], [3, ''], [4, ''], [5, ''], [6, ''], [7, ''],
        [40, '1.0'], [41, num(height)], [42, num(height * 0.3)], [43, num(height * 2.6)], [44, num(height * 0.5)],
        [45, '0.0'], [46, '0.0'], [47, '0.0'], [48, '0.0'], [140, num(height)], [141, '0.0'], [142, '0.0'], [143, '25.4'], [144, '1.0'],
        [145, '0.0'], [146, '1.0'], [147, num(height * 0.5)],
        [71, 0], [72, 0], [73, 0], [74, 0], [75, 0], [76, 0], [77, 1], [78, 8],
        [170, 0], [171, 2], [172, 0], [173, 0], [174, 0], [175, 0], [176, 0], [177, 0], [178, 0],
      ]),
    ]),
    ...section('BLOCKS', dims.flatMap((d) => d.block)),
    ...section('ENTITIES', [
      ...drawn.flatMap(write),
      ...dims.flatMap((d) => d.entity),
      [0, 'TEXT'], [8, 'TEXT'], [10, num(box.x0)], [20, num(textY)], [30, '0.0'], [40, num(height)], [1, encode(text)],
    ]),
    [0, 'EOF'],
  ];
  return pairs.map(([code, value]) => `${code}\r\n${value}\r\n`).join('');
}

/** File name in ASCII only, for example M8x40_DIN933.dxf. */
export function dxfName(r: Resolved): string {
  const clean = (text: string) => text.replace(/[^A-Za-z0-9.-]/g, '');
  const sizes = [r.d, ...(r.finePitch ? [r.pitch!] : []), ...(r.length === null ? [] : [r.length])];
  const prefix = prefixOf(r.type).replace('Ø', 'D');
  const kind = /^[\x20-\x7e]+$/.test(r.standard) ? clean(r.standard) : r.type.id;
  return `${prefix}${sizes.map((v) => Math.round(v * 100) / 100).join('x')}_${kind || r.type.id}.dxf`;
}
