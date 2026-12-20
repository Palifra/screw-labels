import { CATALOG, GROUPS, findType } from '../core/catalog.ts';
import { buildPart } from '../core/geometry.ts';
import { LABEL_SIZES, renderLabel } from '../core/label.ts';
import type { LabelSize } from '../core/label.ts';
import { oftenUsed } from '../core/search.ts';
import { describe, designation, partName, typeName, variantName } from '../core/names.ts';
import { change, groupOf, isRod, pinDrive, prefixOf, resolve, sizeOf, switchVariant } from '../core/selection.ts';
import type { DriveKind, GroupId, Selection, TypeDef } from '../core/types.ts';
import { mountAdvanced, mountOwnLength } from './advanced.ts';
import { choiceGroup, el, selectField } from './dom.ts';
import { mountDrawing } from './drawing.ts';
import { mountGauge } from './gauge.ts';
import { mountHistory } from './history.ts';
import { UI, mm, t } from './lang.ts';
import { noticeRoot } from './notice.ts';
import { mountPrint } from './print.ts';
import { rasterize } from './raster.ts';
import { mountSearch } from './search-box.ts';
import { mountSettings } from './settings.ts';
import { activeDpi, activePrinter, current, getState, labelTexts, lastValid, subscribe, update } from './state.ts';
import type { Panel } from './state.ts';

const select = (patch: Partial<Selection>) => update({ sel: change(getState().sel, patch) });

/** The same screw with another thread or point is one button in the list of types. */
const familyOf = (type: TypeDef) => type.variantOf ?? type.id;
const variantsOf = (id: string) => CATALOG.filter((t) => familyOf(t) === id);
/** “DIN 933” and “DIN 931” become “DIN 933 / 931”. */
const standards = (id: string) =>
  variantsOf(id)
    .map((t, i) => (i === 0 ? t.standard : t.standard.replace('DIN ', '')))
    .join(' / ');

/** Small sign for the type: a screw from the side, a nut or a washer from above. */
function typeIcon(type: TypeDef): string {
  const r = resolve(change(getState().sel, { type: type.id, d: 8, length: isRod(type) ? 28 : 16, customLength: isRod(type) }));
  const part = buildPart(r);
  if (r.length === null && !part.sideways) {
    const s = 11 / part.halfHeight;
    return `<svg viewBox="-15 -12 30 24" aria-hidden="true"><g transform="scale(${s})">${part.end(0.9 / s)}</g></svg>`;
  }
  const s = Math.min(28 / (part.x1 - part.x0), 22 / (2 * part.halfHeight));
  return `<svg viewBox="-15 -12 30 24" aria-hidden="true"><g transform="scale(${s}) translate(${-(part.x0 + part.x1) / 2})">${part.side(0.9 / s)}</g></svg>`;
}

type Step = 'type' | 'size' | 'length';
const OFTEN = 8;

export function mountScreen(root: HTMLElement) {
  /** On a phone only one step is visible; on a wider screen all of them. */
  let step: Step = 'type';
  const goTo = (next: Step) => {
    step = next;
    render();
    // The button that had the focus may no longer be visible.
    const now = document.activeElement;
    if (now === document.body || !now?.checkVisibility()) steps.button(step)?.focus({ preventScroll: true });
  };
  /** After a finished selection it is mostly only the last size that changes. */
  const goToLast = () => goTo(sizeOf(getState().sel).lengths.length > 0 ? 'length' : 'size');

  const groups = choiceGroup<GroupId>(t('choose.group'), 'groups', (id) => select({ type: CATALOG.find((t) => t.group === id)!.id }));
  const types = choiceGroup<string>(t('choose.type'), 'types', (type) => {
    if (type !== familyOf(findType(getState().sel.type))) select({ type });
    goTo('size');
  });
  const variants = choiceGroup<string>(t('choose.details'), 'variants', (type) => update({ sel: switchVariant(getState().sel, type) }));
  const necks = choiceGroup<'square' | 'knurled'>(t('choose.neck'), 'variants', (neck) => select({ knurled: neck === 'knurled' || undefined }));
  const slots = choiceGroup<'plain' | 'slot' | 'cross'>(t('choose.head'), 'variants', (head) =>
    select({ slot: head === 'slot' || undefined, cross: head === 'cross' || undefined }),
  );
  const sizes = choiceGroup<number>(t('choose.thread'), 'values', (d) => {
    select({ d });
    if (sizeOf(getState().sel).lengths.length > 0) goTo('length');
  });
  const lengths = choiceGroup<number>(t('choose.length'), 'values', (length) => select({ length, customLength: false }));
  const steps = choiceGroup<Step>(t('choose.steps'), 'steps', goTo);

  const labelSizes = choiceGroup<LabelSize>(t('choose.labelSize'), 'label-sizes', (size) => update({ size }));
  const material = selectField<string>(t('choose.material'), (value) => select({ material: value, overrides: { ...getState().sel.overrides, material: undefined } }));
  const drive = selectField<DriveKind>(t('choose.drive'), (value) => select({ driveKind: value, overrides: { ...getState().sel.overrides, drive: undefined } }));
  const rollHint = el('p', { class: 'roll-hint' });

  const tabs = choiceGroup<Exclude<Panel, null>>(t('choose.details'), 'tabs', (panel) =>
    update({ panel: getState().panel === panel ? null : panel }),
  );
  const panels = { draw: el('div', { class: 'panel' }), real: el('div', { class: 'panel' }), more: el('div', { class: 'panel' }) };
  const drawingView = mountDrawing(panels.draw);
  const gaugeView = mountGauge(panels.real);
  mountAdvanced(panels.more);

  const settings = mountSettings();
  const printing = mountPrint(settings.open);
  const mark = el('output', { 'data-testid': 'designation', class: 'visually-hidden' });
  const preview = el('div', { class: 'preview', 'data-testid': 'preview' });
  const often = el('div', { class: 'often', role: 'group', 'aria-label': t('often.group') });

  const sizeTitle = el('h2');
  const sizeStep = el('section', { class: 'step size-step' }, variants.root, necks.root, slots.root, sizeTitle, sizes.root);
  const lengthStep = el('section', { class: 'step length-step' }, el('h2', {}, t('choose.length')), lengths.root);
  mountOwnLength(lengthStep);
  const work = el(
    'div',
    { class: 'work' },
    steps.root,
    el('section', { class: 'step type-step' }, groups.root, types.root),
    el('div', { class: 'middle' }, sizeStep, lengthStep, el('section', { class: 'more' }, tabs.root, panels.draw, panels.real, panels.more)),
  );
  const out = el(
    'div',
    { class: 'out' },
    el('section', { class: 'dock', 'aria-label': t('print.area') }, noticeRoot, printing.blocked, el('div', { class: 'preview-cell' }, preview, mark), printing.qty, printing.go),
    el('section', { class: 'options' }, labelSizes.root, rollHint, el('div', { class: 'choices' }, material.root, drive.root, printing.printer)),
  );
  work.append(out);
  mountHistory(out, goToLast);

  root.append(
    el(
      'header',
      { class: 'top' },
      mountSearch(goToLast, () => printing.go.click()),
      el('button', { type: 'button', class: 'plain', onclick: () => settings.open() }, t('settings.title')),
    ),
    often,
    work,
    settings.dialog,
    printing.dialog,
  );

  const icons = new Map(CATALOG.map((t) => [t.id, typeIcon(t)]));

  let shownHistory: unknown = null;
  function renderOften() {
    const { history, settings: saved } = getState();
    if (history === shownHistory) return;
    shownHistory = history;
    const items = oftenUsed(history, OFTEN);
    // The row always takes its place, so that the first print does not move the page.
    if (items.length === 0) {
      often.replaceChildren(el('p', {}, t('often.empty')));
      return;
    }
    often.replaceChildren(
      ...items.map(({ selection, size }) => {
        const r = resolve(selection);
        const pick = () => {
          update({ sel: pinDrive(selection, {}, saved.driveDefaults), size });
          goToLast();
        };
        return el(
          'button',
          { type: 'button', 'aria-label': t('often.item', { name: `${designation(r, UI)}, ${describe(r, UI)}` }), onclick: pick },
          el('strong', {}, designation(r, UI)),
          el('span', {}, partName(r, UI)),
        );
      }),
    );
  }

  let ticket = 0;
  let shown = '';
  async function renderPreview() {
    const label = renderLabel(lastValid(), getState().size, labelTexts());
    const dpi = activeDpi();
    const key = JSON.stringify([label.svg, label.texts, dpi]);
    if (shown === key) return;
    shown = key;
    const mine = ++ticket;
    try {
      const { canvas } = await rasterize(label, dpi);
      if (mine !== ticket) return;
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', t('print.preview', { name: designation(lastValid(), UI) }));
      canvas.dataset.size = getState().size;
      preview.replaceChildren(canvas);
    } catch (error) {
      if (mine !== ticket) return;
      shown = '';
      console.error(error);
      preview.replaceChildren(el('p', { role: 'alert' }, t('print.previewFailed')));
    }
  }

  /** Choices that only some types have: kind of thread or point, and versions of the carriage bolt. */
  function renderVariants(type: TypeDef) {
    const { sel } = getState();
    const family = variantsOf(familyOf(type));
    const carriage = type.shape === 'carriage';
    variants.root.hidden = family.length < 2;
    necks.root.hidden = slots.root.hidden = !carriage;
    if (family.length > 1)
      variants.update(family.map((v) => ({ value: v.id, text: variantName(v, UI), detail: v.standard })), type.id, t(`variant.${family[0]!.variantLabel ?? 'thread'}`));
    if (!carriage) return;
    necks.update([{ value: 'square', text: t('neck.square') }, { value: 'knurled', text: t('neck.serrated') }], sel.knurled ? 'knurled' : 'square');
    slots.update(
      [
        { value: 'plain', text: t('head.plain') },
        { value: 'slot', text: t('head.slot') },
        ...(sizeOf(sel).cross === undefined ? [] : [{ value: 'cross' as const, text: t('head.cross') }]),
      ],
      sel.slot ? 'slot' : sel.cross ? 'cross' : 'plain',
    );
  }

  function render() {
    const { sel, size, panel } = getState();
    const r = lastValid();
    const type = findType(sel.type);
    const group = groupOf(type);
    const chosen = sizeOf(sel);
    const hasLength = chosen.lengths.length > 0;
    if (!hasLength && step === 'length') step = 'size';
    work.dataset.step = step;

    groups.update(GROUPS.map((g) => ({ value: g.id, text: UI.words.groups[g.id] })), group.id);
    types.update(
      CATALOG.filter((x) => x.group === group.id && !x.variantOf).map((x) => ({ value: x.id, text: typeName(x, UI), detail: standards(x.id) || undefined, icon: icons.get(x.id) })),
      familyOf(type),
    );
    renderVariants(type);
    const prefix = prefixOf(type);
    const sizeName = t(prefix === 'M' ? 'choose.thread' : 'choose.diameter');
    sizeTitle.textContent = sizeName;
    sizes.update(type.sizes.map((s) => ({ value: s.d, text: prefix + mm(s.d) })), sel.d, sizeName);
    lengthStep.hidden = !hasLength;
    lengths.update(chosen.lengths.map((l) => ({ value: l, text: mm(l) })), sel.customLength ? null : sel.length);
    steps.update(
      [
        { value: 'type', text: typeName(type, UI), detail: t('choose.type') },
        { value: 'size', text: prefix + mm(sel.d), detail: sizeName },
        ...(hasLength ? [{ value: 'length' as const, text: sel.length === null ? '?' : mm(sel.length), detail: t('choose.length') }] : []),
      ],
      step,
    );

    labelSizes.update((Object.keys(LABEL_SIZES) as LabelSize[]).map((s) => ({ value: s, text: LABEL_SIZES[s].name })), size);
    const loaded = activePrinter()?.lastSize;
    rollHint.textContent = loaded && loaded !== size ? t('print.rollHint', { size: LABEL_SIZES[size].name }) : '';
    material.root.hidden = type.materials.length < 2;
    material.update(type.materials.map((m) => ({ value: m, text: UI.material(m) })), sel.material);
    drive.root.hidden = chosen.drives.length < 2;
    drive.update(chosen.drives.map((x) => ({ value: x.kind, text: t(`drive.${x.kind}`) })), sel.driveKind);
    mark.textContent = designation(r, UI);

    tabs.update([{ value: 'draw', text: t('tab.draw') }, { value: 'real', text: t('tab.real') }, { value: 'more', text: t('tab.more') }], panel);
    tabs.button('more')!.toggleAttribute('data-changed', current().changed.length > 0);
    for (const [name, node] of Object.entries(panels)) node.hidden = name !== panel;
    if (panel === 'draw') drawingView.render();
    else if (panel === 'real') gaugeView.render();
    renderOften();
    void renderPreview();
  }
  subscribe(render);
  render();
  return { openSettings: settings.open };
}
