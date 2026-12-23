import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { env } from '../core/env';

let cleanup: (() => void)[] = [];

/** Puts the headings back into one piece. Call before writing new text into them. */
export function clearReveals() {
  cleanup.forEach((fn) => fn());
  cleanup = [];
}

/** Headings arrive word by word on a slight arc, once. */
export function buildReveals() {
  clearReveals();
  if (env.reducedMotion) return;
  document.querySelectorAll<HTMLElement>('[data-split]').forEach((el) => {
    const split = new SplitText(el, { type: 'words', aria: 'auto' });
    for (const w of split.words as HTMLElement[]) {
      const inner = document.createElement('span');
      inner.textContent = w.textContent;
      w.className = 'word-mask';
      w.replaceChildren(inner);
    }
    const inner = el.querySelectorAll('.word-mask > *');
    const tween = gsap.fromTo(
      inner,
      { yPercent: 118, rotation: 9 },
      { yPercent: 0, rotation: 0, duration: 1.15, ease: 'expo.out', stagger: 0.055, paused: true },
    );
    const trigger = ScrollTrigger.create({ trigger: el, start: 'top 82%', onEnter: () => tween.play(), once: true });
    cleanup.push(() => (trigger.kill(), tween.kill(), split.revert()));
  });
}
