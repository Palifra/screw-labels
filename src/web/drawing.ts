import { dxfName, toDxf } from '../core/dxf.ts';
import { buildPart } from '../core/geometry.ts';
import { change, isRod, nearest, prefixOf, sizeOf } from '../core/selection.ts';
import { drawingSlot, el } from './dom.ts';
import { mm, t } from './lang.ts';
import { current, getState, labelTexts, lastValid, update } from './state.ts';

const PX = 96 / 25.4;
const SCALES = [10, 5, 4, 3, 2, 1, 0.5, 0.2];
/** Below this width the top view is left out, so that the dimensions stay readable. */
const NARROW = 440;
/** A rod is too long to show whole: it is drawn with this thickness and a break in the middle. */
const ROD_HEIGHT = 120;

const scaleText = (s: number) => (s < 1 ? `1:${Math.round(1 / s)}` : `${s}:1`);

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/dxf' }));
  el('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Technical drawing with dimensions. The length changes by dragging or with the arrow keys. */
export function mountDrawing(root: HTMLElement): { render: () => void } {
  const view = el('div', { class: 'drawing' });
  const save = el('button', { type: 'button', class: 'plain', onclick: () => download(dxfName(lastValid()), toDxf(lastValid(), labelTexts())) }, t('draw.dxf'));
  root.append(view, el('div', { class: 'export' }, save));
  const show = drawingSlot(view);
  let frame = { width: 900, x0: 0, unit: 1, scale: 1 };
  let drag: { scale: number } | null = null;

  const lengths = () => sizeOf(getState().sel).lengths;
  const setLength = (length: number) => update({ sel: change(getState().sel, { length, customLength: false }) });

  function render() {
    // With an invalid size the previous drawing would be downloaded.
    save.disabled = current().errors.length > 0;
    const r = lastValid();
    const narrow = view.clientWidth < NARROW;
    const width = narrow ? 560 : 900;
    const room = narrow ? 400 : 470;
    const rod = isRod(r.type);
    const rodScale = rod ? SCALES.find((s) => r.d * s * PX <= ROD_HEIGHT)! : 0;
    const cut = rod && r.length! * rodScale * PX > room;
    const shown = room / (rodScale * PX);
    const part = buildPart(cut ? { ...r, length: shown, threadLength: shown } : r);
    const span = part.x1 - part.x0;
    const scale =
      drag?.scale ??
      (cut ? rodScale : undefined) ??
      SCALES.find((s) => span * s * PX <= room && 2 * part.halfHeight * s * PX <= 230) ??
      SCALES.at(-1)!;
    const unit = scale * PX;
    const hasLength = r.length !== null;
    const grip = hasLength && !rod;
    const y = 170;
    const endX = 135;
    const left = narrow ? 34 : hasLength ? 300 : 390;
    const x0 = left - part.x0 * unit;
    const x1 = x0 + part.x1 * unit;
    const half = part.halfHeight * unit;
    const body = r.drill ?? r.d;
    const shank = (body / 2) * unit;
    const dimY = y + Math.max(half, 34) + 50;
    // Parts without a length get a dimension over their whole height.
    const from = hasLength ? x0 : x0 + part.x0 * unit;
    const wide = x1 - from > 40;
    const stroke = 2.4 / unit;
    const n = (v: number) => v.toFixed(2);
    const arrow = (x: number, side: 1 | -1) => `<path d="M${n(x)} ${n(dimY)}l${side * 11} -3.5v7z" fill="var(--dim)"/>`;
    const prefix = r.drill === null ? prefixOf(r.type) || 'Ø' : 'Ø';
    frame = { width, x0, unit, scale };

    const breakX = (x0 + x1) / 2;
    const breakLine = (x: number) => `M${n(x + 7)} ${n(y - shank - 10)}L${n(x - 3)} ${n(y - 6)}L${n(x + 3)} ${n(y + 6)}L${n(x - 7)} ${n(y + shank + 10)}`;
    const focused = view.contains(document.activeElement);
    const changed = show(
      `<svg viewBox="0 0 ${width} 400" aria-label="${t('draw.title')}" role="group">` +
        `<g stroke="var(--axis)" stroke-dasharray="16 4 3 4"><path d="M${narrow ? n(x0 + part.x0 * unit - 20) : 10} ${y}H${n(x1 + 26)}${narrow ? '' : `M${endX} ${y - 132}V${y + 132}`}"/></g>` +
        (narrow ? '' : `<g transform="translate(${endX} ${y}) scale(${n(unit)})">${part.end(stroke)}</g>`) +
        `<g transform="translate(${n(x0)} ${y}) scale(${n(unit)})">${part.side(stroke)}</g>` +
        (cut
          ? `<path d="${breakLine(breakX)}" fill="none" stroke="var(--film)" stroke-width="14"/>` +
            `<path d="${breakLine(breakX - 7)}${breakLine(breakX + 7)}" fill="none" stroke="var(--ink)" stroke-width="1.6"/>`
          : '') +
        `<g stroke="var(--dim)" stroke-width="1.2" fill="none">` +
        `<path d="M${n(from)} ${n(y + half + 5)}V${n(dimY + 9)}M${n(x1)} ${n(y + (hasLength ? shank : half) + 5)}V${n(dimY + 9)}M${n(wide ? from : from - 30)} ${n(dimY)}H${n(wide ? x1 : x1 + 30)}"/>` +
        (hasLength
          ? `<path d="M${n(x1 + 6)} ${n(y - shank)}h52M${n(x1 + 6)} ${n(y + shank)}h52M${n(x1 + 48)} ${n(y - shank)}v${n(2 * shank)}"/>`
          : '') +
        `</g>${wide ? arrow(from, 1) + arrow(x1, -1) : arrow(from, -1) + arrow(x1, 1)}` +
        `<g fill="var(--ink)" font-size="${narrow ? 27 : 31}" font-weight="700" text-anchor="middle">` +
        `<text x="${n(wide ? (from + x1) / 2 : x1 + 56)}" y="${n(dimY - 9)}">${mm(r.length ?? r.height)}</text>` +
        (hasLength ? `<text x="${n(x1 + 56)}" y="${n(y - shank - 12)}">${prefix}${mm(body)}</text>` : '') +
        `</g>` +
        (grip
          ? `<g class="grip" role="slider" tabindex="0" aria-label="${t('choose.length')}" aria-valuemin="${lengths()[0]}" aria-valuemax="${lengths().at(-1)}" aria-valuenow="${r.length}" aria-valuetext="${mm(r.length!)} mm">` +
            `<circle cx="${n(x1)}" cy="${n(dimY)}" r="${narrow ? 34 : 26}" opacity=".14"/><circle cx="${n(x1)}" cy="${n(dimY)}" r="11"/></g>`
          : '') +
        `<text x="20" y="386" font-size="${narrow ? 21 : 24}" fill="var(--soft)">${cut ? t('draw.cut') : t('draw.scale', { scale: scaleText(scale) })}</text></svg>`,
    );
    if (changed && focused) view.querySelector<SVGElement>('.grip')?.focus();
  }

  function follow(event: PointerEvent) {
    const box = view.getBoundingClientRect();
    const at = (((event.clientX - box.left) * frame.width) / box.width - frame.x0) / frame.unit;
    const { sel } = getState();
    const length = nearest(lengths(), at);
    if (length !== sel.length || sel.customLength) setLength(length);
  }
  view.addEventListener('pointerdown', (event) => {
    if (!(event.target as Element).closest('.grip')) return;
    event.preventDefault();
    drag = { scale: frame.scale };
    view.setPointerCapture(event.pointerId);
  });
  view.addEventListener('pointermove', (event) => {
    if (drag) follow(event);
  });
  const drop = () => {
    if (!drag) return;
    drag = null;
    render();
  };
  view.addEventListener('pointerup', drop);
  view.addEventListener('pointercancel', drop);
  view.addEventListener('keydown', (event) => {
    const all = lengths();
    const now = getState().sel.length ?? all[0]!;
    const next = {
      ArrowRight: all.find((l) => l > now),
      ArrowUp: all.find((l) => l > now),
      ArrowLeft: all.findLast((l) => l < now),
      ArrowDown: all.findLast((l) => l < now),
      Home: all[0],
      End: all.at(-1),
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setLength(next);
  });
  new ResizeObserver(() => {
    if (!drag && view.clientWidth < NARROW !== frame.width < 900) render();
  }).observe(view);

  return { render };
}
