import { useText } from '../core/names.ts';
import { change, driveKey, drivesOf, groupOf, hasLength, headIsDrive, isBit, isHeadless, parseDecimal, resolve, sizeOf, standardOf } from '../core/selection.ts';
import type { DriveKind, Overrides } from '../core/types.ts';
import { saveDriveDefault } from './api.ts';
import { el, selectField, uid } from './dom.ts';
import { UI, mm, t } from './lang.ts';
import { current, getState, subscribe, update } from './state.ts';

/** Drives that fit every head except the hexagonal one. */
const DRIVES = (['hexIn', 'TX', 'PZ', 'PH', 'SL'] as const).map((value) => ({ value, text: t(`drive.${value}`) }));

/** Changes advanced values; undefined restores the value from the catalogue. */
function override(patch: Overrides) {
  const overrides: Overrides = { ...getState().sel.overrides, ...patch };
  for (const key of Object.keys(overrides) as (keyof Overrides)[]) if (overrides[key] === undefined) delete overrides[key];
  update({ sel: change(getState().sel, { overrides }) });
}

interface TextField {
  root: HTMLElement;
  input: HTMLInputElement;
  sync(label: string, value: string, changed: boolean, error: string | undefined): void;
}

function textField(label: string, onText: (text: string) => void, attrs: Record<string, string> = {}): TextField {
  const id = uid('a-');
  const name = el('label', { for: id }, label);
  const input = el('input', {
    id,
    type: 'text',
    autocomplete: 'off',
    ...attrs,
    oninput: () => onText(input.value),
    // After leaving the field, the tidied value is shown.
    onblur: () => queueMicrotask(() => update({})),
  });
  const error = el('p', { class: 'error', role: 'alert', id: `${id}-e` });
  const root = el('div', { class: 'field' }, name, input);
  return {
    root,
    input,
    sync(text, value, changed, message) {
      name.textContent = text;
      if (document.activeElement !== input) input.value = value;
      root.toggleAttribute('data-changed', changed);
      input.setAttribute('aria-invalid', String(message !== undefined));
      if (message === undefined) {
        error.remove();
        input.removeAttribute('aria-describedby');
      } else {
        if (error.textContent !== message) error.textContent = message;
        if (!error.isConnected) root.append(error);
        input.setAttribute('aria-describedby', error.id);
      }
    },
  };
}

/** Text to number: empty is “as in the catalogue”, and what is not a number becomes NaN and gives a message at the field. */
const toNumber = (text: string) => (text.trim() === '' ? undefined : (parseDecimal(text) ?? Number.NaN));
const show = (v: number | null) => (v === null || Number.isNaN(v) ? '' : mm(v));

/** Field for an own length, at the end of the row with lengths. */
export function mountOwnLength(root: HTMLElement): void {
  const field = textField(t('choose.ownLength'), (text) => {
    const value = toNumber(text);
    update({
      sel: change(getState().sel, value === undefined ? { customLength: false } : { length: Number.isNaN(value) ? null : value, customLength: true }),
    });
  }, { inputmode: 'decimal', placeholder: 'mm' });
  field.root.classList.add('own-length');
  root.append(field.root);
  subscribe(() => {
    const { sel } = getState();
    const problem = current().errors.find((e) => e.field === 'length');
    const error = problem && UI.say(problem.message);
    if (!sel.customLength && document.activeElement === field.input && field.input.value !== '' && toNumber(field.input.value) !== sel.length)
      field.input.value = '';
    field.sync(t('choose.ownLength'), sel.customLength && sel.length !== null ? mm(sel.length) : error ? field.input.value : '', sel.customLength, error);
  });
}

export function mountAdvanced(root: HTMLElement): void {
  const decimal = { inputmode: 'decimal' };
  /** A value equal to the one in the catalogue does not count as a change. */
  const numeric = (key: 'pitch' | 'head' | 'height' | 'hole', label: string, attrs = {}) =>
    textField(label, (text) => {
      const value = toNumber(text);
      override({ [key]: value === sizeOf(getState().sel)[key] ? undefined : value });
    }, { ...decimal, ...attrs });

  const finePitches = el('datalist', { id: 'fine-pitches' });
  const pitch = numeric('pitch', t('more.pitch'), { list: 'fine-pitches' });
  const head = numeric('head', t('more.headDiameter'));
  const height = numeric('height', t('more.headHeight'));
  const hole = numeric('hole', t('more.hole'));
  const threadLength = textField(t('more.threadLength'), (text) => override({ threadLength: toNumber(text) ?? Number.NaN }), decimal);
  const threadMode = selectField<'catalog' | 'full' | 'own'>(t('more.threadMode'), (mode) => {
    const now = current().threadLength ?? undefined;
    override({ threadLength: mode === 'catalog' ? undefined : mode === 'full' ? 'full' : now });
  });

  const driveKind = selectField<DriveKind>(t('more.driveKind'), (kind) => {
    const catalog = drivesOf(getState().sel).find((d) => d.kind === kind);
    if (catalog) update({ sel: change({ ...getState().sel, overrides: { ...getState().sel.overrides, drive: undefined } }, { driveKind: kind }) });
    else override({ drive: { kind, value: kind === 'hexIn' ? 5 : kind === 'TX' ? 20 : kind === 'SL' ? 1.2 : 2 } });
  });
  const driveValue = textField(t('more.driveValue'), (text) => {
    const now = current().drive!;
    const base = withoutDrive().drive!;
    // An empty field means “as in the catalogue” only when the kind is from the catalogue too.
    const value = toNumber(text) ?? (now.kind === base.kind ? undefined : Number.NaN);
    override({ drive: value === undefined || (value === base.value && now.kind === base.kind) ? undefined : { kind: now.kind, value } });
  }, decimal);
  const bitStatus = el('p', { class: 'error', role: 'alert', hidden: true });
  const saveBit = el('button', { type: 'button', class: 'plain' }, t('more.saveBit'));
  const resetBit = el('button', { type: 'button', class: 'plain' }, t('more.resetBit'));

  const material = textField(t('more.material'), (text) => override({ material: text.trim() || undefined }));
  const standard = textField(t('more.standard'), (text) =>
    override({ standard: text.trim() === standardOf(getState().sel) ? undefined : text.trim() }),
  );
  const use = textField(t('more.useScrew'), (text) => override({ use: text.trim() || undefined }));
  const depth = textField(t('more.depth'), (text) => override({ depth: toNumber(text) }), decimal);
  const note = textField(t('more.note'), (text) => override({ note: text.trim() || undefined }));
  const reset = el('button', { type: 'button', class: 'plain', onclick: () => update({ sel: change(getState().sel, { overrides: {} }) }) }, t('more.reset'));

  const panel = el(
    'div',
    { class: 'advanced' },
    el(
      'div',
      { class: 'fields' },
      pitch.root, finePitches, threadMode.root, threadLength.root, head.root, height.root, hole.root,
      driveKind.root, driveValue.root, use.root, depth.root, material.root, standard.root, note.root,
    ),
    el('div', { class: 'actions' }, saveBit, resetBit, reset),
    bitStatus,
  );
  root.append(panel);
  let hadError = false;

  /** The drive as it would be without the advanced value. */
  function withoutDrive() {
    const { sel, settings } = getState();
    return resolve({ ...sel, overrides: { ...sel.overrides, drive: undefined } }, settings.driveDefaults);
  }

  async function storeBit(value: number | null) {
    const { sel } = getState();
    const drive = current().drive!;
    saveBit.disabled = resetBit.disabled = true;
    try {
      await saveDriveDefault(driveKey(sel.type, sel.d, drive.kind), value);
      bitStatus.hidden = true;
      const now = getState().sel;
      if (now.type === sel.type && now.d === sel.d)
        update({ sel: change({ ...now, overrides: { ...now.overrides, drive: undefined } }, { driveKind: drive.kind }) });
    } catch (error) {
      bitStatus.textContent = (error as Error).message;
      bitStatus.hidden = false;
    } finally {
      saveBit.disabled = resetBit.disabled = false;
    }
  }
  saveBit.addEventListener('click', () => void storeBit(current().drive!.value));
  resetBit.addEventListener('click', () => void storeBit(null));

  function render() {
    const { sel, settings } = getState();
    const r = current();
    const size = sizeOf(sel);
    const group = groupOf(r.type).id;
    const flat = group === 'wash' || group === 'pin';
    const nut = group === 'nut';
    const anchor = r.drill !== null;
    const headless = isHeadless(r.type);
    const fullOnly = headless && r.type.thread === 'full';
    const error = (field: string) => {
      const problem = r.errors.find((e) => e.field === field);
      return problem && UI.say(problem.message);
    };
    const changed = (field: keyof Overrides) => r.changed.includes(field);

    pitch.root.hidden = r.pitch === null;
    pitch.sync(t('more.pitch'), show(r.pitch), changed('pitch'), error('pitch'));
    finePitches.replaceChildren(...[size.pitch, ...(size.finePitches ?? [])].filter((p) => p !== undefined).map((p) => el('option', { value: mm(p) })));

    const own = typeof sel.overrides.threadLength === 'number';
    threadMode.root.hidden = !hasLength(r.type) || fullOnly;
    const byCatalog = resolve({ ...sel, overrides: { ...sel.overrides, threadLength: undefined } }).threadLength;
    threadMode.update(
      [
        { value: 'catalog', text: byCatalog === null ? t('more.threadUsual') : t('more.threadUsualValue', { n: byCatalog }) },
        // A full thread has a button of its own at the type here.
        ...(r.type.partialOnly ? [] : [{ value: 'full' as const, text: t('more.threadFull') }]),
        { value: 'own', text: t('more.threadOwn') },
      ],
      own ? 'own' : sel.overrides.threadLength === 'full' ? 'full' : 'catalog',
    );
    threadMode.root.toggleAttribute('data-changed', sel.overrides.threadLength === 'full');
    threadLength.root.hidden = threadMode.root.hidden || !own;
    threadLength.sync(t('more.threadLength'), show(r.threadLength), own, own ? error('threadLength') : undefined);

    head.root.hidden = headIsDrive(r.type) || headless;
    height.root.hidden = headless && (r.length !== null || group === 'lift');
    head.sync(t(flat ? 'more.outerDiameter' : nut ? 'more.width' : 'more.headDiameter'), show(r.head), changed('head'), error('head'));
    height.sync(t(flat ? 'more.thickness' : nut ? 'more.height' : 'more.headHeight'), show(r.height), changed('height'), error('height'));
    hole.root.hidden = r.hole === null;
    hole.sync(t('more.hole'), show(r.hole), changed('hole'), error('hole'));

    const drives = drivesOf(sel);
    const wrenchOnly = drives.some((d) => d.kind === 'hexOut');
    driveKind.root.hidden = r.drive === null || wrenchOnly;
    driveValue.root.hidden = r.drive === null;
    driveKind.update(DRIVES, r.drive?.kind ?? null);
    driveKind.root.toggleAttribute('data-changed', changed('drive') && !drives.some((d) => d.kind === r.drive!.kind));
    const kindChanged = driveKind.root.hasAttribute('data-changed');
    driveValue.sync(t(r.drive?.kind === 'SL' ? 'more.slotWidth' : 'more.driveValue'), show(r.drive?.value ?? null), changed('drive') && !kindChanged, error('drive'));

    const bit = r.drive && isBit(r.drive.kind) && drives.some((d) => d.kind === r.drive!.kind);
    saveBit.hidden = !bit || !changed('drive') || error('drive') !== undefined;
    resetBit.hidden = !bit || changed('drive') || !(driveKey(sel.type, sel.d, r.drive!.kind) in settings.driveDefaults);

    use.root.hidden = r.type.useKind === undefined;
    use.sync(t(r.type.useKind === 'panel' ? 'more.usePanel' : r.type.useKind === 'thickness' ? 'more.useThickness' : 'more.useScrew'), useText(r, UI), changed('use'), error('use'));
    depth.root.hidden = !anchor;
    depth.sync(t('more.depth'), show(r.depth), changed('depth'), error('depth'));
    // The material of an ordinary wall plug is not printed.
    material.root.hidden = anchor && r.type.materials.length < 2;
    material.sync(t('more.material'), sel.overrides.material ?? '', changed('material'), error('material'));
    standard.sync(t(anchor ? 'more.maker' : 'more.standard'), r.standard, changed('standard'), error('standard'));
    note.sync(t('more.note'), sel.overrides.note ?? '', changed('note'), error('note'));
    // An error in a hidden field would switch “Print” off without a visible reason.
    const hasError = r.errors.some((e) => e.field !== 'length');
    if (hasError && !hadError) queueMicrotask(() => update({ panel: 'more' }));
    hadError = hasError;
    reset.hidden = r.changed.length === 0;
  }
  subscribe(render);
  render();
}
