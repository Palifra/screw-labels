import { expect, test } from 'vitest';
import { LABEL_SIZES } from '../../src/core/label.ts';
import type { LabelSize } from '../../src/core/label.ts';
import { renderTestLabel } from '../../src/core/test-label.ts';

test.each(Object.keys(LABEL_SIZES) as LabelSize[])('test label %s: a frame 1 mm from the edge and a ruler of 40 mm', (size) => {
  const { w, h } = LABEL_SIZES[size];
  const l = renderTestLabel(size);
  expect([l.w, l.h]).toEqual([w, h]);
  expect(l.svg).toContain(`<rect x="1" y="1" width="${w - 2}" height="${h - 2}"`);
  const ticks = [...l.svg.matchAll(/data-mm="(\d+)" d="M([\d.]+) /g)].map((m) => [Number(m[1]), Number(m[2])]);
  expect(ticks).toHaveLength(41);
  expect(ticks.at(-1)![1]! - ticks[0]![1]!).toBe(40);
  expect(l.texts.map((t) => t.text)).toContain(LABEL_SIZES[size].name);
  for (const t of l.texts) expect(t.y).toBeLessThanOrEqual(h - 1);
});
