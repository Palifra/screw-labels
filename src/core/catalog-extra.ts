import { BOELLHOFF, FASTEN, FINE, PITCH, hexIn, hexOut, metric, nuts, washers } from './catalog-rows.ts';
import type { DriveSpec, SizeDef, TypeDef } from './types.ts';

const FREECAD = 'https://github.com/shaise/FreeCAD_FastenersWB/tree/master/FsData';
const FISCHER = 'https://www.fischer-international.com/en/products/';

/** The H and Z kinds have the same bit number. */
const cross = (value: number): DriveSpec[] => [{ kind: 'PH', value }, { kind: 'PZ', value }];

const slot = (value: number): DriveSpec[] => [{ kind: 'SL', value }];

/** Row: d, hex key, shortest and longest length. */
const setScrews = (rows: [number, number, number, number][]) => metric(rows.map(([d, key, from, to]) => [d, d, 0, hexIn(key), from, to]));

const LOW_HEAD_MATERIALS = ['8.8 zn', '8.8 bk', '10.9', 'A2', 'A4'];

const screws: TypeDef[] = [
  {
    id: 'din6921',
    group: 'screw',
    standard: 'DIN 6921',
    shape: 'hexFlange',
    tip: 'flat',
    thread: 'metricPartial',
    threadExtra: 6,
    threadGrows: true,
    materials: ['8.8 zn', '10.9 zn', 'A2', 'A4'],
    sources: [FASTEN + 'din_6921'],
    sizes: metric([
      [5, 11.8, 5.4, hexOut(8), 10, 80],
      [6, 14.2, 6.6, hexOut(10), 12, 100],
      [8, 18, 8.1, hexOut(13), 12, 100],
      [10, 22.3, 9.2, hexOut(15), 12, 130],
      [12, 26.6, 11.5, hexOut(16), 20, 140],
      [14, 30.5, 12.8, hexOut(18), 25, 150],
      [16, 35, 14.4, hexOut(21), 25, 150],
    ]),
  },
  {
    id: 'din7985',
    group: 'screw',
    standard: 'DIN 7985',
    shape: 'button',
    tip: 'flat',
    thread: 'full',
    materials: ['4.8 zn', 'A2', 'A4'],
    sources: [FASTEN + 'din_7985'],
    sizes: metric([
      [3, 6, 2.4, cross(1), 4, 30],
      [4, 8, 3.1, cross(2), 5, 40],
      [5, 10, 3.8, cross(2), 6, 50],
      [6, 12, 4.6, cross(3), 10, 50],
      [8, 16, 6, cross(4), 10, 60],
      [10, 20, 7.5, cross(4), 12, 60],
    ]),
  },
  {
    id: 'din965',
    group: 'screw',
    standard: 'DIN 965',
    shape: 'countersunk',
    tip: 'flat',
    thread: 'full',
    materials: ['4.8 zn', 'A2', 'A4'],
    sources: [FASTEN + 'din_965'],
    sizes: metric([
      [3, 5.6, 1.65, cross(1), 4, 30],
      [4, 7.5, 2.2, cross(2), 5, 40],
      [5, 9.2, 2.5, cross(2), 6, 50],
      [6, 11, 3, cross(3), 8, 60],
      [8, 14.5, 4, cross(4), 10, 60],
      [10, 18, 5, cross(4), 12, 60],
    ]),
  },
  {
    id: 'din913',
    group: 'screw',
    standard: 'DIN 913',
    shape: 'setScrew',
    tip: 'flat',
    thread: 'full',
    variantLabel: 'tip',
    materials: ['45H', 'A2', 'A4'],
    sources: [FASTEN + 'din_913'],
    sizes: setScrews([
      [3, 1.5, 3, 20], [4, 2, 4, 20], [5, 2.5, 5, 25], [6, 3, 6, 35], [8, 4, 8, 40], [10, 5, 10, 40],
      [12, 6, 16, 40], [16, 8, 20, 40], [20, 10, 20, 50], [24, 12, 25, 60],
    ]),
  },
  {
    id: 'din916',
    group: 'screw',
    standard: 'DIN 916',
    shape: 'setScrew',
    tip: 'cup',
    thread: 'full',
    variantOf: 'din913',
    materials: ['45H', 'A2', 'A4'],
    sources: [FASTEN + 'din_916'],
    sizes: setScrews([
      [3, 1.5, 4, 20], [4, 2, 5, 20], [5, 2.5, 5, 25], [6, 3, 6, 35], [8, 4, 8, 40], [10, 5, 12, 40],
      [12, 6, 16, 40], [16, 8, 20, 40], [20, 10, 25, 50], [24, 12, 30, 60],
    ]),
  },
  {
    id: 'din84',
    group: 'screw',
    standard: 'DIN 84',
    shape: 'cylinder',
    tip: 'flat',
    thread: 'full',
    materials: ['4.8 zn', 'A2', 'A4', 'brass'],
    sources: [FASTEN + 'din_84'],
    sizes: metric([
      [3, 5.5, 2, slot(0.8), 4, 30],
      [4, 7, 2.6, slot(1.2), 5, 45],
      [5, 8.5, 3.3, slot(1.2), 6, 60],
      [6, 10, 3.9, slot(1.6), 8, 60],
      [8, 13, 5, slot(2), 10, 80],
      [10, 16, 6, slot(2.5), 12, 80],
    ]),
  },
  {
    id: 'din963',
    group: 'screw',
    standard: 'DIN 963',
    shape: 'countersunk',
    tip: 'flat',
    thread: 'full',
    materials: ['4.8 zn', 'A2', 'A4', 'brass'],
    sources: [FASTEN + 'din_963'],
    sizes: metric([
      [3, 5.6, 1.65, slot(0.8), 4, 30],
      [4, 7.5, 2.2, slot(1), 5, 40],
      [5, 9.2, 2.5, slot(1.2), 6, 50],
      [6, 11, 3.3, slot(1.6), 8, 50],
      [8, 14.5, 4, slot(2), 10, 55],
      [10, 18, 5, slot(2.5), 12, 60],
      [12, 22, 6, slot(3), 20, 80],
      [16, 29, 8, slot(4), 25, 100],
      [20, 36, 10, slot(5), 30, 100],
    ]),
  },
  {
    id: 'din7984',
    group: 'screw',
    standard: 'DIN 7984',
    shape: 'cylinder',
    tip: 'flat',
    thread: 'metricPartial',
    threadExtra: 6,
    threadGrows: true,
    variantLabel: 'key',
    materials: LOW_HEAD_MATERIALS,
    sources: [FASTEN + 'din_7984'],
    sizes: metric([
      [3, 5.5, 2, hexIn(2), 5, 30],
      [4, 7, 2.8, hexIn(2.5), 6, 40],
      [5, 8.5, 3.5, hexIn(3), 6, 50],
      [6, 10, 4, hexIn(4), 8, 60],
      [8, 13, 5, hexIn(5), 8, 120],
      [10, 16, 6, hexIn(7), 14, 160],
      [12, 18, 7, hexIn(8), 14, 160],
      [14, 21, 8, hexIn(10), 20, 160],
      [16, 24, 9, hexIn(12), 20, 160],
      [18, 27, 10, hexIn(12), 30, 160],
      [20, 30, 11, hexIn(14), 30, 160],
      [22, 33, 12, hexIn(14), 50, 100],
      [24, 36, 13, hexIn(17), 50, 100],
    ]),
  },
  {
    id: 'din6912',
    group: 'screw',
    standard: 'DIN 6912',
    shape: 'cylinder',
    tip: 'flat',
    thread: 'metricPartial',
    threadExtra: 6,
    threadGrows: true,
    pilot: true,
    variantOf: 'din7984',
    materials: LOW_HEAD_MATERIALS,
    sources: [FASTEN + 'din_6912'],
    sizes: metric([
      [4, 7, 2.8, hexIn(3), 10, 50],
      [5, 8.5, 3.5, hexIn(4), 10, 60],
      [6, 10, 4, hexIn(5), 10, 70],
      [8, 13, 5, hexIn(6), 12, 80],
      [10, 16, 6.5, hexIn(8), 16, 90],
      [12, 18, 7.5, hexIn(10), 16, 100],
      [14, 21, 8.5, hexIn(12), 20, 120],
      [16, 24, 10, hexIn(14), 20, 140],
      [18, 27, 11, hexIn(14), 25, 150],
      [20, 30, 12, hexIn(17), 30, 180],
      [22, 33, 13, hexIn(17), 40, 200],
      [24, 36, 14, hexIn(19), 60, 200],
      [27, 40, 16, hexIn(19), 70, 200],
      [30, 45, 17.5, hexIn(22), 70, 200],
    ]),
  },
];

const NUT = { group: 'nut', tip: 'flat', thread: 'full' } as const;
const WASHER = { group: 'wash', tip: 'flat', thread: 'full' } as const;

const nutsAndWashers: TypeDef[] = [
  {
    ...NUT,
    id: 'din6923',
    standard: 'DIN 6923',
    shape: 'flangeNut',
    materials: ['8 zn', '10', 'A2', 'A4'],
    sources: [FASTEN + 'din_6923'],
    sizes: (
      [
        [5, 8, 5, 11.8], [6, 10, 6, 14.2], [8, 13, 8, 17.9], [10, 15, 10, 21.8],
        [12, 18, 12, 26], [14, 21, 14, 29.9], [16, 24, 16, 34.5], [20, 30, 20, 42.8],
      ] as const
    ).flatMap(([d, key, height, flange]) => nuts([[d, key, height]]).map((s) => ({ ...s, flange }))),
  },
  {
    ...NUT,
    id: 'din1587',
    standard: 'DIN 1587',
    shape: 'capNut',
    materials: ['6 zn', 'A2', 'A4'],
    sources: [FASTEN + 'din_1587', FREECAD],
    // Row: d, key, height, height of the hexagon, diameter of the cap.
    sizes: (
      [
        [4, 7, 8, 3.2, 6.5], [5, 8, 10, 4, 7.5], [6, 10, 12, 5, 9.5], [8, 13, 15, 6.5, 12.5], [10, 16, 18, 8, 15],
        [12, 18, 22, 10, 17], [14, 21, 25, 11, 20], [16, 24, 28, 13, 23], [18, 27, 32, 15, 26], [20, 30, 34, 16, 28],
        [22, 34, 39, 18, 33], [24, 36, 42, 19, 34],
      ] as const
    ).flatMap(([d, key, height, hex, width]) => nuts([[d, key, height]]).map((s) => ({ ...s, body: { height: hex, width } }))),
  },
  {
    ...NUT,
    id: 'din315',
    standard: 'DIN 315',
    shape: 'wingNut',
    materials: ['zn', 'A2', 'A4'],
    sources: [FREECAD],
    // Row: d, width, height, height and diameter of the middle.
    sizes: (
      [
        [4, 19, 9.5, 3.9, 7], [5, 25, 12, 5.25, 9.5], [6, 31.5, 16, 6.5, 11.5], [8, 37.5, 19, 8.25, 14.5], [10, 49.5, 24, 10, 18.5],
        [12, 63.5, 27.25, 12, 21.5], [16, 71.5, 36.25, 14.5, 27.5], [20, 88, 45.25, 18.5, 33.5], [24, 108, 55, 22.5, 42.5],
      ] as const
    ).map(([d, head, height, hub, width]): SizeDef => ({
      d, head, height, drives: [], lengths: [], pitch: PITCH[d], finePitches: FINE[d] ?? [], body: { height: hub, width },
    })),
  },
  {
    ...NUT,
    id: 'din6334',
    standard: 'DIN 6334',
    shape: 'nut',
    materials: ['10 zn', 'zn', 'A2', 'A4'],
    sources: [FASTEN + 'din_6334'],
    sizes: nuts([
      [6, 10, 18], [8, 13, 24], [10, 17, 30], [12, 19, 36], [14, 22, 42], [16, 24, 48],
      [18, 27, 54], [20, 30, 60], [22, 32, 66], [24, 36, 72], [30, 46, 90],
    ]),
  },
  {
    ...NUT,
    id: 'din557',
    standard: 'DIN 557',
    shape: 'squareNut',
    materials: ['zn', 'A2', 'A4'],
    sources: [FASTEN + 'din_557', FREECAD],
    sizes: nuts([[5, 8, 4], [6, 10, 5], [8, 13, 6.5], [10, 17, 8], [12, 19, 10], [16, 24, 13]]),
  },
  {
    ...WASHER,
    id: 'din127',
    standard: 'DIN 127',
    shape: 'springWasher',
    materials: ['white zn', 'A2', 'A4'],
    sources: [FASTEN + 'din_127'],
    sizes: washers([
      [3, 3.1, 6.2, 0.8], [4, 4.1, 7.6, 0.9], [5, 5.1, 9.2, 1.2], [6, 6.1, 11.8, 1.6], [8, 8.1, 14.8, 2],
      [10, 10.2, 18.1, 2.2], [12, 12.2, 21.1, 2.5], [14, 14.2, 24.1, 3], [16, 16.2, 27.4, 3.5], [18, 18.2, 29.4, 3.5],
      [20, 20.2, 33.6, 4], [22, 22.5, 35.9, 4], [24, 24.5, 40, 5], [27, 27.5, 43, 5], [30, 30.5, 48.2, 6],
    ]),
  },
  {
    ...WASHER,
    id: 'din6798',
    standard: 'DIN 6798',
    shape: 'toothWasher',
    materials: ['white zn', 'A2', 'A4'],
    sources: [FASTEN + 'din_6798'],
    sizes: washers([
      [3, 3.2, 6, 0.4], [4, 4.3, 8, 0.5], [5, 5.3, 10, 0.6], [6, 6.4, 11, 0.7], [8, 8.4, 15, 0.8],
      [10, 10.5, 18, 0.9], [12, 13, 20.5, 1], [14, 15, 24, 1], [16, 17, 26, 1.2], [18, 19, 30, 1.4],
      [20, 21, 33, 1.4], [22, 23, 36, 1.5], [24, 25, 38, 1.5], [27, 28, 44, 1.6], [30, 31, 48, 1.6],
    ]),
  },
  {
    ...WASHER,
    id: 'din440',
    standard: 'DIN 440',
    shape: 'washer',
    materials: ['white zn', 'A2', 'A4'],
    sources: [FASTEN + 'din_440'],
    sizes: washers([
      [5, 5.5, 18, 2], [6, 6.6, 22, 2], [8, 9, 28, 3], [10, 11, 34, 3], [12, 13.5, 44, 4], [14, 15.5, 50, 4],
      [16, 17.5, 56, 5], [20, 22, 72, 6], [22, 24, 80, 6], [24, 26, 85, 6], [27, 30, 98, 6], [30, 33, 105, 6],
    ]),
  },
];

const PLUG = { group: 'plug', standard: '', tip: 'flat', thread: 'full' } as const;
const noHead = (d: number) => ({ d, head: d, height: 0, drives: [] });

/** Lengths with the hole depth and the largest thickness of the part: [length, hole, thickness]. */
const throughAnchors = (rows: [d: number, drill: number, lengths: [number, number, number][]][]): SizeDef[] =>
  rows.map(([d, drill, list]) => ({
    ...noHead(d),
    drill,
    lengths: list.map(([l]) => l),
    depth: Object.fromEntries(list.map(([l, depth]) => [l, depth])),
    use: Object.fromEntries(list.map(([l, , thick]) => [l, `max:${thick}`])),
  }));

const plugs: TypeDef[] = [
  {
    ...PLUG,
    id: 'plug',
    shape: 'plug',
    useKind: 'screw',
    materials: ['nylon'],
    sources: [FISCHER + 'standard-fixings/plastic-fixings/duopower', FISCHER + 'standard-fixings/plastic-fixings/expansion-plug-sx-plus'],
    sizes: (
      [
        [4, '2-3', { 20: 30 }],
        [5, '3-4', { 25: 35 }],
        [6, '4-5', { 30: 40, 50: 60 }],
        [8, '4.5-6', { 40: 50, 65: 75 }],
        [10, '6-8', { 50: 70, 80: 100 }],
        [12, '8-10', { 60: 90 }],
        [14, '10-12', { 70: 90 }],
      ] as [number, string, Record<number, number>][]
    ).map(([d, use, depth]) => ({ ...noHead(d), drill: d, use, depth, lengths: Object.keys(depth).map(Number) })),
  },
  {
    ...PLUG,
    id: 'nailplug',
    shape: 'framePlug',
    useKind: 'thickness',
    materials: ['nylon'],
    sources: ['https://www.fischer.co.uk/en-gb/products/frame-fixings/hammerfix-n/hammerfix-n-s'],
    sizes: throughAnchors([
      [5, 5, [[30, 45, 5], [40, 55, 15], [50, 65, 25]]],
      [6, 6, [[40, 55, 10], [60, 75, 30], [80, 95, 50]]],
      [8, 8, [[60, 75, 20], [80, 95, 40], [100, 115, 60], [120, 135, 80]]],
      [10, 10, [[100, 115, 50], [135, 150, 85], [160, 175, 110]]],
    ]),
  },
  {
    ...PLUG,
    id: 'frameplug',
    shape: 'framePlug',
    useKind: 'thickness',
    materials: ['nylon'],
    sources: [FISCHER + 'frame-fixings/frame-fixing-sxr/frame-fixing-sxr-with-hexagon-head'],
    sizes: throughAnchors([
      [10, 10, [
        [52, 62, 2], [60, 70, 10], [80, 90, 30], [100, 110, 50], [120, 130, 70], [140, 150, 90],
        [160, 170, 110], [180, 190, 130], [200, 210, 150], [230, 240, 180], [260, 270, 210],
      ]],
    ]),
  },
  {
    ...PLUG,
    id: 'cavity',
    shape: 'cavity',
    prefix: 'M',
    useKind: 'panel',
    materials: ['white zn'],
    sources: [FISCHER + 'cavity-fixings/board-fixing/metal-cavity-fixing-hm'],
    sizes: [
      { ...noHead(4), drill: 8, lengths: [32, 45, 60], depth: { 32: 40, 45: 52, 60: 65 }, use: { 32: '3-13', 45: '16-23', 60: '31-40' } },
      { ...noHead(5), drill: 10, lengths: [37, 52], depth: { 37: 45, 52: 58 }, use: { 37: '6-15', 52: '7-21' } },
    ],
  },
  {
    ...PLUG,
    id: 'boltanchor',
    shape: 'boltAnchor',
    prefix: 'M',
    useKind: 'thickness',
    materials: ['white zn', 'A4'],
    sources: [FISCHER + 'steel-fixings/bolt-anchor/bolt-anchor-fbn-ii/bolt-anchor-fbn-ii'],
    sizes: throughAnchors([
      [6, 6, [[50, 45, 5], [55, 50, 10], [75, 70, 30]]],
      [8, 8, [[65, 61, 5], [70, 66, 10], [80, 76, 20], [90, 86, 30], [110, 106, 50], [130, 126, 70], [160, 156, 100]]],
      [10, 10, [[83, 78, 10], [93, 88, 20], [103, 98, 30], [123, 118, 50], [143, 138, 70], [173, 168, 100], [213, 208, 140], [233, 228, 160]]],
      [12, 12, [
        [104, 95, 10], [114, 105, 20], [124, 115, 30], [144, 135, 50], [174, 165, 80], [194, 185, 100], [214, 205, 120], [234, 225, 140], [254, 245, 160],
      ]],
      [16, 16, [[143, 129, 25], [168, 154, 50], [198, 184, 80], [218, 204, 100], [258, 244, 140], [278, 264, 160]]],
      [20, 20, [[187, 165, 30], [217, 195, 60], [237, 215, 80], [277, 255, 120]]],
    ]),
  },
  {
    ...PLUG,
    id: 'dropin',
    shape: 'dropIn',
    prefix: 'M',
    materials: ['white zn', 'A4'],
    sources: [FISCHER + 'steel-fixings/hammerset-anchor/hammerset-anchor-ea-ii/hammerset-anchor-ea-ii'],
    sizes: (
      [
        [6, 8, [25, 30]], [8, 10, [25, 30, 40]], [10, 12, [25, 30, 40]], [12, 15, [25, 50]], [16, 20, [65]], [20, 25, [80]],
      ] as [number, number, number[]][]
    ).map(([d, drill, lengths]) => ({ ...noHead(d), drill, lengths })),
  },
];

const PIN = { group: 'pin', tip: 'flat', thread: 'full' } as const;

/** Row: d, free diameter, thickness, groove, height of the lug, width of the ring. */
const rings = (rows: [number, number, number, number, number, number][]): SizeDef[] =>
  rows.map(([d, head, height, groove, ear, width]) => ({ d, head, height, groove, ring: { ear, width }, drives: [], lengths: [] }));

const PIN_LENGTHS = [4, 5, 6, 8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 45, 50, 55, 60, 70, 80, 90, 100, 120, 140, 160, 180, 200];
const SPRING_LENGTHS = [
  4, 5, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 36, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100, 120, 140, 160, 180,
];
const SPLIT_LENGTHS = [6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 32, 36, 40, 45, 50, 56, 63, 71, 80, 90, 100, 112, 125, 140, 160, 180, 200, 224];
const between = (series: number[], from: number, to: number) => series.filter((l) => l >= from && l <= to);

const pins: TypeDef[] = [
  {
    ...PIN,
    id: 'din471',
    standard: 'DIN 471',
    shape: 'ringShaft',
    materials: ['steel', 'A2'],
    sources: [FASTEN + 'din_471'],
    sizes: rings([
      [3, 2.7, 0.4, 2.8, 1.9, 0.8], [4, 3.7, 0.4, 3.8, 2.2, 0.9], [5, 4.7, 0.6, 4.8, 2.5, 1.1], [6, 5.6, 0.7, 5.7, 2.7, 1.3],
      [7, 6.5, 0.8, 6.7, 3.1, 1.4], [8, 7.4, 0.8, 7.6, 3.2, 1.5], [9, 8.4, 1, 8.6, 3.3, 1.7], [10, 9.3, 1, 9.6, 3.3, 1.8],
      [11, 10.2, 1, 10.5, 3.3, 1.8], [12, 11, 1, 11.5, 3.3, 1.8], [13, 11.9, 1, 12.4, 3.4, 2], [14, 12.9, 1, 13.4, 3.5, 2.1],
      [15, 13.8, 1, 14.3, 3.6, 2.2], [16, 14.7, 1, 15.2, 3.7, 2.2], [17, 15.7, 1, 16.2, 3.8, 2.3], [18, 16.5, 1.2, 17, 3.9, 2.4],
      [19, 17.5, 1.2, 18, 3.9, 2.5], [20, 18.5, 1.2, 19, 4, 2.6], [22, 20.5, 1.2, 21, 4.2, 2.8], [24, 22.2, 1.2, 22.9, 4.4, 3],
      [25, 23.2, 1.2, 23.9, 4.4, 3], [26, 24.2, 1.2, 24.9, 4.5, 3.1], [28, 25.9, 1.5, 26.6, 4.7, 3.2], [30, 27.9, 1.5, 28.6, 5, 3.5],
      [32, 29.6, 1.5, 30.3, 5.2, 3.6], [35, 32.2, 1.5, 33, 5.6, 3.9], [38, 35.2, 1.75, 36, 5.8, 4.2], [40, 36.5, 1.75, 37.5, 6, 4.4],
      [42, 38.5, 1.75, 39.5, 6.2, 4.5], [45, 41.5, 1.75, 42.5, 6.7, 4.7], [48, 44.5, 1.75, 45.5, 6.9, 5], [50, 45.8, 2, 47, 6.9, 5.1],
    ]),
  },
  {
    ...PIN,
    id: 'din472',
    standard: 'DIN 472',
    shape: 'ringBore',
    materials: ['steel', 'A2'],
    sources: [FASTEN + 'din_472'],
    sizes: rings([
      [8, 8.7, 0.8, 8.4, 2.4, 1.1], [9, 9.8, 0.8, 9.4, 2.5, 1.3], [10, 10.8, 1, 10.4, 3.2, 1.4], [11, 11.8, 1, 11.4, 3.3, 1.5],
      [12, 13, 1, 12.5, 3.4, 1.7], [13, 14.1, 1, 13.6, 3.6, 1.8], [14, 15.1, 1, 14.6, 3.7, 1.9], [15, 16.2, 1, 15.7, 3.7, 2],
      [16, 17.3, 1, 16.8, 3.8, 2], [17, 18.3, 1, 17.8, 3.9, 2.1], [18, 19.5, 1, 19, 4.1, 2.2], [19, 20.5, 1, 20, 4.1, 2.2],
      [20, 21.5, 1, 21, 4.2, 2.3], [21, 22.5, 1, 22, 4.2, 2.4], [22, 23.5, 1, 23, 4.2, 2.5], [24, 25.9, 1.2, 25.2, 4.4, 2.6],
      [25, 26.9, 1.2, 26.2, 4.5, 2.7], [26, 27.9, 1.2, 27.2, 4.7, 2.8], [28, 30.1, 1.2, 29.4, 4.8, 2.9], [30, 32.1, 1.2, 31.4, 4.8, 3],
      [32, 34.4, 1.2, 33.7, 5.4, 3.2], [35, 37.8, 1.5, 37, 5.4, 3.4], [37, 39.8, 1.5, 39, 5.5, 3.7], [38, 40.8, 1.5, 40, 5.5, 3.7],
      [40, 43.5, 1.75, 42.5, 5.8, 3.9], [42, 45.5, 1.75, 44.5, 5.9, 4.1], [45, 48.5, 1.75, 47.5, 6.2, 4.3], [47, 50.5, 1.75, 49.5, 6.4, 4.4],
      [50, 54.2, 2, 53, 6.5, 4.6], [52, 56.2, 2, 55, 6.7, 4.7],
    ]),
  },
  {
    ...PIN,
    id: 'din94',
    standard: 'DIN 94',
    shape: 'splitPin',
    materials: ['white zn', 'A2', 'A4'],
    sources: [FASTEN + 'din_94'],
    // Row: hole, width and height of the eye, wire, shortest and longest length.
    sizes: (
      [
        [1, 1.8, 3, 0.9, 6, 20], [1.6, 2.8, 3.2, 1.4, 8, 32], [2, 3.6, 4, 1.8, 10, 40], [2.5, 4.6, 5, 2.3, 12, 50], [3.2, 5.8, 6.4, 2.9, 14, 80],
        [4, 7.4, 8, 3.7, 18, 125], [5, 9.2, 10, 4.6, 20, 125], [6.3, 11.8, 12.6, 5.9, 28, 140], [8, 15, 16, 7.5, 36, 160], [10, 19, 20, 9.5, 45, 224],
      ] as const
    ).map(([d, head, height, wire, from, to]): SizeDef => ({ d, head, height, wire, drives: [], lengths: between(SPLIT_LENGTHS, from, to) })),
  },
  {
    ...PIN,
    id: 'din7',
    standard: 'DIN 7',
    shape: 'pin',
    materials: ['steel', 'A1', 'A4'],
    sources: [FASTEN + 'din_7'],
    sizes: (
      [
        [2, 4, 20], [2.5, 4, 24], [3, 4, 32], [4, 5, 40], [5, 5, 50], [6, 6, 60], [8, 8, 80], [10, 10, 90], [12, 10, 120],
        [14, 14, 160], [16, 16, 180], [20, 20, 200],
      ] as const
    ).map(([d, from, to]): SizeDef => ({ ...noHead(d), lengths: between(PIN_LENGTHS, from, to) })),
  },
  {
    ...PIN,
    id: 'din1481',
    standard: 'DIN 1481',
    shape: 'springPin',
    materials: ['steel', 'A2'],
    sources: [FASTEN + 'din_1481'],
    // Row: hole, wall, shortest and longest length.
    sizes: (
      [
        [2, 0.4, 4, 30], [2.5, 0.5, 4, 30], [3, 0.6, 4, 40], [4, 0.8, 4, 50], [5, 1, 5, 80], [6, 1.2, 10, 100], [8, 1.5, 10, 120],
        [10, 2, 10, 160], [12, 2.5, 10, 180],
      ] as const
    ).map(([d, wall, from, to]): SizeDef => ({ ...noHead(d), wall, lengths: between(SPRING_LENGTHS, from, to) })),
  },
];

const LIFT = { group: 'lift', tip: 'flat', thread: 'full' } as const;
const ELESA = 'https://www.elesa.com/siteassets/PDF/PDF_US/DIN%20580.pdf';

/** The same rings for the bolt and the nut: [outer, inner, thickness, base, height]. */
const EYES: Record<number, [number, number, number, number, number]> = {
  6: [36, 20, 8, 20, 36], 8: [36, 20, 8, 20, 36], 10: [45, 25, 10, 25, 45], 12: [54, 30, 12, 30, 53], 14: [63, 35, 14, 35, 62], 16: [63, 35, 14, 35, 62],
  18: [72, 40, 16, 40, 71], 20: [72, 40, 16, 40, 71], 22: [90, 50, 20, 50, 90], 24: [90, 50, 20, 50, 90], 27: [108, 60, 24, 65, 109], 30: [108, 60, 24, 65, 109],
};
/** Row: d, height of the base and, for the bolt, length of the thread. */
const eyes = (rows: [number, number, number?][]): SizeDef[] =>
  rows.map(([d, base, thread]) => {
    const [outer, inner, thick, collar, height] = EYES[d]!;
    return {
      d, head: outer, height: height + (thread ?? 0), drives: [], lengths: [], pitch: PITCH[d], finePitches: FINE[d] ?? [],
      eye: { outer, inner, thick, collar, base, ...(thread === undefined ? {} : { thread }) },
    };
  });

const lifting: TypeDef[] = [
  {
    ...LIFT,
    id: 'din580',
    standard: 'DIN 580',
    shape: 'eyeBolt',
    materials: ['C15 zn', 'A2', 'A4'],
    sources: [FASTEN + 'din_580', ELESA],
    sizes: eyes([
      [6, 6, 13], [8, 6, 13], [10, 8, 17], [12, 10, 20.5], [14, 12, 27], [16, 12, 27], [18, 14, 30], [20, 14, 30],
      [22, 18, 36], [24, 18, 36], [27, 22, 45], [30, 22, 45],
    ]),
  },
  {
    ...LIFT,
    id: 'din582',
    standard: 'DIN 582',
    shape: 'eyeNut',
    materials: ['C15 zn', 'A2', 'A4'],
    sources: [FASTEN + 'din_582'],
    sizes: eyes([
      [6, 8.5], [8, 8.5], [10, 10], [12, 11], [14, 13], [16, 13], [18, 16], [20, 16], [22, 20], [24, 20], [27, 25], [30, 25],
    ]),
  },
  {
    ...LIFT,
    id: 'din444',
    standard: 'DIN 444',
    shape: 'eyeShank',
    thread: 'metricPartial',
    threadExtra: 6,
    threadGrows: true,
    materials: ['4.6', '8.8', 'A2', 'A4'],
    sources: [FASTEN + 'din_444', BOELLHOFF + 'DIN_444_Stahl_4.6___en.pdf'],
    // Row: d, eye, outer diameter, thickness, shortest and longest length.
    sizes: (
      [
        [5, 5, 12, 6, 30, 80], [6, 6, 14, 7, 35, 90], [8, 8, 18, 9, 40, 140], [10, 10, 20, 12, 45, 150],
        [12, 12, 25, 14, 55, 260], [16, 16, 32, 17, 70, 260], [20, 18, 40, 22, 100, 260], [24, 22, 45, 25, 100, 260],
      ] as const
    ).flatMap(([d, inner, outer, thick, from, to]) =>
      metric([[d, outer, 0, [], from, to]]).map((s) => ({ ...s, eye: { outer, inner, thick, collar: d, base: 0 } })),
    ),
  },
  {
    ...LIFT,
    id: 'din741',
    standard: 'DIN 741',
    shape: 'ropeClip',
    prefix: 'Ø',
    materials: ['zn', 'A4'],
    sources: [FASTEN + 'din_741'],
    // Row: rope, thread, height, distance between the legs, width and thickness of the saddle.
    sizes: (
      [
        [3, 4, 20, 12, 21, 10], [5, 5, 24, 13, 23, 10], [6.5, 5, 28, 15, 26, 11], [8, 6, 34, 19, 30, 15], [10, 8, 42, 22, 34, 17],
        [11, 8, 44, 22, 36, 18], [13, 10, 55, 30, 42, 21], [14, 10, 57, 30, 44, 22], [16, 12, 63, 33, 50, 26], [19, 12, 75, 38, 54, 30],
        [22, 14, 85, 44, 61, 34], [26, 14, 95, 45, 65, 37], [30, 16, 110, 50, 74, 43], [34, 16, 120, 55, 80, 50], [40, 16, 140, 60, 88, 55],
      ] as const
    ).map(([d, thread, height, spacing, width, depth]): SizeDef => ({
      d, head: width, height, drives: [], lengths: [], clip: { thread, spacing, width, depth },
    })),
  },
];

/** The other types, in the same order as the groups. */
export const MORE: TypeDef[] = [...screws, ...nutsAndWashers, ...plugs, ...pins, ...lifting];
