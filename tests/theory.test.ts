import { describe, expect, it } from 'vitest';
import { dialToHz, midiToFreq, pentatonic } from '../src/audio/theory';

describe('music helpers', () => {
  it('tunes to A4 = 440 Hz', () => {
    expect(midiToFreq(69)).toBe(440);
    expect(midiToFreq(81)).toBeCloseTo(880);
    expect(midiToFreq(60)).toBeCloseTo(261.626, 2);
  });

  it('maps the dial exponentially and clamps it', () => {
    expect(dialToHz(0)).toBe(140);
    expect(dialToHz(1)).toBeCloseTo(15000);
    expect(dialToHz(0.5)).toBeCloseTo(Math.sqrt(140 * 15000));
    expect(dialToHz(-3)).toBe(dialToHz(0));
    expect(dialToHz(9)).toBe(dialToHz(1));
  });

  it('walks up the pentatonic scale without a gap at the octave', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((s) => pentatonic(s))).toEqual([60, 62, 64, 67, 69, 72, 74]);
    expect(pentatonic(-1)).toBe(57);
  });
});
