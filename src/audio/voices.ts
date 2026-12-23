import type { FinishId } from '../theme/finishes';
import { midiToFreq } from './theory';

export interface VoiceHandle {
  release(at: number): void;
}

export interface VoiceContext {
  ctx: AudioContext;
  noise: AudioBuffer;
  out: AudioNode;
}

type VoiceFactory = (v: VoiceContext, midi: number, velocity: number, at: number) => VoiceHandle;

/** Shared plumbing: an amplitude envelope plus automatic clean-up of everything started. */
function patch({ ctx, out }: VoiceContext, at: number) {
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, at);
  amp.connect(out);
  const sources: AudioScheduledSourceNode[] = [];
  return {
    amp,
    osc(type: OscillatorType, freq: number, detune = 0) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(freq, at);
      o.detune.value = detune;
      o.start(at);
      sources.push(o);
      return o;
    },
    gain(value: number) {
      const g = ctx.createGain();
      g.gain.setValueAtTime(value, at);
      return g;
    },
    noise(buffer: AudioBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = buffer;
      n.loop = true;
      n.start(at, Math.random());
      sources.push(n);
      return n;
    },
    finish(seconds: number): VoiceHandle {
      let done = false;
      return {
        release(t) {
          if (done) return;
          done = true;
          const from = Math.max(t, at + 0.03);
          amp.gain.cancelScheduledValues(from);
          amp.gain.setTargetAtTime(0.0001, from, seconds / 4);
          for (const s of sources) s.stop(from + seconds * 1.6);
          sources[0]!.onended = () => amp.disconnect();
        },
      };
    },
  };
}

/** Vapur: a ferry horn that learned to sing. Two saws, a sub and a slow brass filter. */
const vapur: VoiceFactory = (v, midi, vel, at) => {
  const f = midiToFreq(midi - 12);
  const p = patch(v, at);
  const lp = v.ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 1.4;
  lp.frequency.setValueAtTime(f * 1.6, at);
  lp.frequency.exponentialRampToValueAtTime(f * (5 + vel * 7), at + 0.11);
  lp.frequency.setTargetAtTime(f * 3.4, at + 0.14, 0.35);
  lp.connect(p.amp);
  const a = p.osc('sawtooth', f, -7);
  const b = p.osc('sawtooth', f, 7);
  const sub = p.osc('triangle', f / 2);
  const mix = p.gain(0.3);
  const low = p.gain(0.4);
  a.connect(mix);
  b.connect(mix);
  sub.connect(low);
  mix.connect(lp);
  low.connect(lp);
  const vib = p.osc('sine', 4.8);
  const depth = p.gain(0);
  depth.gain.linearRampToValueAtTime(5, at + 0.7);
  vib.connect(depth);
  depth.connect(a.detune);
  depth.connect(b.detune);
  p.amp.gain.exponentialRampToValueAtTime(0.42 * vel + 0.06, at + 0.045);
  p.amp.gain.setTargetAtTime(0.3 * vel + 0.04, at + 0.06, 0.3);
  return p.finish(0.45);
};

/** Çay: a spoon against a tulip glass. Inharmonic FM with a tiny metal click. */
const cay: VoiceFactory = (v, midi, vel, at) => {
  const f = midiToFreq(midi + 12);
  const p = patch(v, at);
  const carrier = p.osc('sine', f);
  const mod = p.osc('sine', f * 2.756);
  const index = p.gain(f * (1.1 + vel * 1.7));
  index.gain.exponentialRampToValueAtTime(f * 0.04, at + 0.34);
  mod.connect(index);
  index.connect(carrier.frequency);
  carrier.connect(p.amp);
  const body = p.osc('sine', f / 2);
  const bodyGain = p.gain(0.4);
  body.connect(bodyGain);
  bodyGain.connect(p.amp);
  const tick = p.noise(v.noise);
  const hp = v.ctx.createBiquadFilter();
  hp.type = 'bandpass';
  hp.frequency.value = 6200;
  hp.Q.value = 3;
  const tg = p.gain(0.5 * vel);
  tg.gain.exponentialRampToValueAtTime(0.0001, at + 0.03);
  tick.connect(hp);
  hp.connect(tg);
  tg.connect(p.amp);
  p.amp.gain.exponentialRampToValueAtTime(0.34 * vel + 0.03, at + 0.003);
  p.amp.gain.setTargetAtTime(0.0001, at + 0.01, 0.42);
  return p.finish(0.9);
};

/** Lodos: wind pressing on a window. Noise tuned to the note over two soft triangles. */
const lodos: VoiceFactory = (v, midi, vel, at) => {
  const f = midiToFreq(midi);
  const p = patch(v, at);
  const tone = p.gain(0.26);
  p.osc('triangle', f, -9).connect(tone);
  p.osc('triangle', f, 9).connect(tone);
  p.osc('sine', f / 2, 3).connect(tone);
  tone.connect(p.amp);
  const wind = p.noise(v.noise);
  const bp = v.ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 22;
  bp.frequency.setValueAtTime(f * 1.5, at);
  bp.frequency.setTargetAtTime(f * 2, at, 0.3);
  const wg = p.gain(2.6);
  wind.connect(bp);
  bp.connect(wg);
  wg.connect(p.amp);
  const lfo = p.osc('sine', 0.55 + Math.random() * 0.4);
  const ld = p.gain(1.1);
  lfo.connect(ld);
  ld.connect(wg.gain);
  p.amp.gain.exponentialRampToValueAtTime(0.4 * vel + 0.04, at + 0.2);
  return p.finish(1.5);
};

/** Gazoz: a freshly opened bottle. Square wave that jumps into pitch, plus fizz. */
const gazoz: VoiceFactory = (v, midi, vel, at) => {
  const f = midiToFreq(midi);
  const p = patch(v, at);
  const lp = v.ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 7;
  lp.frequency.setValueAtTime(Math.min(f * 14, 12000), at);
  lp.frequency.exponentialRampToValueAtTime(f * 2.6, at + 0.2);
  lp.connect(p.amp);
  const a = p.osc('square', f * 0.5);
  a.frequency.exponentialRampToValueAtTime(f, at + 0.045);
  const b = p.osc('square', f * 2, 6);
  const ag = p.gain(0.26);
  const bg = p.gain(0.07);
  a.connect(ag);
  b.connect(bg);
  ag.connect(lp);
  bg.connect(lp);
  const fizz = p.noise(v.noise);
  const hp = v.ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 7500;
  const fg = p.gain(0.22 * vel);
  fg.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
  fizz.connect(hp);
  hp.connect(fg);
  fg.connect(p.amp);
  p.amp.gain.exponentialRampToValueAtTime(0.44 * vel + 0.05, at + 0.004);
  p.amp.gain.setTargetAtTime(0.16 * vel, at + 0.03, 0.12);
  return p.finish(0.2);
};

export const VOICES: Record<FinishId, VoiceFactory> = { vapur, cay, lodos, gazoz };
