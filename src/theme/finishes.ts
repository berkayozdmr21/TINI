export type FinishId = 'vapur' | 'cay' | 'lodos' | 'gazoz';
export type ToneId = 'base' | 'deep' | 'pop';

/** Every coloured part of the device. */
export type Role = 'shell' | 'plate' | 'key' | 'sharp' | 'dial' | 'knob' | 'print' | 'membrane' | 'strap' | 'grille';

export interface Tone {
  bg: string;
  ink: string;
}

export interface Finish {
  id: FinishId;
  tones: Record<ToneId, Tone>;
  parts: Record<Role, string>;
  /** Face and waveform on the device's screen. */
  screen: string;
  dialMetalness: number;
  /** Tint of the soft shadow the device drops on the page. */
  shadow: string;
}

/**
 * Four finishes, four voices. Each finish is a small world: three page tones
 * plus the colours of every part, so the page is always lit by the product.
 */
export const FINISHES: Record<FinishId, Finish> = {
  vapur: {
    id: 'vapur',
    tones: {
      base: { bg: '#a9cbe0', ink: '#0a2240' },
      deep: { bg: '#0c2747', ink: '#d9ebf4' },
      pop: { bg: '#ffc21f', ink: '#10233d' },
    },
    parts: {
      shell: '#cfd9e0',
      plate: '#dde5ea',
      key: '#ffffff',
      sharp: '#12305a',
      dial: '#ffc300',
      knob: '#12305a',
      print: '#12305a',
      membrane: '#ffc93d',
      strap: '#ffc300',
      grille: '#dde5ea',
    },
    screen: '#ffd35c',
    dialMetalness: 0,
    shadow: '#0a2f55',
  },
  cay: {
    id: 'cay',
    tones: {
      base: { bg: '#b5301b', ink: '#ffe8da' },
      deep: { bg: '#4b0e0a', ink: '#ffd2bd' },
      pop: { bg: '#f2b28d', ink: '#4b0e0a' },
    },
    parts: {
      shell: '#86190f',
      plate: '#a02114',
      key: '#ffe9d6',
      sharp: '#4b0e0a',
      dial: '#e3a94f',
      knob: '#e3a94f',
      print: '#ffd9c2',
      membrane: '#ff8a5c',
      strap: '#ffe0c7',
      grille: '#86190f',
    },
    screen: '#ffb489',
    dialMetalness: 0.85,
    shadow: '#3a0705',
  },
  lodos: {
    id: 'lodos',
    tones: {
      base: { bg: '#177a73', ink: '#e2fbf2' },
      deep: { bg: '#05302f', ink: '#bdf0df' },
      pop: { bg: '#ff7f61', ink: '#07302f' },
    },
    parts: {
      shell: '#0f5f5a',
      plate: '#14726b',
      key: '#c9f2e4',
      sharp: '#05302f',
      dial: '#ff7352',
      knob: '#c9f2e4',
      print: '#c9f2e4',
      membrane: '#5ee0c0',
      strap: '#ff7352',
      grille: '#0f5f5a',
    },
    screen: '#8ff5da',
    dialMetalness: 0,
    shadow: '#032624',
  },
  gazoz: {
    id: 'gazoz',
    tones: {
      base: { bg: '#ff9ac4', ink: '#4d0a30' },
      deep: { bg: '#6d0c43', ink: '#ffd6e8' },
      pop: { bg: '#d8f04a', ink: '#3a0726' },
    },
    parts: {
      shell: '#f75c9f',
      plate: '#ff78b3',
      key: '#fff0f7',
      sharp: '#c4186a',
      dial: '#d3ee3c',
      knob: '#c4186a',
      print: '#7d0d49',
      membrane: '#d8f04a',
      strap: '#d3ee3c',
      grille: '#f75c9f',
    },
    screen: '#dcff52',
    dialMetalness: 0,
    shadow: '#7a0d48',
  },
};

export const FINISH_ORDER: FinishId[] = ['vapur', 'cay', 'lodos', 'gazoz'];
