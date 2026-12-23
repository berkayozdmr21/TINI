/**
 * Physical layout of the device in scene units (1 unit = 4 cm).
 * The device faces +Z, width runs along X. Everything else derives from here.
 */
export const BODY = { w: 4, h: 2.5, r: 0.44, back: -0.24, seam: 0.055, face: 0.19 };

export const SCREEN = { x: -0.2, y: 0.68, w: 1.24, h: 0.62, r: 0.15 };
export const SPEAKER = { x: -1.37, y: 0.68, r: 0.36 };
export const DIAL = { x: 1.32, y: 0.62, r: 0.41 };
export const KNOBS = [
  { x: 0.69, y: 0.85, r: 0.095 },
  { x: 0.69, y: 0.51, r: 0.095 },
];

export const WHITE = { pitch: 0.452, w: 0.372, h: 0.8, y: -0.62 };
export const BLACK = { r: 0.148, y: 0.02 };

export interface KeySpec {
  midi: number;
  sharp: boolean;
  x: number;
  y: number;
  /** Computer keyboard code that plays this key. */
  code: string;
}

const whiteX = (i: number) => (i - 3.5) * WHITE.pitch;

const CODES_WHITE = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK'];
const CODES_BLACK = ['KeyW', 'KeyE', 'KeyT', 'KeyY', 'KeyU'];
const WHITE_SEMITONES = [0, 2, 4, 5, 7, 9, 11, 12];
/** Index of the white key each sharp sits to the right of. */
const BLACK_AFTER = [0, 1, 3, 4, 5];

export const BASE_MIDI = 60;

export const KEYS: KeySpec[] = [
  ...WHITE_SEMITONES.map((s, i) => ({ midi: BASE_MIDI + s, sharp: false, x: whiteX(i), y: WHITE.y, code: CODES_WHITE[i]! })),
  ...BLACK_AFTER.map((w, i) => ({
    midi: BASE_MIDI + WHITE_SEMITONES[w]! + 1,
    sharp: true,
    x: whiteX(w) + WHITE.pitch / 2,
    y: BLACK.y,
    code: CODES_BLACK[i]!,
  })),
];

export const SOLFEGE = ['do', 're', 'mi', 'fa', 'sol', 'la', 'si', 'do'];

/** Where each layer travels along Z when the device comes apart, back to front. */
export const LAYERS = ['back', 'power', 'board', 'membrane', 'plate', 'caps'] as const;
export type LayerId = (typeof LAYERS)[number];
export const LAYER_SPREAD: Record<LayerId, number> = {
  back: -2.15,
  power: -1.35,
  board: -0.5,
  membrane: 0.35,
  plate: 1.1,
  caps: 2.0,
};
