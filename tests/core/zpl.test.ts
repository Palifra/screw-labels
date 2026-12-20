import { expect, test } from 'vitest';
import { DOTS_PER_MM, dotsFor, fromRgba } from '../../src/core/bitmap.ts';
import { buildZpl } from '../../src/core/zpl.ts';

const gray = (values: number[], alpha = 255) => new Uint8ClampedArray(values.flatMap((v) => [v, v, v, alpha]));

test('size in dots', () => {
  expect(DOTS_PER_MM).toEqual({ 203: 8, 300: 11.811 });
  expect(dotsFor('50x25', 203)).toEqual({ width: 400, height: 200 });
  expect(dotsFor('50x30', 203)).toEqual({ width: 400, height: 240 });
  expect(dotsFor('50x50', 300)).toEqual({ width: 591, height: 591 });
});

test('bits are packed row by row', () => {
  expect([...fromRgba(gray([0, 255, 0, 255, 255, 255, 255, 255, 0]), 9, 1).data]).toEqual([0xa0, 0x80]);
  expect([...fromRgba(gray([0, 255, 255, 0]), 2, 2).data]).toEqual([0x80, 0x40]);
});

test('the threshold is in the middle, transparent is white', () => {
  expect([...fromRgba(gray([127, 128]), 2, 1).data]).toEqual([0x80]);
  expect([...fromRgba(gray([0, 0], 0), 2, 1).data]).toEqual([0]);
});

const bitmap = { width: 9, height: 2, data: new Uint8Array([0xa0, 0x80, 0, 0]) };

test('ZPL', () => {
  expect(buildZpl(bitmap, { qty: 3 })).toBe(
    '^XA^MNY^MTT^PON^LH0,0^PW9^LL2^LS0^LT0^FO0,0^GFA,4,4,2,A0800000^FS^PQ3^XZ',
  );
});

test('shift: right and down are positive', () => {
  expect(buildZpl(bitmap, { qty: 1, shiftX: 8, shiftY: -4 })).toContain('^LS-8^LT-4');
});

test.each([0, 51, 1.5, Number.NaN])('refuses the quantity %d', (qty) => {
  expect(() => buildZpl(bitmap, { qty })).toThrow('from 1 to 50');
});

test('refuses an image of the wrong length', () => {
  expect(() => buildZpl({ width: 16, height: 2, data: new Uint8Array(3) }, { qty: 1 })).toThrow('Bad image');
});
