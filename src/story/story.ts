import * as THREE from 'three';
import gsap from 'gsap';
import { SplitText } from 'gsap/SplitText';
import { bus } from '../core/bus';
import { env } from '../core/env';
import { clamp, damp, invLerp, lerp, mapRange, smooth } from '../core/math';
import { dialToHz } from '../audio/theory';
import type { Synth } from '../audio/synth';
import { BODY, DIAL, KEYS, LAYERS, WHITE, type LayerId } from '../gl/device/layout';
import type { Stage } from '../gl/stage';
import { FINISHES, FINISH_ORDER, type FinishId, type ToneId } from '../theme/finishes';
import type { Theme } from '../theme/controller';
import { dict, lang, t } from '../ui/lang';
import { Word } from '../ui/word';
import { samplePose, type Keyframe } from './pose';
import { buildTrack, colorStep, DIAL_TURN, INSIDE, insideStep, type SectionId } from './track';

const IDS: SectionId[] = ['giris', 'fikir', 'ici', 'kadran', 'renkler', 'cal', 'parcalar', 'kunye', 'son'];
const TONES: Record<SectionId, ToneId> = {
  giris: 'base', fikir: 'base', ici: 'deep', kadran: 'pop', renkler: 'base', cal: 'base', parcalar: 'deep', kunye: 'base', son: 'deep',
};
/** Where a link should land inside each section, in local progress. */
const LANDING: Partial<Record<SectionId, number>> = { fikir: 0.62, ici: 0.21, kadran: 0.3, renkler: 0.08, cal: 0.45, parcalar: 0.45 };

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** Connects scroll position to everything on screen. The only module that knows the page's structure. */
export class Story {
  section: SectionId = 'giris';

  private boxes = new Map<SectionId, { top: number; height: number }>();
  private track: Keyframe[] = [];
  private vh = 1;
  private scroll = 0;
  private velocity = 0;

  private wordmark = new Word($('wordmark'), 'TINI');
  private dialWord = new Word($('dialWord'), 'tını');
  private dialSide = '';
  private dialOwner: 'scroll' | 'visitor' = 'scroll';
  private dialScroll = 0;
  private names: Word[] = [];
  private color = -1;
  private layer = -2;
  private ideaWords: HTMLElement[] = [];
  private ideaSplit: SplitText | null = null;
  private tags: HTMLElement[] = [];
  private steps: HTMLElement[] = [];
  private hints: { el: HTMLElement; midi: number }[] = [];
  private header = document.querySelector('.top')!;
  private tmp = new THREE.Vector3();

  constructor(private stage: Stage, private synth: Synth, private theme: Theme) {
    this.buildCopy();
    this.buildHints();
    bus.on('noteon', ({ midi, velocity, source }) => {
      if (source === 'pit') return;
      this.wordmark.poke((midi - 60 + 120) % 4, 0.35 + velocity * 0.6);
      const name = this.names[Math.max(0, this.color)];
      name?.poke(midi % name.letters.length, 0.3 + velocity * 0.4);
    });
  }

  /** Text that depends on the language. Safe to call again after a switch. */
  buildCopy() {
    const d = dict();
    $('insideSteps').innerHTML = d.layers.map((l) => `<article><h3>${l.name}</h3><p class="body">${l.body}</p></article>`).join('');
    this.steps = [...$('insideSteps').children] as HTMLElement[];
    $('insideTags').innerHTML = d.layers.map((l) => `<li>${l.name}</li>`).join('');
    this.tags = [...$('insideTags').children] as HTMLElement[];
    this.layer = -2;

    $('colorCopy').innerHTML = FINISH_ORDER.map((f) => `<p><b>${d.finishes[f].name}</b> ${d.finishes[f].body}</p>`).join('');
    $('colorNames').replaceChildren(...FINISH_ORDER.map(() => document.createElement('div')));
    this.names = FINISH_ORDER.map((f, i) => {
      const upper = d.finishes[f].name.toLocaleUpperCase('tr');
      return new Word($('colorNames').children[i] as HTMLElement, upper);
    });
    this.color = -1;

    $('specsList').innerHTML = d.specs.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');

    this.ideaSplit?.revert();
    $('ideaText').textContent = t('idea.text');
    this.ideaSplit = new SplitText($('ideaText'), { type: 'words', wordsClass: 'w', aria: 'auto' });
    this.ideaWords = this.ideaSplit.words as HTMLElement[];
    this.dialSide = '';
  }

  private buildHints() {
    const label = (code: string) => code.replace('Key', '');
    this.hints = KEYS.map((k) => {
      const el = document.createElement('span');
      el.textContent = label(k.code);
      if (k.sharp) el.className = 'sharp';
      $('playHints').append(el);
      return { el, midi: k.midi };
    });
  }

  measure() {
    this.vh = innerHeight;
    for (const id of IDS) {
      const r = $(id).getBoundingClientRect();
      this.boxes.set(id, { top: r.top + scrollY, height: r.height });
    }
    this.track = buildTrack((id, p) => this.at(id, p), this.stage.portrait);

    const gutter = parseFloat(getComputedStyle(document.documentElement).fontSize) * 1.4;
    const full = Math.min(innerWidth - gutter * 2, this.stage.portrait ? Infinity : document.documentElement.clientWidth * 0.9);
    // Narrow letters on a narrow screen, wide ones on a low one: the word always clears the device.
    const low = this.vh <= 520 && !this.stage.portrait;
    this.wordmark.fitSize(full, this.vh * (low ? 0.6 : 1.02), this.stage.portrait ? 54 : low ? 140 : 92);
    const px = this.stage.portrait ? innerWidth * 0.46 : Math.min(this.vh * 0.72, innerWidth * 0.38);
    this.names.forEach((n) => n.fitAxis(full, px));
    this.dialSide = '';
  }

  /** Scroll position of local progress `p` in a section. */
  at(id: SectionId, p: number) {
    const b = this.boxes.get(id)!;
    return b.top + p * Math.max(0, b.height - this.vh);
  }

  landing(id: SectionId) {
    return this.at(id, LANDING[id] ?? 0);
  }

  private progress(id: SectionId) {
    const b = this.boxes.get(id)!;
    return (this.scroll - b.top) / Math.max(1, b.height - this.vh);
  }

  /** Called when the visitor turns the dial by hand. Scrolling on takes it back. */
  turnDial(value: number) {
    this.dialOwner = 'visitor';
    this.dialScroll = this.scroll;
    this.applyDial(value);
  }

  private applyDial(value: number) {
    if (Math.abs(value - this.stage.device.dial) < 1e-4) return;
    this.stage.device.dial = value;
    this.synth.setDial(value);
    bus.emit('dial', { value });
  }

  update(scroll: number, velocity: number, dt: number) {
    this.scroll = scroll;
    this.velocity = damp(this.velocity, velocity, 10, dt);
    samplePose(this.track, scroll, this.stage.target);

    // The section covering the middle of the screen sets the page tone.
    const middle = scroll + this.vh * 0.5;
    let current: SectionId = 'giris';
    for (const id of IDS) if (this.boxes.get(id)!.top <= middle) current = id;
    this.section = current;

    this.updateHero(dt);
    this.updateIdea();
    this.updateInside();
    this.updateDial();
    this.updateColors(dt);
    this.updatePlay();
    this.updatePit();
    this.theme.set({ tone: TONES[current] });

    // Between pinned scenes copy scrolls under the header, so the header makes room on the way down.
    const settled = current === 'son' || scroll < this.vh * 0.35 || this.pinTop(current) === 0;
    if (settled) this.header.classList.remove('is-away');
    else if (Math.abs(this.velocity) > 30) this.header.classList.toggle('is-away', this.velocity > 0);
  }

  private updateHero(dt: number) {
    const p = this.scroll / this.vh;
    if (p > 1.1) return;
    this.wordmark.update(dt);
    // Letters leave at different speeds, so the word comes apart as you go.
    if (!env.reducedMotion) {
      this.wordmark.letters.forEach((l, i) => {
        const lag = [0.16, 0.42, 0.28, 0.6][i]!;
        l.style.translate = `0 ${(p * lag * this.vh).toFixed(1)}px`;
      });
    }
  }

  private updateIdea() {
    const p = this.progress('fikir');
    if (p < -0.8 || p > 1.6) return;
    const n = this.ideaWords.length;
    const head = mapRange(p, -0.12, 0.6, 0, n + 5);
    this.ideaWords.forEach((w, i) => {
      const k = smooth(clamp((head - i) / 5));
      w.style.opacity = String(0.14 + 0.86 * k);
      if (!env.reducedMotion) w.style.transform = `translateY(${((1 - k) * 0.38).toFixed(3)}em) rotate(${((1 - k) * 4).toFixed(2)}deg)`;
    });
  }

  private updateInside() {
    const p = this.progress('ici');
    const near = p > -0.3 && p < 1.3;
    const step = p < INSIDE.opened - 0.02 ? -1 : p > INSIDE.closing + 0.02 ? 6 : clamp(insideStep(p), 0, 5);
    if (step !== this.layer) {
      const from = this.layer;
      this.layer = step;
      this.stage.device.focus = step >= 0 && step < 6 ? LAYERS.indexOf(dict().layers[step]!.id) : -1;
      const dir = step >= from ? 1 : -1;
      this.steps.forEach((el, i) => {
        gsap.killTweensOf(el);
        if (i === step) gsap.fromTo(el, { autoAlpha: 0, y: 34 * dir }, { autoAlpha: 1, y: 0, duration: 0.7, ease: 'expo.out', delay: 0.08 });
        else gsap.to(el, { autoAlpha: 0, y: -26 * dir, duration: 0.22, ease: 'power2.in' });
      });
      if (step >= 0 && step < 6 && near) this.synth.knock(72 - step * 3, 0.7);
    }
    if (!near) {
      this.tags.forEach((el) => (el.style.opacity = '0'));
      return;
    }

    // Name tags follow the right-hand edge of their layer.
    const open = invLerp(0.55, 0.95, this.stage.pose.explode);
    const order: LayerId[] = dict().layers.map((l) => l.id);
    order.forEach((id, i) => {
      let x = -Infinity;
      let y = 0;
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          const s = this.stage.project(this.stage.device.layerPoint(id, (sx * BODY.w) / 2.12, (sy * BODY.h) / 2.12, 0, this.tmp));
          if (s.x > x) [x, y] = [s.x, s.y];
        }
      }
      const el = this.tags[i]!;
      const pinTop = p < 0 ? -p * (this.boxes.get('ici')!.height - this.vh) : p > 1 ? -(p - 1) * (this.boxes.get('ici')!.height - this.vh) : 0;
      el.style.transform = `translate(${(x + 14).toFixed(1)}px, ${(y - pinTop - 14).toFixed(1)}px)`;
      el.style.opacity = String(open * (step < 0 || step > 5 || i === step ? 1 : 0.32));
      el.style.setProperty('--line-w', i === step ? '74px' : '34px');
    });
  }

  private updateDial() {
    const p = this.progress('kadran');
    const inside = p > -0.5 && p < 1.15;
    if (this.dialOwner === 'visitor' && inside && Math.abs(this.scroll - this.dialScroll) > this.vh * 0.25) this.dialOwner = 'scroll';
    if (this.dialOwner === 'scroll') {
      const turn = invLerp(DIAL_TURN.from, DIAL_TURN.to, p);
      const settle = invLerp(1, 1.4, p);
      const target = p < DIAL_TURN.from ? lerp(0.55, 0.04, invLerp(-0.4, DIAL_TURN.from, p)) : lerp(lerp(0.04, 0.97, turn), 0.72, settle);
      this.applyDial(target);
    }
    if (!inside) return;

    if (env.touch) {
      const c = this.stage.project(this.stage.device.layerPoint('caps', DIAL.x, DIAL.y, 0.3, this.tmp));
      $('dialSurface').style.transform = `translate(${c.x.toFixed(1)}px, ${(c.y - this.pinTop('kadran')).toFixed(1)}px)`;
    }

    const v = this.stage.device.dial;
    const hz = Math.round(dialToHz(v) / 10) * 10;
    $('dialHz').textContent = `${hz.toLocaleString(lang())} Hz`;

    const side = v < 0.5 ? 'soft' : 'sharp';
    if (side !== this.dialSide) {
      this.dialSide = side;
      this.dialWord.set(dict().dial[side]);
      this.dialWord.letters.forEach((l) => (l.style.fontVariationSettings = 'normal'));
    }
    // Soft is wide and light, sharp is narrow and black. A phase offset makes it travel through the letters.
    const n = this.dialWord.letters.length;
    const amp = this.synth.level * 26;
    const now = performance.now() / 1000;
    this.dialWord.letters.forEach((l, i) => {
      const k = clamp(v * 1.16 - (i / n) * 0.16);
      const wave = Math.sin(now * (3 + v * 9) - i * 0.8) * (6 + amp);
      const wdth = clamp(lerp(132, 58, k) + wave, 50, 150);
      l.style.fontVariationSettings = `"wdth" ${wdth.toFixed(0)}, "wght" ${lerp(180, 900, k).toFixed(0)}`;
    });
    // Sized by letter count, so both words take the same room in either language.
    const share = this.stage.portrait ? { soft: 1.19, sharp: 2.1 } : { soft: 0.55, sharp: 0.93 };
    const px = Math.min((innerWidth * share[side]) / n, this.vh * (this.stage.portrait ? 0.2 : 0.32));
    this.dialWord.el.style.setProperty('--fit', `${px}px`);
  }

  private updateColors(dt: number) {
    const p = this.progress('renkler');
    if (p > -0.35 && p < 1.05) {
      const i = colorStep(p);
      if (i !== this.color) {
        const from = this.color;
        this.color = i;
        this.showColor(i, i >= from ? 1 : -1);
        this.theme.set({ finish: FINISH_ORDER[i]!, tone: this.section === 'renkler' ? 'base' : undefined });
      }
      this.names[i]?.update(dt);
    } else if (this.color !== -1 && (p < -0.35 || p > 1.05)) this.color = -1;
  }

  private showColor(i: number, dir: number) {
    const copy = [...$('colorCopy').children];
    this.names.forEach((w, n) => {
      gsap.killTweensOf([w.el, ...w.letters]);
      if (n === i) {
        gsap.set(w.el, { autoAlpha: 1 });
        gsap.fromTo(w.letters, { yPercent: 130 * dir }, { yPercent: 0, duration: 1.1, ease: 'expo.out', stagger: { each: 0.05, from: dir > 0 ? 'start' : 'end' }, delay: 0.16 });
      } else {
        gsap.to(w.letters, { yPercent: -130 * dir, duration: 0.5, ease: 'power3.in', stagger: 0.025, onComplete: () => void gsap.set(w.el, { autoAlpha: 0 }) });
      }
    });
    copy.forEach((el, n) => {
      gsap.killTweensOf(el);
      if (n === i) gsap.fromTo(el, { autoAlpha: 0, y: 30 * dir }, { autoAlpha: 1, y: 0, duration: 0.8, ease: 'expo.out', delay: 0.35 });
      else gsap.to(el, { autoAlpha: 0, y: -22 * dir, duration: 0.25 });
    });
  }

  private updatePlay() {
    const p = this.progress('cal');
    const on = p > -0.12 && p < 1.08;
    const hints = $('playHints');
    hints.classList.toggle('is-on', on && !env.touch);
    if (!on) return;
    const pinTop = this.pinTop('cal');
    const sharpInk = FINISHES[this.theme.finish].parts.key;
    const keyInk = FINISHES[this.theme.finish].parts.sharp;
    if (!env.touch) {
      for (const h of this.hints) {
        const spec = KEYS.find((k) => k.midi === h.midi)!;
        this.stage.device.keyWorld(h.midi, this.tmp);
        const down = spec.sharp ? 0 : WHITE.h * 0.3 * this.stage.device.root.scale.x;
        this.tmp.y -= down;
        const s = this.stage.project(this.tmp);
        h.el.style.transform = `translate(${s.x.toFixed(1)}px, ${(s.y - pinTop - 11).toFixed(1)}px)`;
        h.el.style.color = spec.sharp ? sharpInk : keyInk;
      }
    } else {
      const root = this.stage.device.root;
      const a = this.stage.project(this.tmp.set(root.position.x - 2 * root.scale.x, root.position.y + 1.25 * root.scale.y, 0));
      const b = this.stage.project(this.tmp.set(root.position.x + 2 * root.scale.x, root.position.y - 1.25 * root.scale.y, 0));
      Object.assign($('playSurface').style, {
        transform: `translate(${a.x}px, ${a.y - pinTop}px)`, width: `${b.x - a.x}px`, height: `${b.y - a.y}px`,
      });
    }
  }

  /** Current offset of a section's sticky child from the top of the screen. */
  private pinTop(id: SectionId) {
    const b = this.boxes.get(id)!;
    const end = b.top + b.height - this.vh;
    return this.scroll < b.top ? b.top - this.scroll : this.scroll > end ? end - this.scroll : 0;
  }

  private updatePit() {
    const top = this.pinTop('parcalar');
    const s = this.stage.pitState;
    s.visible = Math.abs(top) < this.vh;
    s.offset = (-top / this.vh) * this.stage.viewH;
    // Scrolling through shakes the box.
    s.shake = s.visible && top === 0 ? clamp(this.velocity * 0.0009, -0.35, 0.35) : 0;
    const p = this.progress('parcalar');
    if (p > -3 && p < 3) void this.stage.loadPit();
  }

  pickFinish(id: FinishId, origin?: { x: number; y: number }) {
    this.theme.set({ finish: id }, origin);
  }
}
