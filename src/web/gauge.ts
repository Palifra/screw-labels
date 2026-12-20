import { buildPart } from '../core/geometry.ts';
import { change, groupOf, isRod, nearest, prefixOf, resolve, sizeOf } from '../core/selection.ts';
import { drawingSlot, el } from './dom.ts';
import { mm as number, t } from './lang.ts';
import { getState, lastValid, update } from './state.ts';

const CARD = { w: 85.6, h: 53.98 };
const KEY = 'pxPerMm';
const DEFAULT_PX = 3.78;
const RANGE = { min: 2.5, max: 9 };
const MARGIN = 22;

export function getPxPerMm(): number {
  let saved = Number.NaN;
  try {
    saved = Number.parseFloat(localStorage.getItem(KEY) ?? '');
  } catch {
    // without storage the calibration lasts until the page is closed
  }
  return saved >= RANGE.min && saved <= RANGE.max ? saved : DEFAULT_PX;
}

/** Everything in natural size: bars for the diameter, the screw and a ruler. */
export function mountGauge(root: HTMLElement): { render: () => void } {
  let px = getPxPerMm();
  let calibrating = false;
  let rulerX = 0;
  let dragging = false;

  const stage = el('div', { class: 'gauge' });
  const show = drawingSlot(stage);
  const hint = el('p', { class: 'hint' });
  const slider = el('input', {
    type: 'range',
    min: RANGE.min,
    max: RANGE.max,
    step: 0.01,
    'aria-label': t('real.screenSize'),
    oninput: () => {
      px = Number(slider.value);
      renderStage();
    },
  });
  const save = el('button', { type: 'button', class: 'plain', onclick: () => {
    try {
      localStorage.setItem(KEY, String(px));
    } catch {
      // lasts until the page is closed
    }
    calibrating = false;
    render();
  } }, t('real.save'));
  const start = el('button', { type: 'button', class: 'plain', onclick: () => {
    calibrating = true;
    slider.value = String(px);
    render();
    slider.focus();
  } }, t('real.calibrate'));
  root.append(stage, hint, el('div', { class: 'calibrate' }, slider, save, start));

  const n = (v: number) => Number(v.toFixed(2));

  function card(): string {
    return (
      `<svg width="${n(CARD.w * px + 2 * MARGIN)}" height="${n(CARD.h * px + 28)}" role="img" aria-label="${t('real.card')}">` +
      `<rect data-testid="card" x="${MARGIN}" y="14" width="${n(CARD.w * px)}" height="${n(CARD.h * px)}" rx="${n(3.2 * px)}" fill="#fff" stroke="var(--dim)" stroke-width="2"/></svg>`
    );
  }

  function real(): string {
    const { sel } = getState();
    const r = lastValid();
    const hasLength = r.length !== null;
    const prefix = prefixOf(r.type);
    const parts = r.type.sizes.map((s) => ({ d: s.d, body: s.drill ?? s.d, part: buildPart(resolve(change(sel, { type: sel.type, d: s.d, overrides: {} }))) }));
    const tallest = Math.max(...parts.map(({ part: p }) => (p.sideways ? (p.x1 - p.x0) / 2 : p.halfHeight))) * px;
    const barHeight = hasLength ? 24 * px : 2 * tallest;
    const top = 28;
    let x = MARGIN;
    let out = '';
    for (const { d, body, part } of parts) {
      const on = d === sel.d;
      const width = (hasLength ? body : 2 * part.halfHeight) * px;
      const cell = Math.max(width, 44);
      const middle = x + cell / 2;
      out +=
        `<g role="button" tabindex="0" data-d="${d}" aria-label="${prefix}${number(d)}" aria-pressed="${on}" class="${on ? 'on' : ''}">` +
        `<rect x="${n(x - 5)}" y="0" width="${n(cell + 10)}" height="${n(top + barHeight + 8)}" fill="transparent"/>` +
        `<text x="${n(middle)}" y="19" text-anchor="middle" font-size="17" font-weight="700" fill="currentColor">${prefix}${number(d)}</text>` +
        (hasLength
          ? `<rect class="bar" x="${n(middle - width / 2)}" y="${top}" width="${n(width)}" height="${n(barHeight)}" stroke="currentColor" stroke-width="1.6"/>`
          : `<g transform="translate(${n(middle)} ${n(top + tallest)}) scale(${px})${part.sideways ? ` rotate(90) translate(${n(-(part.x0 + part.x1) / 2)})` : ''}">${part.sideways ? part.side(1.6 / px) : part.end(1.6 / px)}</g>`) +
        `</g>`;
      x += cell + 14;
    }
    let width = x;
    let height = top + barHeight + 20;
    // A rod of one metre does not fit the screen, so only its thickness is measured.
    if (hasLength && !isRod(r.type)) {
      const part = buildPart(r);
      const longest = Math.max(80, r.length!, ...sizeOf(sel).lengths);
      const end = Math.ceil(longest / 10) * 10;
      rulerX = MARGIN - Math.min(part.x0, -4) * px;
      const y = height + 10 + part.halfHeight * px;
      const ruler = y + (part.halfHeight + 2) * px;
      let ticks = '';
      for (let mm = 0; mm <= end; mm++) {
        const long = mm % 10 === 0 ? 20 : mm % 5 === 0 ? 13 : 8;
        ticks += `<path d="M${n(rulerX + mm * px)} ${n(ruler)}v${long}" stroke="var(--ink)" stroke-width="${long === 20 ? 1.6 : 0.9}"/>`;
        if (long === 20)
          ticks += `<text x="${n(rulerX + mm * px)}" y="${n(ruler + 37)}" text-anchor="middle" font-size="15" fill="var(--ink)">${mm}</text>`;
      }
      const guide = (mm: number) => `M${n(rulerX + mm * px)} ${n(y - part.halfHeight * px - 4)}V${n(ruler + 20)}`;
      out +=
        `<g transform="translate(${n(rulerX)} ${n(y)}) scale(${px})">${part.side(1.8 / px)}</g>` +
        `<path d="${guide(0)}${guide(r.length!)}" stroke="var(--dim)" stroke-width="1.5"/>` +
        `<g class="ruler" aria-hidden="true">${ticks}<rect data-testid="ruler" x="${n(rulerX - 10)}" y="${n(ruler - 8)}" width="${n(end * px + 20)}" height="52" fill="transparent"/></g>`;
      width = Math.max(width, rulerX + end * px + MARGIN);
      height = ruler + 48;
    }
    return `<svg role="group" aria-label="${t('real.title')}" width="${n(width)}" height="${n(height)}">${out}</svg>`;
  }

  function renderStage() {
    const focused = (document.activeElement as SVGElement | null)?.dataset?.d;
    const keep = stage.contains(document.activeElement) ? focused : undefined;
    const scroll = stage.scrollLeft;
    if (!show(calibrating ? card() : real())) return;
    stage.scrollLeft = scroll;
    if (keep) stage.querySelector<SVGElement>(`[data-d="${keep}"]`)?.focus();
  }

  function render() {
    renderStage();
    slider.hidden = save.hidden = !calibrating;
    start.hidden = calibrating;
    hint.textContent = calibrating
      ? t('real.hintCard')
      : lastValid().length === null
        ? t('real.hintFlat')
        : isRod(lastValid().type)
          ? t('real.hintRod')
          : t(['plug', 'pin', 'lift'].includes(groupOf(lastValid().type).id) ? 'real.hintPart' : 'real.hintScrew');
  }

  const pickSize = (target: EventTarget | null) => {
    const d = (target as Element | null)?.closest<SVGElement>('[data-d]')?.dataset.d;
    if (d !== undefined) update({ sel: change(getState().sel, { d: Number(d) }) });
    return d !== undefined;
  };
  const measure = (event: PointerEvent) => {
    const at = (event.clientX - stage.querySelector('svg')!.getBoundingClientRect().left - rulerX) / px;
    const { sel } = getState();
    const length = nearest(sizeOf(sel).lengths, at);
    if (length !== sel.length || sel.customLength) update({ sel: change(sel, { length, customLength: false }) });
  };
  stage.addEventListener('click', (event) => void pickSize(event.target));
  stage.addEventListener('keydown', (event) => {
    if ((event.key === 'Enter' || event.key === ' ') && pickSize(event.target)) event.preventDefault();
  });
  stage.addEventListener('pointerdown', (event) => {
    if (!(event.target as Element).closest('.ruler')) return;
    dragging = true;
    stage.setPointerCapture(event.pointerId);
    measure(event);
  });
  stage.addEventListener('pointermove', (event) => {
    if (dragging) measure(event);
  });
  for (const name of ['pointerup', 'pointercancel'] as const) stage.addEventListener(name, () => void (dragging = false));

  return { render };
}
