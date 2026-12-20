import type { DriveSpec, SizeDef } from './types.ts';

// Sources and a short way to write the rows of the catalogue.

export const FASTEN = 'https://fasten.it/en/norms/norm/';
export const BOELLHOFF = 'https://eshop-hu.boellhoff.com/out/media/pdf/';
export const SPAX =
  'https://cdn.prod.website-files.com/665e6604a53fb3b0bf2159b3/67d2e63249802cd631d56a10_SPAX_Professional_Catalogue_2025_-_without_prices_English-compressed.pdf';

export const PITCH: Record<number, number> = {
  3: 0.5, 4: 0.7, 5: 0.8, 6: 1, 8: 1.25, 10: 1.5, 12: 1.75, 14: 2, 16: 2, 18: 2.5, 20: 2.5, 22: 2.5, 24: 3, 27: 3, 30: 3.5,
};
export const FINE: Record<number, number[]> = {
  8: [1], 10: [1, 1.25], 12: [1.25, 1.5], 14: [1.5], 16: [1.5], 18: [1.5, 2], 20: [1.5, 2], 22: [1.5, 2], 24: [2], 27: [2], 30: [2],
};

export const METRIC_LENGTHS = [
  3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 180, 200,
  220, 240, 260, 280, 300,
];
export const SHEET_LENGTHS = [6.5, 9.5, 13, 16, 19, 22, 25, 32, 38, 45, 50];

export const range = (series: number[], from: number, to: number) => series.filter((l) => l >= from && l <= to);
export const hexIn = (value: number): DriveSpec[] => [{ kind: 'hexIn', value }];
export const hexOut = (value: number): DriveSpec[] => [{ kind: 'hexOut', value }];

/** Row: d, head, height, drive, shortest and longest length. */
export const metric = (rows: [number, number, number, DriveSpec[], number, number][], skip: number[] = []): SizeDef[] =>
  rows.map(([d, head, height, drives, from, to]) => ({
    d,
    head,
    height,
    drives,
    pitch: PITCH[d],
    finePitches: FINE[d] ?? [],
    lengths: range(METRIC_LENGTHS, from, to).filter((l) => !skip.includes(l)),
  }));

export const HEX_MATERIALS = ['8.8 zn', '8.8 bk', '10.9', 'A2', 'A4'];
/** Key and height of the hex head, the same for DIN 933 and DIN 931. */
export const HEX_HEADS: Record<number, [number, number]> = {
  3: [5.5, 2], 4: [7, 2.8], 5: [8, 3.5], 6: [10, 4], 8: [13, 5.3], 10: [17, 6.4], 12: [19, 7.5],
  14: [22, 8.8], 16: [24, 10], 18: [27, 11.5], 20: [30, 12.5], 22: [32, 14], 24: [36, 15], 27: [41, 17], 30: [46, 18.7],
};
/** Row: d, shortest and longest length. */
export const hexHeads = (rows: [number, number, number][]) =>
  metric(
    rows.map(([d, from, to]) => {
      const [key, height] = HEX_HEADS[d]!;
      return [d, key, height, hexOut(key), from, to];
    }),
  );

/** Bit for a cross recess after DIN 7985 and ISO 7045; there is none above M10. */
export const CROSS: Record<number, number> = { 5: 2, 6: 3, 8: 4, 10: 4 };
/** Row: d, head, height, length of the neck, shortest and longest length. */
export const carriage = (rows: [number, number, number, number, number, number][]): SizeDef[] =>
  rows.flatMap(([d, head, height, neck, from, to]) => metric([[d, head, height, [], from, to]]).map((s) => ({ ...s, neck, ...(CROSS[d] ? { cross: CROSS[d] } : {}) })));

export const nuts = (rows: [number, number, number][]): SizeDef[] =>
  rows.map(([d, head, height]) => ({
    d,
    head,
    height,
    drives: hexOut(head),
    pitch: PITCH[d],
    finePitches: FINE[d] ?? [],
    lengths: [],
  }));

export const washers = (rows: [number, number, number, number][]): SizeDef[] =>
  rows.map(([d, hole, head, height]) => ({ d, hole, head, height, drives: [], lengths: [] }));

/** Row: d, head, height, PH, TX, shortest and longest length. */
export const tapping = (rows: [number, number, number, number, number, number, number][]): SizeDef[] =>
  rows.map(([d, head, height, ph, tx, from, to]) => ({
    d,
    head,
    height,
    drives: [
      { kind: 'PH', value: ph },
      { kind: 'TX', value: tx },
    ],
    lengths: range(SHEET_LENGTHS, from, to),
  }));
