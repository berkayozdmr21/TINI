import gsap from 'gsap';
import { bus } from '../core/bus';
import { env } from '../core/env';
import { beginWipe, endWipe, wipe } from '../gl/materials';
import type { Stage } from '../gl/stage';
import type { Synth } from '../audio/synth';
import { FINISHES, type FinishId, type ToneId } from './finishes';

/** Single place where a finish or page tone changes. Page, device, sound and CSS move together. */
export class Theme {
  finish: FinishId = 'vapur';
  tone: ToneId = 'base';

  constructor(private stage: Stage, private synth: Synth) {
    this.paintCss();
    this.applyFinish();
  }

  set(next: { finish?: FinishId; tone?: ToneId }, origin?: { x: number; y: number }) {
    const finish = next.finish ?? this.finish;
    const tone = next.tone ?? this.tone;
    const recolour = finish !== this.finish;
    if (!recolour && tone === this.tone) return;
    this.finish = finish;
    this.tone = tone;

    const { background, device, width, height } = this.stage;
    const at = origin ?? this.stage.project(device.root.position);
    const x = Math.min(1.2, Math.max(-0.2, at.x / width));
    const y = Math.min(1.3, Math.max(-0.3, 1 - at.y / height));
    background.begin(FINISHES[finish].tones[tone].bg, x, y);
    this.paintCss();

    const duration = env.reducedMotion ? 0.01 : 1.15;
    gsap.killTweensOf(background, 'wipe');
    gsap.to(background, { wipe: 1, duration, ease: 'power2.inOut', onComplete: () => background.end() });

    if (recolour) {
      beginWipe(finish);
      gsap.killTweensOf(wipe.uWipe);
      gsap.to(wipe.uWipe, { value: 1, duration: duration * 0.9, ease: 'power2.inOut', onComplete: endWipe });
      this.applyFinish();
    }
  }

  private applyFinish() {
    this.synth.finish = this.finish;
    this.stage.device.setFinish(this.finish);
    this.stage.shadow.color.set(FINISHES[this.finish].shadow);
    bus.emit('finish', { id: this.finish });
  }

  private paintCss() {
    const { bg, ink } = FINISHES[this.finish].tones[this.tone];
    const root = document.documentElement;
    root.style.setProperty('--bg', bg);
    root.style.setProperty('--ink', ink);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
  }
}
