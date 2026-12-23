/**
 * The demo tune, written for this project. Sixteenth-note grid, four bars,
 * in hicaz on D, so the augmented second gives away where TINI is from.
 */
export interface SongNote {
  step: number;
  midi: number;
  length: number;
  velocity: number;
}

export const BPM = 108;
export const STEPS = 64;

const D = 62, Eb = 63, Fs = 66, G = 67, A = 69, Bb = 70, C = 72, C4 = 60;

const line: [step: number, midi: number, length: number, velocity?: number][] = [
  [0, D, 2, 0.9], [3, D, 1], [4, Eb, 2], [6, Fs, 3, 0.9], [10, G, 2], [12, Fs, 2], [14, Eb, 2],
  [16, A, 3, 0.95], [19, G, 1], [20, Fs, 2], [22, G, 3], [26, Fs, 1], [27, Eb, 1], [28, D, 4, 0.85],
  [32, A, 2, 0.9], [35, A, 1], [36, Bb, 2], [38, A, 2], [40, C, 3, 0.95], [44, Bb, 2], [46, A, 2],
  [48, G, 2, 0.9], [50, A, 1], [51, G, 1], [52, Fs, 2], [54, Eb, 2], [56, C4, 1], [57, Eb, 1], [58, D, 5, 0.95],
];
export const MELODY: SongNote[] = line.map(([step, midi, length, velocity = 0.72]) => ({ step, midi, length, velocity }));

/** Root notes, one per half bar. */
const roots = [38, 38, 43, 38, 45, 43, 36, 38];
export const BASS: SongNote[] = roots.flatMap((midi, i) => [
  { step: i * 8, midi, length: 2, velocity: 0.9 },
  { step: i * 8 + 3, midi, length: 1, velocity: 0.55 },
  { step: i * 8 + 6, midi: midi + 7, length: 1, velocity: 0.6 },
]);

/** Düyek, the usul: düm tek tek düm tek. */
export const DUM = Array.from({ length: 4 }, (_, b) => [b * 16, b * 16 + 8]).flat();
export const TEK = Array.from({ length: 4 }, (_, b) => [b * 16 + 2, b * 16 + 6, b * 16 + 12]).flat();
