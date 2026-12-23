import gsap from 'gsap';
import { env } from '../core/env';

/** Eight keys that get pressed one by one as the real loading steps finish. */
export class Loader {
  private root = document.getElementById('loader')!;
  private keys: HTMLElement[];
  private done = 0;

  constructor(private steps: number) {
    const holder = this.root.querySelector('.loader__keys')!;
    this.keys = Array.from({ length: 8 }, () => holder.appendChild(document.createElement('i')));
  }

  /** Marks a step as finished and gives the browser a chance to paint it. */
  async step() {
    this.done++;
    const upTo = Math.round((this.done / this.steps) * this.keys.length);
    gsap.to(this.keys.slice(0, upTo), { opacity: 1, y: 6, duration: 0.25, stagger: 0.03, overwrite: 'auto' });
    await new Promise<void>((r) => {
      // rAF never fires in a hidden tab, so do not depend on it alone.
      const timer = setTimeout(r, 120);
      requestAnimationFrame(() => requestAnimationFrame(() => (clearTimeout(timer), r())));
    });
  }

  leave() {
    gsap.to(this.keys, { opacity: 1, duration: 0.15 });
    return gsap.to(this.keys, {
      yPercent: 0,
      y: innerHeight * 0.72,
      rotation: () => gsap.utils.random(-40, 40),
      duration: env.reducedMotion ? 0.01 : 0.75,
      ease: 'power3.in',
      stagger: { each: 0.035, from: 'center' },
      delay: 0.12,
      onComplete: () => this.root.remove(),
    });
  }
}
