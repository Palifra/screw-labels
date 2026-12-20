import type { Texts } from './i18n.ts';
import { designation, driveText, materialText, partName, useText } from './names.ts';
import { groupOf, isBit } from './selection.ts';
import type { Resolved } from './types.ts';

type Cell = [caption: string, value: string];

/** What is written on the label, whatever its size. */
export interface Facts {
  title: string;
  /** On the right in the black bar. */
  side: string;
  mark: string;
  /** Under the pictogram. */
  tool: string;
  /** In the frame at the bottom right of the small labels. */
  box: string;
  /** Three fields of the large label. */
  cells: [Cell, Cell, Cell];
}

const USE = {
  screw: ['label.useScrew', 'label.sideScrew'],
  thickness: ['label.useThickness', 'label.sideThickness'],
  panel: ['label.usePanel', 'label.sidePanel'],
} as const;

export function factsOf(r: Resolved, T: Texts): Facts {
  const t = T.t.bind(T);
  const mm = T.mm.bind(T);
  const name = partName(r, T);
  const text = materialText(r, T);
  const material: Cell = [t('label.material'), text];
  const base = { title: name, side: r.standard, mark: designation(r, T), box: text };

  if (r.drill !== null) {
    // The material is mentioned only when it is not the usual one.
    const special = r.ownMaterial === null && r.material === r.type.materials[0] ? '' : ` ${text}`;
    const maker = r.standard && ` ${r.standard}`;
    const use = useText(r, T);
    const kind = USE[r.type.useKind ?? 'screw'];
    return {
      ...base,
      title: `${name}${special}${maker}`,
      side: use && t(kind[1], { use }),
      tool: t('label.toolDrill', { n: r.drill }),
      box: r.depth === null ? text : t('label.boxDepth', { n: r.depth }),
      cells: [
        [t('label.drill'), mm(r.drill)],
        use ? [t(kind[0]), use] : material,
        r.depth !== null ? [t('label.depth'), mm(r.depth)] : [t('label.thread'), r.type.prefix ? `M${mm(r.d)}` : ''],
      ],
    };
  }

  const head: Cell = [t('label.head'), `Ø${mm(r.head)}`];
  const pitch: Cell = [t('label.pitch'), r.pitch === null ? '' : mm(r.pitch)];
  switch (r.type.shape) {
    case 'rod':
      return { ...base, tool: `P ${pitch[1]}`, cells: [[t('label.thread'), t('label.full')], material, pitch] };
    case 'ringShaft':
    case 'ringBore': {
      const n = r.size.groove!;
      return { ...base, tool: t('label.toolGroove', { n }), cells: [[t('label.thickness'), mm(r.height)], material, [t('label.groove'), `Ø${mm(n)}`]] };
    }
    case 'eyeBolt':
    case 'eyeNut': {
      const { inner, thread } = r.size.eye!;
      return {
        ...base,
        tool: t('label.toolEye', { n: inner }),
        cells: [[t('label.eye'), `Ø${mm(inner)}`], material, thread === undefined ? pitch : [t('label.thread'), mm(thread)]],
      };
    }
    case 'eyeShank': {
      const { inner } = r.size.eye!;
      return { ...base, tool: t('label.toolHole', { n: inner }), cells: [[t('label.hole'), `Ø${mm(inner)}`], material, pitch] };
    }
    case 'ropeClip': {
      const thread = `M${r.size.clip!.thread}`;
      return { ...base, tool: thread, cells: [[t('label.rope'), mm(r.d)], material, [t('label.thread'), thread]] };
    }
    case 'splitPin':
      return { ...base, tool: t('label.toolHole', { n: r.d }), cells: [[t('label.hole'), mm(r.d)], material, [t('label.wire'), mm(r.size.wire!)]] };
    case 'pin':
      return { ...base, tool: `Ø${mm(r.d)}`, cells: [[t('label.diameter'), mm(r.d)], material, [t('label.length'), mm(r.length!)]] };
    case 'springPin':
      return { ...base, tool: t('label.toolHole', { n: r.d }), cells: [[t('label.hole'), mm(r.d)], material, [t('label.wall'), mm(r.size.wall!)]] };
  }

  const { drive } = r;
  const tool = drive ? driveText(drive, T) : r.type.shape === 'wingNut' ? t('label.byHand') : `Ø${mm(r.head)}`;
  const first: Cell = drive
    ? [t(drive.kind === 'SL' ? 'label.slot' : 'label.key'), isBit(drive.kind) ? driveText(drive, T) : mm(drive.value)]
    : r.length !== null
      ? head
      : [t('label.outer'), mm(r.head)];
  const third: Cell = r.hole !== null ? [t('label.hole'), mm(r.hole)] : r.pitch !== null && groupOf(r.type).prefix === 'M' ? pitch : head;
  return { ...base, tool, cells: [first, material, third] };
}
