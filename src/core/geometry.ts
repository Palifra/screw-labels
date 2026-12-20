import { ICONS, SHAPES } from './shapes.ts';
import { SQRT3, hexagon, line, n, polygon, white } from './svg.ts';
import type { Part } from './svg.ts';
import type { Resolved } from './types.ts';

export type { Part } from './svg.ts';

const star = (r: number) => polygon(72, (a) => r * (0.85 + 0.15 * Math.cos(6 * a)));

function cross(r: number): string {
  const t = r * 0.2;
  const u = n(t * 1.1);
  return `M${n(-t)} ${n(-r)}H${n(t)}L${u} ${-u}L${n(r)} ${n(-t)}V${n(t)}L${u} ${u}L${n(t)} ${n(r)}H${n(-t)}L${-u} ${u}L${n(-r)} ${n(t)}V${n(-t)}L${-u} ${-u}Z`;
}
const diagonals = (r: number) => `M${n(-r)} ${n(-r)}L${n(r)} ${n(r)}M${n(r)} ${n(-r)}L${n(-r)} ${n(r)}`;

function recess(kind: 'hexIn' | 'TX' | 'PZ' | 'PH', r: number, attrs: string): string {
  if (kind === 'hexIn') return `<polygon points="${hexagon(r * SQRT3)}" ${attrs}/>`;
  if (kind === 'TX') return `<polygon points="${star(r)}" ${attrs}/>`;
  return `<path d="${cross(r)}" ${attrs}/>`;
}

/** Radial lines between two radii. */
const rays = (count: number, from: number, to: number) =>
  Array.from({ length: count }, (_, i) => {
    const [x, y] = [Math.cos((2 * Math.PI * i) / count), Math.sin((2 * Math.PI * i) / count)];
    return `M${n(from * x)} ${n(from * y)}L${n(to * x)} ${n(to * y)}`;
  }).join('');

/** A slot across the whole head, from above. */
const slotBar = (radius: number, half: number) => {
  const x = Math.sqrt(radius ** 2 - half ** 2);
  return `M${n(-x)} ${n(-half)}H${n(x)}M${n(-x)} ${n(half)}H${n(x)}`;
};

export const buildPart = (r: Resolved): Part => (SHAPES[r.type.shape] ?? screw)(r);

/** Half of the slot width. The size is not from a table, it serves only the drawing. */
const slotHalf = (r: Resolved) => r.head * 0.05;

/** Teeth under the head, from the edge to the shank. Their number and depth serve only the drawing. */
function teeth(r: Resolved, count: number, depth: number): string {
  const a = r.head / 2;
  const step = (a - r.d / 2) / count;
  const row = (side: 1 | -1) =>
    `M0 ${n(side * a)}` +
    Array.from({ length: count }, (_, i) => `L${n(depth)} ${n(side * (a - (i + 0.5) * step))}L0 ${n(side * (a - (i + 1) * step))}`).join('');
  return row(-1) + row(1);
}

function headOutline(r: Resolved, shankRadius: number): { outline: string; edges: string; flats?: string; slot?: string } {
  const a = r.head / 2;
  const h = r.height;
  const corner = r.head / SQRT3;
  const hexEdges = (x: number, c: number) => `M${n(x)} ${n(-c / 2)}H${n(-h)}M${n(x)} ${n(c / 2)}H${n(-h)}`;
  switch (r.type.shape) {
    case 'hex':
      return {
        outline: `M0 ${n(-corner)}H${n(-h * 0.85)}L${n(-h)} ${n(-corner * 0.86)}V${n(corner * 0.86)}L${n(-h * 0.85)} ${n(corner)}H0Z`,
        edges: hexEdges(0, corner),
      };
    case 'countersunk':
      return {
        outline: `M0 ${n(-a)}H${n(h * 0.1)}L${n(h)} ${n(-shankRadius)}V${n(shankRadius)}L${n(h * 0.1)} ${n(a)}H0Z`,
        edges: '',
      };
    case 'button':
      return {
        outline: `M0 ${n(-a)}Q${n(-h)} ${n(-a * 0.8)} ${n(-h)} ${n(-a * 0.35)}V${n(a * 0.35)}Q${n(-h)} ${n(a * 0.8)} 0 ${n(a)}Z`,
        edges: '',
      };
    case 'washerHead':
      return {
        outline: `M0 ${n(-a)}H${n(-h * 0.35)}Q${n(-h)} ${n(-a * 0.75)} ${n(-h)} ${n(-a * 0.4)}V${n(a * 0.4)}Q${n(-h)} ${n(a * 0.75)} ${n(-h * 0.35)} ${n(a)}H0Z`,
        edges: '',
      };
    case 'hexFlange': {
      const c = r.drive!.value / SQRT3;
      const f = -h * 0.2;
      return {
        outline: `M0 ${n(-a)}H${n(f)}V${n(-c)}H${n(-h * 0.9)}L${n(-h)} ${n(-c * 0.88)}V${n(c * 0.88)}L${n(-h * 0.9)} ${n(c)}H${n(f)}V${n(a)}H0Z`,
        edges: `M${n(f)} ${n(-c)}V${n(c)}${hexEdges(f, c)}`,
      };
    }
    case 'carriage': {
      // Head and square neck; diagonals in a technical drawing mean a flat side. A serrated head has no such neck.
      const f = r.neck;
      const s = shankRadius;
      return {
        slot: r.slot ? `M${n(-h * 1.02)} ${n(-slotHalf(r))}H${n(-h * 0.45)}V${n(slotHalf(r))}H${n(-h * 1.02)}` : '',
        outline: `M0 ${n(-a)}Q${n(-h * 0.95)} ${n(-a * 0.7)} ${n(-h)} 0Q${n(-h * 0.95)} ${n(a * 0.7)} 0 ${n(a)}Z`,
        edges: r.knurled ? '' : `M${n(f)} ${n(-s)}V${n(s)}`,
        flats: r.knurled ? '' : `M0 ${n(-s)}L${n(f)} ${n(s)}M0 ${n(s)}L${n(f)} ${n(-s)}`,
      };
    }
    case 'rod':
    case 'setScrew':
      return { outline: '', edges: '' };
    default: {
      const e = Math.min(0.6, a / 4, h / 4);
      return {
        outline: `M0 ${n(-a)}H${n(-h + e)}L${n(-h)} ${n(-a + e)}V${n(a - e)}L${n(-h + e)} ${n(a)}H0Z`,
        edges: '',
      };
    }
  }
}

function screw(r: Resolved): Part {
  const length = r.length ?? 0;
  const radius = r.d / 2;
  const metric = r.type.tip === 'flat' || r.type.tip === 'cup';
  const bare = r.type.shape === 'rod' || r.type.shape === 'setScrew';
  const cup = r.type.tip === 'cup' ? Math.min(radius * 0.45, length * 0.25) : 0;
  const wood = r.type.group === 'wood';
  const pitch = r.pitch ?? r.d * (wood ? 0.55 : 0.36);
  const core = metric ? Math.max(radius - 0.6 * pitch, radius * 0.4) : radius * (wood ? 0.64 : 0.74);
  const shankRadius = metric ? radius : core * 1.12;
  const neck = r.type.shape === 'countersunk' ? Math.min(r.height, length * 0.9) : 0;
  const threadStart = Math.max(neck, r.neck, length - (r.threadLength ?? length));
  const tip = metric ? 0 : Math.min(r.d * (r.type.tip === 'drill' ? 1.15 : 1.2), (length - neck) / 2);
  const { outline, edges, flats, slot } = headOutline(r, metric ? radius : radius * 0.8);
  // A slot in a head that is not a carriage bolt; on a countersunk one it starts from the plane of the head.
  const top = r.type.shape === 'countersunk' ? 0 : -r.height;
  const notchHalf = r.drive?.kind === 'SL' ? r.drive.value / 2 : 0;
  const notch = notchHalf ? `M${n(top)} ${n(-notchHalf)}H${n(top + r.height * 0.45)}V${n(notchHalf)}H${n(top)}` : '';
  const halfHeight = r.type.shape === 'hex' ? r.head / SQRT3 : Math.max(r.head / 2, radius);

  /** Profile of a thread with the given pitch, closed around the axis. */
  function profile(step: number): { body: string; helix: string } {
    const tipStart = length - tip;
    const drill = r.type.tip === 'drill';
    const end = drill ? tipStart : length;
    const size = (x: number) => (x <= tipStart || drill ? 1 : Math.max(0, (length - x) / tip));
    const upper: string[] = [];
    const lower: string[] = [];
    const helix: string[] = [];
    for (let i = 0, x = threadStart; x < end - 1e-6; i++, x = threadStart + i * step) {
      const crest = Math.min(x + step / 2, end);
      const root = Math.min(x + step, end);
      upper.push(`L${n(crest)} ${n(-radius * size(crest))}`, `L${n(root)} ${n(-core * size(root))}`);
      lower.push(`L${n(x)} ${n((i === 0 ? core : radius) * size(x))}`, `L${n(crest)} ${n(core * size(crest))}`);
      if (root < end) helix.push(`M${n(root)} ${n(-core * size(root))}L${n(crest)} ${n(core * size(crest))}`);
    }
    const nose = drill
      ? `L${n(tipStart)} ${n(-core * 0.9)}H${n(length - r.d * 0.3)}L${n(length)} 0L${n(length - r.d * 0.3)} ${n(core * 0.9)}H${n(tipStart)}`
      : `L${n(length)} ${n(metric ? core : 0)}`;
    return {
      body:
        `M${n(neck)} ${n(-shankRadius)}H${n(threadStart)}V${n(-core)}${upper.join('')}${nose}` +
        `${lower.reverse().join('')}V${n(shankRadius)}H${n(neck)}Z`,
      helix: helix.join(''),
    };
  }

  function side(w: number): string {
    const head =
      (outline || edges ? `<path d="${outline}${edges}" ${line(w)}/>` : '') +
      (flats ? `<path d="${flats}" ${line(w * 0.5)}/>` : '') +
      (slot || notch ? `<path d="${slot ?? ''}${notch}" ${line(w * 0.8)}/>` : '') +
      (r.knurled ? `<path d="${teeth(r, 6, r.head * 0.04)}" ${line(w * 0.8)}/>` : '');
    if (!metric) {
      const p = profile(pitch);
      return `<path d="${p.body}" ${line(w)}/><path d="${p.helix}" ${line(w * 0.5)}/>${head}`;
    }
    const chamfer = Math.min(0.6 * pitch, (length - neck) / 2);
    const x = n(length - chamfer);
    const runout = bare || threadStart > neck ? `M${n(threadStart)} ${n(-radius)}V${n(radius)}` : '';
    return (
      `<path d="M${n(neck)} ${n(-radius)}H${x}L${n(length)} ${n(-core)}V${n(core)}L${x} ${n(radius)}H${n(neck)}M${x} ${n(-radius)}V${n(radius)}${runout}" ${line(w)}/>` +
      (cup ? `<path d="M${n(length)} ${n(-core * 0.75)}L${n(length - cup)} 0L${n(length)} ${n(core * 0.75)}" ${line(w * 0.8)}/>` : '') +
      `<path d="M${n(threadStart)} ${n(-core)}H${n(length)}M${n(threadStart)} ${n(core)}H${n(length)}" ${line(w * 0.55)}/>${head}`
    );
  }

  function end(w: number): string {
    const d = r.drive;
    const fixing =
      r.type.shape !== 'carriage'
        ? ''
        : r.knurled
          ? `<path d="${rays(32, r.head * 0.34, r.head * 0.46)}" ${line(w * 0.6)}/>`
          : `<rect x="${n(-radius)}" y="${n(-radius)}" width="${n(r.d)}" height="${n(r.d)}" ${line(w * 0.6)} stroke-dasharray="${n(w * 3)} ${n(w * 2)}"/>`;
    if (r.type.shape === 'rod') return `<circle r="${n(radius)}" ${line(w)}/><circle r="${n(core)}" ${line(w * 0.55)}/>`;
    if (!d)
      return (
        `<circle r="${n(r.head / 2)}" ${line(w)}/>` +
        fixing +
        (r.slot ? `<path d="${slotBar(r.head / 2, slotHalf(r))}" ${line(w * 0.8)}/>` : '')
      );
    if (d.kind === 'SL') return `<circle r="${n(r.head / 2)}" ${line(w)}/><path d="${slotBar(r.head / 2, d.value / 2)}" ${line(w * 0.8)}/>`;
    if (d.kind === 'hexOut') {
      const under =
        r.type.shape === 'hexFlange'
          ? `<circle r="${n(r.head / 2)}" ${line(w)}/>`
          : `<circle r="${n(r.head * 0.475)}" ${line(w * 0.6)}/>`;
      return `${under}<polygon points="${hexagon(d.value)}" ${line(w)}/>`;
    }
    const size = d.kind === 'hexIn' ? d.value / SQRT3 : Math.min(r.head * 0.275, radius * 0.95);
    return (
      `<circle r="${n(r.head / 2)}" ${line(w)}/>${fixing}${recess(d.kind, size, line(w))}` +
      (d.kind === 'PZ' ? `<path d="${diagonals(r.head * 0.15)}" ${line(w * 0.6)}/>` : '') +
      (r.type.pilot ? `<circle r="${n(d.value * 0.33)}" ${line(w * 0.6)}/>` : '')
    );
  }

  /** On a small label the teeth must be further apart, or they run together. */
  const printedTeeth = (scale: number) => Math.min(5, Math.max(2, Math.floor(((r.head / 2 - radius) * scale) / 0.7)));

  function solid(scale: number): string {
    // Threads closer than 0.95 mm after scaling run together, so fewer are drawn.
    const p = profile(Math.max(pitch, 0.95 / scale));
    const visible = 2 * core * scale >= 1;
    // The white line under the head must not cut off the teeth.
    const edge = r.knurled ? radius : halfHeight;
    return (
      `<path d="${p.body}"/>${visible ? `<path d="${p.helix}" ${white(0.3 / scale)}/>` : ''}` +
      (outline ? `<path d="${outline}"/>` : '') +
      (edges ? `<path d="${edges}" ${white(0.3 / scale)}/>` : '') +
      (r.knurled ? `<path d="${teeth(r, printedTeeth(scale), Math.max(r.head * 0.04, 0.6 / scale))}"/>` : '') +
      (slot ? `<path d="${slot}Z" fill="#fff"/>` : '') +
      (notch ? `<path d="${notch}Z" fill="#fff"/>` : '') +
      (cup ? `<path d="M${n(length)} ${n(-core * 0.75)}L${n(length - cup)} 0L${n(length)} ${n(core * 0.75)}Z" fill="#fff"/>` : '') +
      (r.type.shape === 'countersunk' || bare ? '' : `<path d="M0 ${n(-edge)}V${n(edge)}" ${white(0.25 / scale)}/>`)
    );
  }

  return { x0: r.type.shape === 'countersunk' || bare ? 0 : -r.height, x1: length, halfHeight, side, end, solid, top: () => '' };
}

/** Solid black pictogram for the key; for parts without a key or a length, the part itself from above. */
export function pictogram(r: Resolved, cx: number, cy: number, diameter: number): string {
  const radius = diameter / 2;
  const place = (inner: string, scale = 1) =>
    `<g transform="translate(${n(cx)} ${n(cy)})${scale === 1 ? '' : ` scale(${n(scale)})`}">${inner}</g>`;
  if (r.length === null) {
    const part = buildPart(r);
    return place(part.top(), radius / part.halfHeight);
  }
  const icon = ICONS[r.type.shape];
  if (icon) return place(icon(radius));
  const d = r.drive;
  // Rod: the thread from its end. Carriage bolt: the head with the square neck.
  if (r.type.shape === 'rod')
    return place(`<circle r="${n(radius)}"/><circle r="${n(radius * 0.74)}" fill="none" stroke="#fff" stroke-width="0.4"/>`);
  const slotted = `<circle r="${n(radius)}"/><path d="M${n(-radius)} 0H${n(radius)}" stroke="#fff" stroke-width="${n(radius * 0.3)}"/>`;
  if (d?.kind === 'SL') return place(slotted);
  if (!d) {
    if (r.slot) return place(slotted);
    if (r.knurled)
      return place(
        `<circle r="${n(radius)}"/><path d="${rays(16, radius * 0.55, radius)}" ${white(radius * 0.13)}/>`,
      );
    const s = radius * 0.46;
    return place(
      `<circle r="${n(radius)}"/><rect x="${n(-s)}" y="${n(-s)}" width="${n(2 * s)}" height="${n(2 * s)}" fill="none" stroke="#fff" stroke-width="0.45"/>`,
    );
  }
  if (d.kind === 'hexOut')
    return place(
      `<polygon points="${hexagon(diameter * 0.866)}"/><circle r="${n(radius * 0.66)}" fill="none" stroke="#fff" stroke-width="0.35"/>`,
    );
  return place(
    `<circle r="${n(radius)}"/>` +
      (d.kind === 'PZ' ? `<path d="${diagonals(radius * 0.42)}" stroke="#fff" stroke-width="0.35"/>` : '') +
      recess(d.kind, radius * (d.kind === 'hexIn' ? 0.56 : 0.64), 'fill="#fff"') +
      (r.type.pilot ? `<circle r="${n(radius * 0.2)}"/>` : ''),
  );
}
