import { clamp, lerp, smooth, smoother } from '../core/math';

/** Everything about the scene that scroll position decides. */
export interface Pose {
  /** Position on screen: -1..1 from edge to edge. */
  x: number;
  y: number;
  /** Point on the device's face that x/y refers to. */
  fx: number;
  fy: number;
  rx: number;
  ry: number;
  rz: number;
  /** Device width as a fraction of the available width. */
  s: number;
  /** 0 assembled, 1 fully taken apart. */
  explode: number;
  /** How much the device follows the pointer. */
  tilt: number;
  /** Idle bobbing. */
  float: number;
  shadow: number;
  /** How much of the sound ribbon has been drawn. */
  ribbon: number;
  sleep: number;
  strap: number;
}

export const REST: Pose = {
  x: 0, y: 0, fx: 0, fy: 0, rx: 0, ry: 0, rz: 0, s: 0.5,
  explode: 0, tilt: 1, float: 1, shadow: 0.5, ribbon: 0, sleep: 0, strap: 1,
};

export interface Keyframe {
  /** Scroll position in pixels. */
  at: number;
  pose: Pose;
  /** Easing of the stretch that leads into this frame. */
  ease?: 'smooth' | 'linear' | 'glide';
}

const EASE = { smooth, linear: (t: number) => t, glide: smoother };

/** Samples a sorted keyframe track. Pure, so any scroll position always gives the same picture. */
export function samplePose(track: Keyframe[], scroll: number, out: Pose = { ...REST }): Pose {
  if (!track.length) return Object.assign(out, REST);
  const first = track[0]!;
  const last = track[track.length - 1]!;
  if (scroll <= first.at) return Object.assign(out, first.pose);
  if (scroll >= last.at) return Object.assign(out, last.pose);
  let i = 1;
  while (track[i]!.at < scroll) i++;
  const a = track[i - 1]!;
  const b = track[i]!;
  const t = EASE[b.ease ?? 'smooth'](clamp((scroll - a.at) / Math.max(b.at - a.at, 1e-6)));
  for (const k of Object.keys(REST) as (keyof Pose)[]) out[k] = lerp(a.pose[k], b.pose[k], t);
  return out;
}
