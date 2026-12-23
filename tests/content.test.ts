import { describe, expect, it } from 'vitest';
import { DICT } from '../src/content/i18n';
import { FINISHES, FINISH_ORDER } from '../src/theme/finishes';

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

describe('copy', () => {
  it('exists in both languages', () => {
    expect(Object.keys(DICT.en.text).sort()).toEqual(Object.keys(DICT.tr.text).sort());
    expect(DICT.en.layers.map((l) => l.id)).toEqual(DICT.tr.layers.map((l) => l.id));
    expect(DICT.en.specs.length).toBe(DICT.tr.specs.length);
    expect(Object.keys(DICT.en.sections)).toEqual(Object.keys(DICT.tr.sections));
  });
});

describe.each(FINISH_ORDER)('finish %s', (id) => {
  it.each(Object.entries(FINISHES[id].tones))('text is readable on the %s page', (_tone, { bg, ink }) => {
    expect(contrast(bg, ink)).toBeGreaterThanOrEqual(4.5);
  });
});
