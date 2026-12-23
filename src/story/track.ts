import { DIAL } from '../gl/device/layout';
import { TAU } from '../core/math';
import { REST, type Keyframe, type Pose } from './pose';

export type SectionId = 'giris' | 'fikir' | 'ici' | 'kadran' | 'renkler' | 'cal' | 'parcalar' | 'kunye' | 'son';

/** Scroll position of a point inside a section: 0 when it pins, 1 when it lets go. */
export type At = (id: SectionId, p: number) => number;

/** Explode section, in local progress: opens, walks through six layers, closes. */
export const INSIDE = { open: 0.02, opened: 0.17, closing: 0.9, closed: 1 };
export const insideStep = (p: number) => Math.floor(((p - INSIDE.opened) / (INSIDE.closing - INSIDE.opened)) * 6);

/** Dial section: scroll turns the dial between these two progress values. */
export const DIAL_TURN = { from: 0.08, to: 0.86 };

export const colorStep = (p: number) => Math.min(3, Math.max(0, Math.floor(p * 4)));

/**
 * The whole film as one list of keyframes. Each entry only lists what changes;
 * the rest carries over from the frame before it.
 */
export function buildTrack(at: At, portrait: boolean): Keyframe[] {
  const track: Keyframe[] = [];
  let last: Pose = { ...REST };
  const key = (id: SectionId, p: number, change: Partial<Pose>, ease?: Keyframe['ease']) => {
    last = { ...last, ...change };
    track.push({ at: at(id, p), pose: { ...last }, ease });
  };
  const P = portrait;

  // Opening shot: three-quarter view in front of the wordmark.
  key('giris', 0, P
    ? { x: 0, y: 0.04, rx: -0.5, ry: -0.3, rz: 0.16, s: 0.86, shadow: 0.55, tilt: 1 }
    : { x: 0, y: 0.03, rx: -0.5, ry: -0.36, rz: 0.13, s: 0.5, shadow: 0.55, tilt: 1 });

  // Turned on its edge, to show how thin it is.
  key('fikir', 0, P ? { x: 0.05, y: -0.5, rx: 0.12, ry: -1.12, rz: 0.2, s: 0.8 } : { x: 0.56, y: 0, rx: 0.1, ry: -1.0, rz: 0.22, s: 0.56 });
  key('fikir', 1, P ? { ry: -1.95 + 0.32, rx: -0.08, rz: 0.08 } : { ry: -1.66, rx: -0.06, rz: 0.1 }, 'linear');

  // Laid flat, taken apart, turned while each layer has its say, put back together.
  const lay = P ? { x: 0, y: 0.06, rx: -1.02, ry: 0, s: 0.66 } : { x: 0.17, y: -0.03, rx: -1.0, ry: 0, s: 0.37 };
  key('ici', INSIDE.open, { ...lay, rz: 0.75, explode: 0, tilt: 0.35, float: 0.4, strap: 0, shadow: 0.35 });
  key('ici', INSIDE.opened, { explode: 1, rz: 0.5 }, 'glide');
  key('ici', INSIDE.closing, { rz: -0.62 }, 'linear');
  key('ici', INSIDE.closed, { explode: 0, rz: -0.2 }, 'glide');

  // Macro on the dial. Focus point moves to the dial itself.
  const dial = P ? { x: 0.3, y: 0.0, s: 1.6 } : { x: 0.5, y: 0.14, s: 1.5 };
  // Portrait rolls further round, so the body leaves the lower left corner free for the word.
  const roll = P ? [2.05, 2.36] as const : [1.3, 1.56] as const;
  key('kadran', DIAL_TURN.from, { ...dial, fx: DIAL.x, fy: DIAL.y, rx: -0.62, ry: -0.24, rz: roll[0], tilt: 0.4, ribbon: 0.0, shadow: 0.5, float: 0.3 });
  key('kadran', 0.34, { ribbon: 1 }, 'linear');
  key('kadran', DIAL_TURN.to, { ry: 0.05, rx: -0.46, rz: roll[1] }, 'linear');
  key('kadran', 1, { ribbon: 1 });

  // One full turn per colour; each turn hides the seam where the finish changes.
  const show = P ? { x: 0, y: 0.1, s: 0.84 } : { x: 0, y: 0.04, s: 0.46 };
  key('renkler', 0, { ...show, fx: 0, fy: 0, rx: -0.36, ry: -0.34, rz: 0.1, tilt: 0.9, float: 1, ribbon: 0, strap: 1, shadow: 0.6 });
  for (let i = 0; i < 4; i++) {
    const turn = i * TAU;
    key('renkler', i / 4 + 0.035, { ry: turn - 0.34, rx: -0.36, rz: i % 2 ? -0.1 : 0.1 });
    key('renkler', i / 4 + 0.2, { ry: turn + 0.3, rx: -0.3, rz: i % 2 ? -0.05 : 0.05 }, 'linear');
  }
  const facing = 3 * TAU;

  // Straight on, large, ready to be played.
  key('cal', 0, P
    ? { x: 0, y: 0.04, rx: -0.12, ry: facing, rz: 0, s: 0.96, tilt: 0.18, float: 0.15, shadow: 0.55, strap: 0 }
    : { x: 0, y: 0.01, rx: -0.1, ry: facing, rz: 0, s: 0.64, tilt: 0.22, float: 0.15, shadow: 0.55, strap: 0 });
  key('cal', 1, {});

  // Leaves through the top while the loose parts rain in.
  key('parcalar', 0, { y: 2.9, rx: 0.9, rz: 0.5, strap: 0, shadow: 0 });
  key('parcalar', 1, {});

  // Comes back showing its back, screws and all.
  const back = facing + Math.PI;
  key('kunye', 0, P
    ? { x: 0, y: -1.5, rx: 0.12, ry: back - 0.8, rz: -0.24, s: 0.8, shadow: 0.5, tilt: 0.8, float: 1, strap: 0 }
    : { x: 0.46, y: 0, rx: 0.12, ry: back - 0.5, rz: -0.1, s: 0.5, shadow: 0.5, tilt: 0.8, float: 1, strap: 0 });

  if (P) key('kunye', 1, { y: -0.42, ry: back - 0.4, rz: -0.08 }, 'linear');

  // Lies down and falls asleep.
  key('son', 0, P
    ? { x: 0, y: 0.02, rx: -0.95, ry: back + Math.PI, rz: -0.28, s: 0.72, sleep: 1, tilt: 0.4, float: 0.5, strap: 1 }
    : { x: 0, y: -0.06, rx: -0.95, ry: back + Math.PI, rz: -0.3, s: 0.36, sleep: 1, tilt: 0.4, float: 0.5, strap: 1 });

  return track.sort((a, b) => a.at - b.at);
}
