import { damp, clamp } from '../core/math';

/** Giant word whose letters widen when they are "played". Uses Anybody's 50..150 width axis. */
export class Word {
  letters: HTMLSpanElement[] = [];
  private rest = 100;
  private now: number[] = [];
  private energy: number[] = [];
  private shown: number[] = [];

  constructor(readonly el: HTMLElement, text = '') {
    if (text) this.set(text);
  }

  set(text: string) {
    this.el.replaceChildren(
      ...[...text].map((c) => {
        const s = document.createElement('span');
        s.textContent = c;
        s.setAttribute('aria-hidden', 'true');
        return s;
      }),
    );
    this.letters = [...this.el.children] as HTMLSpanElement[];
    this.now = this.letters.map(() => this.rest);
    this.energy = this.letters.map(() => 0);
    this.shown = this.letters.map(() => -1);
  }

  private measure(w: number, fontPx: number) {
    this.el.style.setProperty('--fit', `${fontPx}px`);
    this.letters.forEach((l) => l.style.setProperty('--w', String(w)));
    this.shown.fill(-1);
    const first = this.letters[0]!.getBoundingClientRect();
    const last = this.letters[this.letters.length - 1]!.getBoundingClientRect();
    return last.right - first.left;
  }

  /** Keeps the width axis at `rest` and picks the font size that fills `width`. */
  fitSize(width: number, maxPx: number, rest = 100) {
    this.rest = rest;
    const natural = this.measure(rest, 200);
    const px = Math.min(maxPx, (200 * width) / natural);
    this.el.style.setProperty('--fit', `${px}px`);
    this.now.fill(rest);
    return px;
  }

  /** Keeps the font size and picks the width axis that fills `width`, so short and long words end up equally wide. */
  fitAxis(width: number, fontPx: number) {
    let lo = 50;
    let hi = 150;
    if (this.measure(lo, fontPx) > width) return this.fitSize(width, fontPx, lo);
    for (let i = 0; i < 8; i++) {
      const mid = (lo + hi) / 2;
      if (this.measure(mid, fontPx) > width) hi = mid;
      else lo = mid;
    }
    this.rest = lo;
    this.now.fill(lo);
    this.measure(lo, fontPx);
    return fontPx;
  }

  /** Excites one letter. The others give way, so the word breathes instead of growing. */
  poke(i: number, strength: number) {
    if (i in this.energy) this.energy[i] = Math.min(1.2, this.energy[i]! + strength);
  }

  update(dt: number) {
    const total = this.energy.reduce((a, b) => a + b, 0);
    const n = this.letters.length;
    for (let i = 0; i < n; i++) {
      const e = this.energy[i]!;
      const target = clamp(this.rest + e * 62 - ((total - e) / Math.max(n - 1, 1)) * 58, 50, 150);
      this.now[i] = damp(this.now[i]!, target, 13, dt);
      this.energy[i] = damp(e, 0, 3.4, dt);
      const v = Math.round(this.now[i]! * 2) / 2;
      if (v !== this.shown[i]) {
        this.shown[i] = v;
        this.letters[i]!.style.setProperty('--w', String(v));
      }
    }
  }
}
