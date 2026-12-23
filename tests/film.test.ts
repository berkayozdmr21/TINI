import { describe, expect, it } from 'vitest';
import { REST, samplePose, type Keyframe, type Pose } from '../src/story/pose';
import { buildTrack, colorStep, INSIDE, insideStep, type SectionId } from '../src/story/track';

const ORDER: SectionId[] = ['giris', 'fikir', 'ici', 'kadran', 'renkler', 'cal', 'parcalar', 'kunye', 'son'];
/** A pretend page: every section stays pinned for 1000px, then takes one 800px screen to leave. */
const at = (id: SectionId, p: number) => ORDER.indexOf(id) * 1800 + p * 1000;

describe('samplePose', () => {
  const a: Keyframe = { at: 0, pose: { ...REST, x: 0 } };
  const b: Keyframe = { at: 100, pose: { ...REST, x: 1 }, ease: 'linear' };

  it('holds the ends and interpolates in between', () => {
    expect(samplePose([a, b], -50).x).toBe(0);
    expect(samplePose([a, b], 500).x).toBe(1);
    expect(samplePose([a, b], 25).x).toBeCloseTo(0.25);
  });

  it('writes into the object it is given', () => {
    const out = { ...REST };
    expect(samplePose([a, b], 50, out)).toBe(out);
  });
});

describe.each([['landscape', false], ['portrait', true]] as const)('scroll film, %s', (_name, portrait) => {
  const track = buildTrack(at, portrait);

  it('is sorted and complete', () => {
    for (let i = 1; i < track.length; i++) expect(track[i]!.at).toBeGreaterThanOrEqual(track[i - 1]!.at);
    for (const { pose } of track) for (const v of Object.values(pose)) expect(Number.isFinite(v)).toBe(true);
  });

  it('never jumps, wherever the visitor stops', () => {
    let last = samplePose(track, 0);
    for (let y = 2; y <= 15400; y += 2) {
      const pose = samplePose(track, y);
      for (const k of Object.keys(REST) as (keyof Pose)[]) expect(Math.abs(pose[k] - last[k]), `${k} at ${y}px`).toBeLessThan(0.2);
      last = pose;
    }
  });

  it('is fully open while the layers are explained and closed for the next section', () => {
    expect(samplePose(track, at('ici', 0.5)).explode).toBeCloseTo(1);
    expect(samplePose(track, at('kadran', 0.2)).explode).toBeCloseTo(0);
  });

  it('faces the visitor when it is time to play', () => {
    const { ry, rz } = samplePose(track, at('cal', 0.5));
    expect(Math.cos(ry)).toBeCloseTo(1);
    expect(rz).toBeCloseTo(0);
  });
});

describe('steps', () => {
  it('visits all six layers', () => {
    const seen = new Set<number>();
    for (let p = INSIDE.opened; p < INSIDE.closing; p += 0.005) seen.add(insideStep(p));
    expect([...seen]).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('keeps the colour index in range', () => {
    expect([-1, 0, 0.3, 0.6, 0.99, 2].map(colorStep)).toEqual([0, 0, 1, 2, 3, 3]);
  });
});
