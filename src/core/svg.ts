import type { Resolved } from './types.ts';

/**
 * Drawing of one part in mm. The axis is horizontal, x = 0 is the plane from which the length is measured.
 * All methods return SVG without a wrapper, to be placed in <g transform>.
 */
export interface Part {
  x0: number;
  x1: number;
  halfHeight: number;
  /** Technical side view in currentColor. */
  side(stroke: number): string;
  /** View from above, centred on 0,0. */
  end(stroke: number): string;
  /** Black silhouette; scale is the scale of the print, so that white lines do not get too thin. */
  solid(scale: number): string;
  /** Solid view from above for parts without a length. */
  top(): string;
  /** The part is recognised from the side, not from above. */
  sideways?: boolean;
}

export type Draw = (r: Resolved) => Part;

export const SQRT3 = Math.sqrt(3);
export const n = (v: number) => Number(v.toFixed(3));
export const line = (w: number) => `fill="none" stroke="currentColor" stroke-width="${n(w)}" stroke-linejoin="round"`;
export const white = (w: number) => `fill="none" stroke="#fff" stroke-width="${n(w)}"`;

export function polygon(count: number, radius: (angle: number) => number): string {
  return Array.from({ length: count }, (_, i) => {
    const a = (2 * Math.PI * i) / count + Math.PI / 6;
    return `${n(radius(a) * Math.cos(a))},${n(radius(a) * Math.sin(a))}`;
  }).join(' ');
}
export const hexagon = (acrossFlats: number) => polygon(6, () => acrossFlats / SQRT3);

export const path = (d: string, attrs = '') => `<path d="${d}"${attrs && ` ${attrs}`}/>`;
export const circle = (r: number, attrs = '') => `<circle r="${n(r)}"${attrs && ` ${attrs}`}/>`;
export const box = (x0: number, x1: number, half: number) => `M${n(x0)} ${n(-half)}H${n(x1)}V${n(half)}H${n(x0)}Z`;
export const mirrored = (draw: (side: 1 | -1) => string) => draw(-1) + draw(1);
export const dashed = (w: number) => `${line(w)} stroke-dasharray="${n(w * 4)} ${n(w * 3)}"`;
