import { LIFT_ICONS, LIFT_SHAPES } from './shapes-lift.ts';
import { SQRT3, box, circle, dashed, hexagon, line, mirrored, n, path, polygon, white } from './svg.ts';
import type { Draw, Part } from './svg.ts';
import type { Resolved, Shape } from './types.ts';

// Shapes that are not a screw: nuts, washers, wall plugs, anchors, rings and pins.

const threadHole = (r: Resolved, w: number) => circle(r.d * 0.43, line(w));
const whiteHole = (r: Resolved) => circle(r.d * 0.475, 'fill="#fff"');

/** Washer: a rectangle from the side; its kind is seen from above. */
function flat(r: Resolved, o: { end: (w: number) => string; top: string; cut?: string }): Part {
  const outer = r.head / 2;
  const inner = r.hole! / 2;
  const body = box(0, r.height, outer);
  return {
    x0: 0,
    x1: r.height,
    halfHeight: outer,
    side: (w) =>
      path(body, line(w)) +
      path(`M0 ${n(-inner)}H${n(r.height)}M0 ${n(inner)}H${n(r.height)}${o.cut ?? ''}`, line(w * 0.6)),
    end: o.end,
    solid: (scale) => path(body) + (o.cut ? path(o.cut, white(0.3 / scale)) : ''),
    top: () => o.top,
  };
}

const band = (outer: number, inner: number) =>
  circle((outer + inner) / 2, `fill="none" stroke="#000" stroke-width="${n(outer - inner)}"`);

const washer: Draw = (r) => {
  const [outer, inner] = [r.head / 2, r.hole! / 2];
  return flat(r, { end: (w) => circle(outer, line(w)) + circle(inner, line(w)), top: band(outer, inner) });
};

const springWasher: Draw = (r) => {
  const [outer, inner] = [r.head / 2, r.hole! / 2];
  const gap = r.head * 0.05;
  const split =
    `M${n(inner * 0.97)} ${n(-gap)}L${n(outer * 0.98)} ${n(-gap * 2.2)}` +
    `M${n(inner * 0.97)} ${n(gap)}L${n(outer)} ${n(-gap * 0.2)}`;
  return flat(r, {
    cut: `M0 ${n(r.head * 0.06)}L${n(r.height)} ${n(-r.head * 0.06)}`,
    end: (w) => circle(outer, line(w)) + circle(inner, line(w)) + path(split, line(w * 0.8)),
    top: band(outer, inner) + path(`M${n(inner * 0.9)} 0L${n(outer * 1.04)} ${n(-gap * 1.2)}`, white(gap * 1.8)),
  });
};

const toothWasher: Draw = (r) => {
  const [outer, inner] = [r.head / 2, r.hole! / 2];
  const teeth = 14;
  const valley = inner + (outer - inner) * 0.45;
  const points = Array.from({ length: teeth * 2 }, (_, i) => {
    const a = (Math.PI * i) / teeth;
    const q = i % 2 === 0 ? outer : valley;
    return `${n(q * Math.cos(a))},${n(q * Math.sin(a))}`;
  }).join(' ');
  return flat(r, {
    end: (w) => `<polygon points="${points}" ${line(w)}/>${circle(inner, line(w))}`,
    top: `<polygon points="${points}"/>${circle(inner, 'fill="#fff"')}`,
  });
};

const nut: Draw = (r) => {
  const corner = r.head / SQRT3;
  const h = r.height;
  const b = r.type.nylon ? h * 0.7 : h;
  const body = box(0, b, corner);
  const edges = `M0 ${n(-corner / 2)}H${n(b)}M0 ${n(corner / 2)}H${n(b)}`;
  const cap = `M${n(b)} ${n(-r.head * 0.43)}H${n(h * 0.93)}L${n(h)} ${n(-r.head * 0.36)}V${n(r.head * 0.36)}L${n(h * 0.93)} ${n(r.head * 0.43)}H${n(b)}Z`;
  return {
    x0: 0,
    x1: h,
    halfHeight: corner,
    side: (w) => path(body + edges, line(w)) + (r.type.nylon ? path(cap, line(w)) : ''),
    end: (w) => `<polygon points="${hexagon(r.head)}" ${line(w)}/>${circle(r.head * 0.475, line(w * 0.6))}${threadHole(r, w)}`,
    solid: (scale) =>
      path(body) +
      path(edges, white(0.3 / scale)) +
      (r.type.nylon ? path(cap) + path(`M${n(b)} ${n(-corner)}V${n(corner)}`, white(0.3 / scale)) : ''),
    top: () => `<polygon points="${hexagon(r.head)}"/>${whiteHole(r)}`,
  };
};

const flangeNut: Draw = (r) => {
  const corner = r.head / SQRT3;
  const half = Math.max(r.size.flange! / 2, corner);
  const f = r.height * 0.18;
  const flange = `M0 ${n(-half)}H${n(f * 0.6)}L${n(f * 1.4)} ${n(-corner)}V${n(corner)}L${n(f * 0.6)} ${n(half)}H0Z`;
  const body = box(f * 1.4, r.height, corner);
  const edges = `M${n(f * 1.4)} ${n(-corner / 2)}H${n(r.height)}M${n(f * 1.4)} ${n(corner / 2)}H${n(r.height)}`;
  return {
    x0: 0,
    x1: r.height,
    halfHeight: half,
    side: (w) => path(flange + body + edges, line(w)),
    end: (w) => `${circle(half, line(w))}<polygon points="${hexagon(r.head)}" ${line(w)}/>${threadHole(r, w)}`,
    solid: (scale) => path(flange) + path(body) + path(edges, white(0.3 / scale)),
    top: () => `${circle(half)}<polygon points="${hexagon(r.head)}" ${white(r.head * 0.05)}/>${whiteHole(r)}`,
  };
};

const capNut: Draw = (r) => {
  const corner = r.head / SQRT3;
  const h = r.height;
  const hex = r.size.body!.height * (h / r.size.height);
  const dome = Math.min(r.size.body!.width / 2, corner);
  const body = box(0, hex, corner);
  const edges = `M0 ${n(-corner / 2)}H${n(hex)}M0 ${n(corner / 2)}H${n(hex)}`;
  const cap =
    `M${n(hex)} ${n(-dome)}C${n(h)} ${n(-dome)} ${n(h)} ${n(-dome * 0.5)} ${n(h)} 0` +
    `C${n(h)} ${n(dome * 0.5)} ${n(h)} ${n(dome)} ${n(hex)} ${n(dome)}Z`;
  return {
    x0: 0,
    x1: h,
    halfHeight: corner,
    side: (w) => path(body + edges + cap, line(w)),
    end: (w) => `<polygon points="${hexagon(r.head)}" ${line(w)}/>${circle(dome * 0.95, line(w))}${circle(dome * 0.5, line(w * 0.5))}`,
    solid: (scale) => path(body) + path(cap) + path(`${edges}M${n(hex)} ${n(-corner)}V${n(corner)}`, white(0.3 / scale)),
    top: () => `<polygon points="${hexagon(r.head)}"/>${circle(dome * 0.8, white(r.head * 0.06))}`,
  };
};

const wingNut: Draw = (r) => {
  const h = r.height;
  const hub = r.size.body!.height * (h / r.size.height);
  const half = r.size.body!.width / 2;
  const e = r.head / 2;
  const body = `M0 ${n(-half)}L${n(hub)} ${n(-half * 0.82)}V${n(half * 0.82)}L0 ${n(half)}Z`;
  const wings = mirrored(
    (s) =>
      `M${n(hub * 0.15)} ${n(s * half * 0.95)}C${n(hub * 0.3)} ${n(s * e * 0.6)} ${n(h * 0.35)} ${n(s * e)} ${n(h * 0.75)} ${n(s * e)}` +
      `C${n(h)} ${n(s * e)} ${n(h)} ${n(s * e * 0.7)} ${n(hub)} ${n(s * half * 0.8)}Z`,
  );
  const blade = `<rect x="${n(-e)}" y="${n(-half * 0.24)}" width="${n(2 * e)}" height="${n(half * 0.48)}" rx="${n(half * 0.2)}"`;
  return {
    x0: 0,
    x1: h,
    halfHeight: e,
    side: (w) => path(wings + body, line(w)),
    end: (w) => `${blade} ${line(w)}/>${circle(half, line(w))}${threadHole(r, w)}`,
    solid: (scale) => path(wings) + path(body, `stroke="#fff" stroke-width="${n(0.25 / scale)}"`),
    top: () => `${blade}/>${circle(half)}${whiteHole(r)}`,
  };
};

const squareNut: Draw = (r) => {
  const half = r.head / 2;
  const body = box(0, r.height, half);
  const square = `<rect x="${n(-half)}" y="${n(-half)}" width="${n(r.head)}" height="${n(r.head)}"`;
  return {
    x0: 0,
    x1: r.height,
    halfHeight: half,
    side: (w) =>
      path(body, line(w)) + path(`M0 ${n(-r.d * 0.43)}H${n(r.height)}M0 ${n(r.d * 0.43)}H${n(r.height)}`, dashed(w * 0.6)),
    end: (w) => `${square} ${line(w)}/>${threadHole(r, w)}`,
    solid: () => path(body),
    top: () => `${square}/>${whiteHole(r)}`,
  };
};

/** Wall plug: ribs along its length and a split that expands. One with a head (framePlug) goes through the part. */
const plug: Draw = (r) => {
  const l = r.length!;
  const q = r.drill! / 2;
  const headed = r.type.shape === 'framePlug';
  const collar = headed ? q * 0.5 : 0;
  // On long plugs only the end expands.
  const start = headed ? Math.max(l * 0.2, l - 13 * q) : l * 0.3;
  const step = Math.max(q * 0.9, (l - start) / 14);
  const ribs: string[] = [];
  for (let x = start + step; x < l - step * 0.6; x += step)
    ribs.push(mirrored((s) => `M${n(x)} ${n(s * q)}L${n(x - step * 0.45)} ${n(s * q * 0.55)}`));
  const tip = Math.min(q * 0.5, l / 4);
  const body = `M0 ${n(-q)}H${n(l - tip)}L${n(l)} ${n(-q * 0.6)}V${n(q * 0.6)}L${n(l - tip)} ${n(q)}H0Z`;
  const head = headed ? `M${n(-collar)} ${n(-q * 1.6)}L0 ${n(-q)}V${n(q)}L${n(-collar)} ${n(q * 1.6)}Z` : '';
  const slit = `M${n(start)} 0H${n(l)}`;
  return {
    x0: -collar,
    x1: l,
    halfHeight: headed ? q * 1.6 : q,
    side: (w) => path(body + head, line(w)) + path(ribs.join('') + slit, line(w * 0.6)),
    end: (w) =>
      circle(q, line(w)) +
      circle(q * 0.45, line(w * 0.7)) +
      path(`M${n(-q)} 0H${n(-q * 0.45)}M${n(q * 0.45)} 0H${n(q)}`, line(w * 0.7)) +
      (headed ? circle(q * 1.6, line(w)) : ''),
    solid: (scale) =>
      path(body + head) + path(slit, white(0.35 / scale)) + path(ribs.join(''), white(Math.min(0.28 / scale, step * 0.4))),
    top: () => '',
  };
};

/** Metal cavity anchor: head, slit sleeve and a thread at the end. */
const cavity: Draw = (r) => {
  const l = r.length!;
  const q = r.drill! / 2;
  const body = box(0, l, q);
  const flange = box(-q * 0.25, 0, q * 1.6);
  const legs = [-0.45, 0, 0.45].map((k) => `M${n(l * 0.22)} ${n(k * q)}H${n(l * 0.72)}`).join('');
  return {
    x0: -q * 0.25,
    x1: l,
    halfHeight: q * 1.6,
    side: (w) => path(body + flange, line(w)) + path(`${legs}M${n(l * 0.8)} ${n(-q)}V${n(q)}`, line(w * 0.7)),
    end: (w) => circle(q * 1.6, line(w)) + circle(r.d / 2, line(w)) + circle(q, dashed(w * 0.6)),
    solid: (scale) =>
      path(body) + path(flange) + path(legs, white(0.3 / scale)) + path(`M0 ${n(-q * 1.6)}V${n(q * 1.6)}`, white(0.2 / scale)),
    top: () => '',
  };
};

/** Wedge anchor: thread with nut and washer, body, expansion ring and conical tip. */
const boltAnchor: Draw = (r) => {
  const l = r.length!;
  const q = r.d / 2;
  const corner = r.d * 0.95;
  // A very short own length shrinks the whole drawing, so that the parts do not mix.
  const u = Math.min(r.d, l / 4.5);
  const nutStart = u * 0.5;
  const nutEnd = nutStart + u * 0.8;
  const under = nutEnd + u * 0.16;
  const clipStart = l - u * 2.1;
  const clipEnd = l - u * 0.9;
  const thread = Math.min(clipStart, Math.max(under + u * 0.4, l * 0.5));
  const tip = `M${n(clipEnd)} ${n(-q * 0.7)}L${n(l)} ${n(-q)}V${n(q)}L${n(clipEnd)} ${n(q * 0.7)}Z`;
  const body = box(0, clipStart, q) + tip;
  const sleeve = box(clipStart, clipEnd, q);
  const hex = box(nutStart, nutEnd, corner);
  const plate = box(nutEnd, under, corner * 1.12);
  const edges = `M${n(nutStart)} ${n(-corner / 2)}H${n(nutEnd)}M${n(nutStart)} ${n(corner / 2)}H${n(nutEnd)}`;
  const threads = (pitch: number) => {
    let d = '';
    for (let x = under + pitch; x < thread; x += pitch) d += `M${n(x)} ${n(-q)}L${n(x - pitch * 0.4)} ${n(q)}`;
    return d;
  };
  return {
    x0: 0,
    x1: l,
    halfHeight: corner * 1.12,
    // The part of the body behind the nut is not visible.
    side: (w) =>
      path(`M${n(nutStart)} ${n(-q)}H0V${n(q)}H${n(nutStart)}M${n(under)} ${n(-q)}H${n(clipStart)}M${n(under)} ${n(q)}H${n(clipStart)}${tip}${sleeve}`, line(w)) +
      mirrored((s) => path(`M0 ${n(s * q * 0.82)}H${n(nutStart)}M${n(under)} ${n(s * q * 0.82)}H${n(thread)}V0`, line(w * 0.5))) +
      path(hex + plate, line(w)) +
      path(edges, line(w * 0.7)),
    end: (w) => `${circle(corner * 1.12, line(w))}<polygon points="${hexagon(corner * SQRT3)}" ${line(w)}/>${circle(q, line(w))}`,
    solid: (scale) =>
      path(body) +
      path(threads(Math.max(r.d * 0.16, 0.8 / scale)), white(0.28 / scale)) +
      path(sleeve) +
      path(hex) +
      path(plate) +
      path(`${edges}M${n(nutEnd)} ${n(-corner)}V${n(corner)}M${n(clipStart)} ${n(-q)}V${n(q)}`, white(0.25 / scale)),
    top: () => '',
  };
};

/** Drop-in anchor: a sleeve with an inner thread and a slit end. */
const dropIn: Draw = (r) => {
  const l = r.length!;
  const q = r.drill! / 2;
  const t = r.d / 2;
  const body = box(0, l, q);
  const slots = [-0.5, 0, 0.5].map((k) => `M${n(l * 0.55)} ${n(k * q)}H${n(l)}`).join('');
  return {
    x0: 0,
    x1: l,
    halfHeight: q,
    side: (w) =>
      path(body, line(w)) + path(slots, line(w * 0.7)) + path(`M0 ${n(-t)}H${n(l * 0.45)}V${n(t)}H0`, dashed(w * 0.7)),
    end: (w) => circle(q, line(w)) + circle(t, line(w)) + circle(t * 0.85, line(w * 0.5)),
    solid: (scale) => path(body) + path(slots, white(0.3 / scale)) + path(`M${n(l * 0.45)} ${n(-q)}V${n(q)}`, white(0.2 / scale)),
    top: () => '',
  };
};

/** Circlip: an open ring with two lugs, outside for a shaft, inside for a bore. */
const ring: Draw = (r) => {
  const { ear, width } = r.size.ring!;
  const shaft = r.type.shape === 'ringShaft';
  const inner = shaft ? r.head / 2 : r.head / 2 - width;
  const outer = inner + width;
  const bead = Math.min(ear * 0.5, r.d * 0.2);
  const at = shaft ? inner + bead : outer - bead;
  const gap = Math.min(0.9, (bead * 1.25) / at);
  const point = (q: number, s: 1 | -1) => `${n(s * q * Math.sin(gap))} ${n(-q * Math.cos(gap))}`;
  const arc = (q: number) => `M${point(q, 1)}A${n(q)} ${n(q)} 0 1 1 ${point(q, -1)}`;
  // In the technical drawing the arc stops at the edge of the lug.
  const trimmed = (q: number) => {
    const cos = (at * at + q * q - bead * bead) / (2 * at * q);
    const a = gap + Math.acos(Math.min(1, Math.max(-1, cos)));
    const end = (s: 1 | -1) => `${n(s * q * Math.sin(a))} ${n(-q * Math.cos(a))}`;
    return `M${end(1)}A${n(q)} ${n(q)} 0 1 1 ${end(-1)}`;
  };
  const beads = (attrs: string, size: number) =>
    mirrored((s) => `<circle cx="${n(s * at * Math.sin(gap))}" cy="${n(-at * Math.cos(gap))}" r="${n(size)}" ${attrs}/>`);
  const half = shaft ? Math.max(outer, at * Math.cos(gap) + bead) : outer;
  const body = box(0, r.height, half);
  return {
    x0: 0,
    x1: r.height,
    halfHeight: half,
    side: (w) => path(body, line(w)),
    end: (w) =>
      path(trimmed(inner) + trimmed(outer), line(w)) +
      beads(line(w), bead) +
      beads(line(w * 0.8), bead * 0.45),
    solid: () => path(body),
    top: () =>
      path(arc((inner + outer) / 2), `fill="none" stroke="#000" stroke-width="${n(width)}"`) +
      beads('fill="#000"', bead) +
      beads('fill="#fff"', bead * 0.45),
  };
};

/** Split pin: an eye and two legs, one a little shorter. */
const splitPin: Draw = (r) => {
  const l = r.length!;
  const q = r.size.wire! / 2;
  const c = Math.min(q, l / 4);
  const [rx, ry] = [r.height / 2, r.head / 2];
  const ellipse = (k: number, attrs: string) =>
    `<ellipse cx="${n(-rx)}" rx="${n(rx * k)}" ry="${n(ry * k)}"${attrs && ` ${attrs}`}/>`;
  const legs =
    `M0 ${n(-q)}H${n(l - c)}Q${n(l)} ${n(-q)} ${n(l)} 0H0Z` +
    `M0 0H${n(l * 0.94)}Q${n(l * 0.94)} ${n(q)} ${n(l * 0.94 - c)} ${n(q)}H0Z`;
  return {
    x0: -r.height,
    x1: l,
    halfHeight: ry,
    side: (w) => ellipse(1, line(w)) + ellipse(0.5, line(w)) + path(legs, line(w)),
    end: (w) => circle(ry, line(w)) + circle(q, line(w)) + path(`M${n(-q)} 0H${n(q)}`, line(w * 0.7)),
    solid: (scale) =>
      ellipse(1, '') + ellipse(0.5, 'fill="#fff"') + path(legs) + path(`M0 0H${n(l)}`, white(Math.min(0.25 / scale, q * 0.6))),
    top: () => '',
  };
};

const pin: Draw = (r) => {
  const l = r.length!;
  const q = r.d / 2;
  const c = Math.min(q * 0.35, l / 4);
  const e = q - c * 0.7;
  const spring = r.type.shape === 'springPin';
  const body = `M0 ${n(-e)}L${n(c)} ${n(-q)}H${n(l - c)}L${n(l)} ${n(-e)}V${n(e)}L${n(l - c)} ${n(q)}H${n(c)}L0 ${n(e)}Z`;
  const t = q * 0.15;
  const inner = q - (r.size.wall ?? 0);
  return {
    x0: 0,
    x1: l,
    halfHeight: q,
    side: (w) =>
      path(body, line(w)) +
      (spring
        ? path(`M0 ${n(-t)}H${n(l)}M0 ${n(t)}H${n(l)}`, line(w * 0.7))
        : path(`M${n(c)} ${n(-q)}V${n(q)}M${n(l - c)} ${n(-q)}V${n(q)}`, line(w * 0.6))),
    end: (w) =>
      circle(q, line(w)) +
      (spring
        ? circle(inner, line(w)) + path(`M${n(inner)} ${n(-t)}H${n(q)}M${n(inner)} ${n(t)}H${n(q)}`, line(w))
        : circle(e, line(w * 0.5))),
    solid: (scale) => path(body) + (spring ? path(`M0 0H${n(l)}`, white(Math.min(0.35 / scale, q * 0.5))) : ''),
    top: () => '',
  };
};

/** The shapes that are not a screw. */
export const SHAPES: Partial<Record<Shape, Draw>> = {
  nut,
  flangeNut,
  capNut,
  wingNut,
  squareNut,
  washer,
  springWasher,
  toothWasher,
  plug,
  framePlug: plug,
  cavity,
  boltAnchor,
  dropIn,
  ringShaft: ring,
  ringBore: ring,
  splitPin,
  pin,
  springPin: pin,
  ...LIFT_SHAPES,
};

const hollow = (q: number) => circle(q * 0.8, `fill="none" stroke="#000" stroke-width="${n(q * 0.4)}"`);
const plus = (q: number, k: number) => `M${n(-q * k)} 0H${n(q * k)}M0 ${n(-q * k)}V${n(q * k)}`;

/** Pictograms with half-width q for parts that have a length but no key. */
export const ICONS: Partial<Record<Shape, (q: number) => string>> = {
  plug: (q) => circle(q) + circle(q * 0.4, 'fill="#fff"') + path(`M${n(-q)} 0H${n(q)}`, white(q * 0.16)),
  framePlug: (q) => circle(q) + circle(q * 0.68, white(q * 0.1)) + path(plus(q, 0.42), white(q * 0.2)),
  cavity: (q) => circle(q) + path(plus(q, 0.55), white(q * 0.22)),
  boltAnchor: (q) => `<polygon points="${polygon(6, () => q)}"/>${circle(q * 0.52, white(q * 0.14))}`,
  dropIn: hollow,
  splitPin: (q) =>
    circle(q * 0.75, `fill="none" stroke="#000" stroke-width="${n(q * 0.5)}"`) + path(`M0 ${n(q * 0.3)}V${n(q)}`, white(q * 0.16)),
  pin: (q) => circle(q),
  springPin: (q) => hollow(q) + path(`M${n(q * 0.3)} 0H${n(q * 1.05)}`, white(q * 0.22)),
  ...LIFT_ICONS,
};
