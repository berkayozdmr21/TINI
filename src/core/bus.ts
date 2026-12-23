import type { FinishId } from '../theme/finishes';

export type NoteSource = 'pointer' | 'keyboard' | 'song' | 'nav' | 'pit' | 'demo';

export interface Events {
  noteon: { midi: number; velocity: number; source: NoteSource };
  noteoff: { midi: number };
  finish: { id: FinishId };
  lang: { lang: 'tr' | 'en' };
  sound: { on: boolean };
  song: { playing: boolean };
  dial: { value: number };
}

type Handler<K extends keyof Events> = (payload: Events[K]) => void;
const handlers: { [K in keyof Events]?: Set<Handler<K>> } = {};

/** Minimal typed event bus. Audio, 3D and UI only ever talk to each other through this. */
export const bus = {
  on<K extends keyof Events>(type: K, fn: Handler<K>) {
    const set = (handlers[type] ??= new Set() as never) as Set<Handler<K>>;
    set.add(fn);
    return () => set.delete(fn);
  },
  emit<K extends keyof Events>(type: K, payload: Events[K]) {
    (handlers[type] as Set<Handler<K>> | undefined)?.forEach((fn) => fn(payload));
  },
};
