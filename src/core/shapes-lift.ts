import { box, circle, dashed, line, mirrored, n, path, white } from './svg.ts';
import type { Draw } from './svg.ts';
import type { Resolved, Shape } from './types.ts';

// Eyes and wire rope clips.

const at = (cx: number, r: number, attrs: string) => `<circle cx="${n(cx)}" r="${n(r)}" ${attrs}/>`;
const coreOf = (r: Resolved) => Math.max(r.d / 2 - 0.6 * (r.pitch ?? r.d * 0.15), r.d * 0.2);

/** Threaded body from x = from to length, with a chamfered end; it is not closed at from. */
function shank(r: Resolved, from: number, length: number, threadStart: number) {
  const q = r.d / 2;
  const core = coreOf(r);
  const c = Math.min(q - core, length / 3);
  return {
    outline: `M${n(from)} ${n(-q)}H${n(length - c)}L${n(length)} ${n(-core)}V${n(core)}L${n(length - c)} ${n(q)}H${n(from)}M${n(length - c)} ${n(-q)}V${n(q)}`,
    thread: `M${n(threadStart)} ${n(-core)}H${n(length)}M${n(threadStart)} ${n(core)}H${n(length)}`,
    solid(scale: number) {
      const step = Math.max(r.pitch ?? 1, 0.95 / scale);
      let d = '';
      for (let x = threadStart + step; x < length; x += step) d += `M${n(x)} ${n(-q)}L${n(x - step * 0.45)} ${n(q)}`;
      return path(box(from, length, q)) + path(d, white(0.3 / scale));
    },
  };
}

/** A ring seen on its edge: a narrow shape with rounded ends. */
const edgeOn = (radius: number, thick: number) => {
  const t = thick / 2;
  const y = n(radius - t);
  return `M${n(-t)} ${-y}A${n(t)} ${n(t)} 0 0 1 ${n(t)} ${-y}V${y}A${n(t)} ${n(t)} 0 0 1 ${n(-t)} ${y}Z`;
};

/** Bolt or nut with an eye (DIN 580 and DIN 582). x = 0 is the plane it rests on. */
const eye: Draw = (r) => {
  const e = r.size.eye!;
  const R = e.outer / 2;
  const inner = e.inner / 2;
  const q = e.collar / 2;
  const tail = e.thread ?? 0;
  const top = r.size.height - tail;
  const cx = -(top - R);
  const join = cx + Math.sqrt(R * R - q * q);
  const bolt = tail > 0 ? shank(r, 0, tail, 0) : null;
  const t = e.thick / 2;
  const y = Math.sqrt(q * q - t * t);
  const base = Math.min(e.base, -cx - inner);
  return {
    x0: -top,
    x1: tail,
    halfHeight: R,
    sideways: true,
    side: (w) =>
      path(`M${n(join)} ${n(-q)}A${n(R)} ${n(R)} 0 1 0 ${n(join)} ${n(q)}M${n(join)} ${n(-q)}H0V${n(q)}H${n(join)}`, line(w)) +
      at(cx, inner, line(w)) +
      (bolt
        ? path(bolt.outline, line(w)) + path(bolt.thread, line(w * 0.55))
        : path(`M0 ${n(-r.d / 2)}H${n(-base)}V${n(r.d / 2)}H0`, dashed(w * 0.7))),
    end: (w) =>
      path(edgeOn(R, e.thick), line(w)) +
      path(`M${n(t)} ${n(-y)}A${n(q)} ${n(q)} 0 0 1 ${n(t)} ${n(y)}M${n(-t)} ${n(-y)}A${n(q)} ${n(q)} 0 0 0 ${n(-t)} ${n(y)}`, line(w)) +
      circle(r.d / 2, dashed(w * 0.6)),
    solid: (scale) =>
      at(cx, R, '') +
      path(box(join, 0, q)) +
      at(cx, inner, 'fill="#fff"') +
      (bolt ? bolt.solid(scale) + path(`M0 ${n(-q)}V${n(q)}`, white(0.25 / scale)) : ''),
    top: () => circle((R + inner) / 2, `fill="none" stroke="#000" stroke-width="${n(R - inner)}"`),
  };
};

/** Swing bolt (DIN 444). The length is measured from the middle of the eye. */
const eyeShank: Draw = (r) => {
  const e = r.size.eye!;
  const l = r.length!;
  const R = e.outer / 2;
  const q = r.d / 2;
  const join = Math.sqrt(R * R - q * q);
  // A very short own length must not turn the body inside out.
  const tip = Math.max(l, join + 1);
  const bolt = shank(r, join, tip, Math.max(join, tip - (r.threadLength ?? tip)));
  return {
    x0: -R,
    x1: tip,
    halfHeight: R,
    side: (w) =>
      path(`M${n(join)} ${n(-q)}A${n(R)} ${n(R)} 0 1 0 ${n(join)} ${n(q)}`, line(w)) +
      circle(e.inner / 2, line(w)) +
      path(bolt.outline, line(w)) +
      path(bolt.thread, line(w * 0.55)),
    end: (w) => path(box(-e.thick / 2, e.thick / 2, R), line(w)) + circle(q, dashed(w * 0.6)),
    solid: (scale) => bolt.solid(scale) + circle(R) + circle(e.inner / 2, 'fill="#fff"'),
    top: () => '',
  };
};

/** Wire rope clip: U-bolt, saddle, two nuts and the rope. The front view looks along the rope. */
const ropeClip: Draw = (r) => {
  const c = r.size.clip!;
  const a = r.size.height;
  const rod = c.thread / 2;
  const leg = c.spacing / 2;
  const bendOut = leg + rod;
  const bendIn = leg - rod;
  const bend = -a / 2 + bendOut;
  const rope = r.d / 2;
  const ropeY = bend - bendIn + rope;
  const saddle = Math.max(bend, ropeY + rope);
  const saddleEnd = saddle + c.thread;
  const nutEnd = saddleEnd + c.thread * 0.8;
  const nut = c.thread * 0.9;
  const y = (v: number) => n(v);
  const uBend = (s: 0 | 1, radius: number) => `A${n(radius)} ${n(radius)} 0 0 ${s}`;
  const legs = mirrored(
    (s) =>
      `M${n(s * bendOut)} ${y(bend)}V${y(saddle)}M${n(s * bendIn)} ${y(bend)}V${y(saddle)}` +
      `M${n(s * bendOut)} ${y(nutEnd)}V${y(a / 2)}H${n(s * bendIn)}V${y(nutEnd)}`,
  );
  const nuts = mirrored((s) => `M${n(s * leg - nut)} ${y(saddleEnd)}V${y(nutEnd)}H${n(s * leg + nut)}V${y(saddleEnd)}`);
  const nutEdges = mirrored(
    (s) => `M${n(s * leg - nut / 2)} ${y(saddleEnd)}V${y(nutEnd)}M${n(s * leg + nut / 2)} ${y(saddleEnd)}V${y(nutEnd)}`,
  );
  const half = c.width / 2;
  const plate = `M${n(-half)} ${y(saddle)}H${n(half)}V${y(saddleEnd)}H${n(-half)}Z`;
  const arch =
    `M${n(-bendOut)} ${y(bend)}${uBend(1, bendOut)} ${n(bendOut)} ${y(bend)}` +
    `M${n(-bendIn)} ${y(bend)}${uBend(1, bendIn)} ${n(bendIn)} ${y(bend)}`;
  const ropeCircle = (attrs: string) => `<circle cy="${n(ropeY)}" r="${n(rope)}" ${attrs}/>`;

  // Side view: x = 0 is the lower end of the legs, x grows towards the arch.
  const up = (v: number) => n(a / 2 - v);
  const wide = Math.max(c.depth / 2, nut);
  const sideRod = mirrored(
    (s) =>
      `M0 0V${n(s * rod)}H${up(nutEnd)}M${up(saddle)} ${n(s * rod)}H${n(a - rod)}` +
      `A${n(rod)} ${n(rod)} 0 0 ${s === 1 ? 0 : 1} ${n(a)} 0`,
  );
  const sideNut = `M${up(nutEnd)} ${n(-nut)}H${up(saddleEnd)}V${n(nut)}H${up(nutEnd)}Z`;
  const sidePlate = `M${up(saddleEnd)} ${n(-c.depth / 2)}H${up(saddle)}V${n(c.depth / 2)}H${up(saddleEnd)}Z`;
  const full =
    `M${n(-bendOut)} ${y(a / 2)}V${y(bend)}${uBend(1, bendOut)} ${n(bendOut)} ${y(bend)}V${y(a / 2)}H${n(bendIn)}V${y(bend)}` +
    `${uBend(0, bendIn)} ${n(-bendIn)} ${y(bend)}V${y(a / 2)}Z`;
  const fullNuts = mirrored((s) => `M${n(s * leg - nut)} ${y(saddleEnd)}H${n(s * leg + nut)}V${y(nutEnd)}H${n(s * leg - nut)}Z`);

  return {
    x0: 0,
    x1: a,
    halfHeight: Math.max(a / 2, half, wide),
    side: (w) => path(sideRod + sideNut + sidePlate, line(w)),
    end: (w) => path(arch + legs + plate + nuts, line(w)) + path(nutEdges, line(w * 0.7)) + ropeCircle(line(w * 0.6)),
    solid: (scale) =>
      path(`M0 ${n(-rod)}H${n(a - rod)}A${n(rod)} ${n(rod)} 0 0 1 ${n(a - rod)} ${n(rod)}H0Z`) +
      path(sideNut) +
      path(sidePlate, `stroke="#fff" stroke-width="${n(0.2 / scale)}"`),
    top: () => path(full) + path(plate) + path(fullNuts) + ropeCircle(`fill="none" stroke="#000" stroke-width="${n(rope * 0.3)}"`),
  };
};

export const LIFT_SHAPES: Partial<Record<Shape, Draw>> = { eyeBolt: eye, eyeNut: eye, eyeShank, ropeClip };

export const LIFT_ICONS: Partial<Record<Shape, (q: number) => string>> = {
  eyeShank: (q) => circle(q * 0.75, `fill="none" stroke="#000" stroke-width="${n(q * 0.5)}"`),
};
