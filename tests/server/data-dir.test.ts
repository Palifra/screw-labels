import { join } from 'node:path';
import { expect, test } from 'vitest';
import { dataDir } from '../../src/server/data-dir.ts';

test('on Windows the data is in LOCALAPPDATA', () => {
  expect(dataDir({ LOCALAPPDATA: 'C:/data' }, '/home/ana')).toBe(join('C:/data', 'ScrewLabels'));
});

test('on Linux the data is with the user, not in the program folder', () => {
  expect(dataDir({}, '/home/ana')).toBe(join('/home/ana', '.local', 'share', 'screw-labels'));
  expect(dataDir({ XDG_DATA_HOME: '/data' }, '/home/ana')).toBe(join('/data', 'screw-labels'));
});

test('another folder can be named', () => {
  expect(dataDir({ SCREW_LABELS_DATA: '/data', LOCALAPPDATA: 'C:/x' })).toBe('/data');
});
