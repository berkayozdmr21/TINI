import { bus, type NoteSource } from '../core/bus';
import type { FinishId } from '../theme/finishes';
import { BASS, BPM, DUM, MELODY, STEPS, TEK } from './song';
import { dialToHz, midiToFreq } from './theory';
import { VOICES, type VoiceHandle } from './voices';

/**
 * The instrument. Nothing is created until the visitor makes a gesture, and
 * nothing is downloaded at all: even the reverb is generated on the spot.
 */
export class Synth {
  /** Latest time-domain frame for the face and the ribbon. */
  readonly wave = new Float32Array(1024);
  level = 0;
  finish: FinishId = 'vapur';
  muted = false;
  playing = false;

  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private voiceBus!: GainNode;
  private filterA!: BiquadFilterNode;
  private filterB!: BiquadFilterNode;
  private analyser!: AnalyserNode;
  private noise!: AudioBuffer;
  private dry!: GainNode;
  private held = new Map<number, VoiceHandle>();
  private dial = 0.55;
  private songStep = 0;
  private songAt = 0;
  private timer = 0;
  private lastPit = 0;
  private drone: VoiceHandle | null = null;

  get unlocked() {
    return this.ctx?.state === 'running';
  }

  /** Must be called from inside a user gesture. */
  unlock() {
    if (!this.ctx) this.build();
    if (this.ctx!.state !== 'running') void this.ctx!.resume();
  }

  private build() {
    const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = this.noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

    this.voiceBus = ctx.createGain();
    this.filterA = ctx.createBiquadFilter();
    this.filterB = ctx.createBiquadFilter();
    this.filterA.type = this.filterB.type = 'lowpass';
    this.dry = ctx.createGain();
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.18;

    const reverb = ctx.createConvolver();
    reverb.buffer = this.impulse(2.1);
    const wet = ctx.createGain();
    wet.gain.value = 0.26;

    const delay = ctx.createDelay(1);
    delay.delayTime.value = (60 / BPM) * 0.75;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.3;
    const echo = ctx.createGain();
    echo.gain.value = 0.15;

    this.voiceBus.connect(this.filterA);
    this.filterA.connect(this.filterB);
    this.filterB.connect(this.dry);
    this.dry.connect(limiter);
    this.dry.connect(reverb);
    reverb.connect(wet);
    wet.connect(limiter);
    this.dry.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(echo);
    echo.connect(limiter);
    limiter.connect(this.analyser);
    this.analyser.connect(this.master);
    this.master.connect(ctx.destination);
    this.setDial(this.dial);
  }

  /** Exponentially decaying stereo noise: a small, bright room. */
  private impulse(seconds: number) {
    const ctx = this.ctx!;
    const n = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let low = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        low += (Math.random() * 2 - 1 - low) * (0.75 - t * 0.6);
        d[i] = low * (1 - t) ** 2.8;
      }
    }
    return buf;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : 0.8, this.ctx.currentTime, 0.03);
    bus.emit('sound', { on: !muted });
  }

  setDial(value: number) {
    this.dial = value;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const hz = dialToHz(value);
    this.filterA.frequency.setTargetAtTime(hz, t, 0.02);
    this.filterB.frequency.setTargetAtTime(hz * 1.15, t, 0.02);
    this.filterA.Q.setTargetAtTime(1 + (1 - Math.abs(value - 0.5) * 2) * 5, t, 0.02);
  }

  noteOn(midi: number, velocity: number, source: NoteSource) {
    if (this.ctx) {
      this.held.get(midi)?.release(this.ctx.currentTime);
      this.held.set(midi, VOICES[this.finish](this.voice(), midi, velocity, this.ctx.currentTime + 0.004));
    }
    bus.emit('noteon', { midi, velocity, source });
  }

  noteOff(midi: number) {
    if (this.ctx) this.held.get(midi)?.release(this.ctx.currentTime);
    this.held.delete(midi);
    bus.emit('noteoff', { midi });
  }

  /** Plays and releases a note, for clicks on things that are not keys. */
  tap(midi: number, velocity: number, source: NoteSource, seconds = 0.16) {
    this.noteOn(midi, velocity, source);
    setTimeout(() => this.noteOff(midi), seconds * 1000);
  }

  /** A held tone while the dial is being turned, so there is something to filter. */
  setDrone(on: boolean) {
    if (!this.ctx) return;
    if (on && !this.drone) {
      const t = this.ctx.currentTime;
      const a = VOICES.vapur(this.voice(), 62, 0.55, t);
      const b = VOICES.vapur(this.voice(), 69, 0.4, t + 0.02);
      this.drone = { release: (at) => (a.release(at), b.release(at)) };
    } else if (!on && this.drone) {
      this.drone.release(this.ctx.currentTime);
      this.drone = null;
    }
  }

  /** Marimba-like knock for tumbling parts. Rate-limited so a pile-up stays musical. */
  knock(midi: number, velocity: number) {
    if (!this.unlocked || this.muted) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    if (t - this.lastPit < 0.045) return;
    this.lastPit = t;
    const f = midiToFreq(midi);
    for (const [ratio, gain, decay] of [[1, 0.22, 0.32], [3.93, 0.06, 0.09]] as const) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f * ratio;
      g.gain.setValueAtTime(gain * velocity, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      o.connect(g);
      g.connect(this.dry);
      o.start(t);
      o.stop(t + decay + 0.02);
    }
  }

  toggleSong() {
    if (this.playing) this.stopSong();
    else this.startSong();
  }

  startSong() {
    this.unlock();
    this.playing = true;
    this.songStep = 0;
    this.songAt = this.ctx!.currentTime + 0.08;
    this.timer = window.setInterval(() => this.schedule(), 40);
    bus.emit('song', { playing: true });
  }

  stopSong() {
    if (!this.playing) return;
    this.playing = false;
    clearInterval(this.timer);
    bus.emit('song', { playing: false });
  }

  /** Look-ahead scheduler: audio is booked on the audio clock, visuals follow with timeouts. */
  private schedule() {
    const ctx = this.ctx!;
    const sixteenth = 60 / BPM / 4;
    // A throttled background tab must not fire hundreds of overdue notes at once.
    if (this.songAt < ctx.currentTime - 0.3) this.songAt = ctx.currentTime + 0.05;
    while (this.songAt < ctx.currentTime + 0.14) {
      const step = this.songStep % STEPS;
      const swing = step % 2 ? sixteenth * 0.12 : 0;
      const at = this.songAt + swing;
      for (const n of MELODY) {
        if (n.step !== step) continue;
        const end = at + n.length * sixteenth * 0.9;
        VOICES[this.finish](this.voice(), n.midi, n.velocity, at).release(end);
        const wait = (at - ctx.currentTime) * 1000;
        setTimeout(() => this.playing && bus.emit('noteon', { midi: n.midi, velocity: n.velocity, source: 'song' }), wait);
        setTimeout(() => bus.emit('noteoff', { midi: n.midi }), wait + n.length * sixteenth * 850);
      }
      for (const n of BASS) if (n.step === step) this.bass(n.midi, n.velocity, at, n.length * sixteenth);
      if (DUM.includes(step)) this.drum(at, true);
      if (TEK.includes(step)) this.drum(at, false);
      if (step % 2 === 0) this.shaker(at, step % 4 === 0 ? 0.05 : 0.028);
      this.songAt += sixteenth;
      this.songStep++;
    }
  }

  private bass(midi: number, velocity: number, at: number, length: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = midiToFreq(midi);
    f.type = 'lowpass';
    f.frequency.value = 520;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.42 * velocity, at + 0.012);
    g.gain.setTargetAtTime(0.0001, at + length * 0.8, 0.06);
    o.connect(f);
    f.connect(g);
    g.connect(this.dry);
    o.start(at);
    o.stop(at + length + 0.5);
  }

  /** Goblet drum: "düm" is a falling sine, "tek" a rim of band-passed noise. */
  private drum(at: number, dum: boolean) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.connect(this.dry);
    if (dum) {
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(150, at);
      o.frequency.exponentialRampToValueAtTime(58, at + 0.11);
      g.gain.setValueAtTime(0.55, at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
      o.connect(g);
      o.start(at);
      o.stop(at + 0.32);
    } else {
      const n = ctx.createBufferSource();
      n.buffer = this.noise;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 2300;
      f.Q.value = 1.6;
      g.gain.setValueAtTime(0.24, at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.07);
      n.connect(f);
      f.connect(g);
      n.start(at, Math.random());
      n.stop(at + 0.09);
    }
  }

  private shaker(at: number, gain: number) {
    const ctx = this.ctx!;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 8200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.035);
    n.connect(f);
    f.connect(g);
    g.connect(this.dry);
    n.start(at, Math.random());
    n.stop(at + 0.05);
  }

  private voice() {
    return { ctx: this.ctx!, noise: this.noise, out: this.voiceBus };
  }

  /** Call once per frame. */
  read() {
    if (!this.ctx) return;
    this.analyser.getFloatTimeDomainData(this.wave);
    let sum = 0;
    for (const s of this.wave) sum += s * s;
    this.level = Math.min(1, Math.sqrt(sum / this.wave.length) * 4);
  }
}
