/** Small, pure music helpers. Covered by tests. */

export const midiToFreq = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Dial position (0..1) to filter cutoff in Hz, spaced the way ears hear it. */
export const dialToHz = (x: number, min = 140, max = 15000) => min * (max / min) ** Math.min(1, Math.max(0, x));

/** Nearest degree of a pentatonic scale, used by things that may only ever sound nice. */
const PENTA = [0, 2, 4, 7, 9];
export const pentatonic = (step: number, root = 60) => root + 12 * Math.floor(step / 5) + PENTA[((step % 5) + 5) % 5]!;
