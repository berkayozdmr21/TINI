import { bus } from '../core/bus';
import type { Synth } from '../audio/synth';
import { KEYS } from '../gl/device/layout';
import { dict, lang, setLang } from './lang';

/** Logo row: language switch and a sound button whose icon is the live waveform. */
export class Header {
  private path = document.getElementById('soundwave')!;
  private button = document.getElementById('sound')!;
  private lastPath = '';

  constructor(private synth: Synth) {
    document.getElementById('lang')!.addEventListener('click', () => setLang(lang() === 'tr' ? 'en' : 'tr'));
    this.button.addEventListener('click', () => {
      synth.unlock();
      synth.setMuted(!synth.muted);
      if (!synth.muted) synth.tap(74, 0.6, 'nav');
    });
    bus.on('sound', ({ on }) => this.button.setAttribute('aria-pressed', String(on)));
  }

  update(now: number) {
    let d = '';
    if (this.synth.muted) d = 'M2 10H42';
    else {
      for (let i = 0; i <= 20; i++) {
        const window = Math.sin((i / 20) * Math.PI);
        const idle = Math.sin(i * 0.95 - now * 3) * 2.6;
        const live = this.synth.wave[i * 24]! * 22;
        const y = 10 + Math.max(-8, Math.min(8, (idle * (1 - Math.min(1, this.synth.level * 3)) + live) * window));
        d += `${i ? 'L' : 'M'}${2 + i * 2} ${y.toFixed(1)}`;
      }
    }
    if (d !== this.lastPath) this.path.setAttribute('d', (this.lastPath = d));
  }
}

/** Section links drawn as one octave of keys. They sound like it too. */
export class KeyNav {
  private links = new Map<string, HTMLAnchorElement>();
  private current = '';

  constructor(private synth: Synth, go: (id: string) => void) {
    const nav = document.getElementById('keynav')!;
    const whites = KEYS.filter((k) => !k.sharp);
    Object.keys(dict().sections).forEach((id, i) => {
      const a = document.createElement('a');
      a.href = `#${id}`;
      a.append(document.createElement('span'));
      a.addEventListener('click', (e) => {
        e.preventDefault();
        this.synth.unlock();
        this.synth.tap(whites[i]!.midi, 0.7, 'nav');
        go(id);
      });
      nav.append(a);
      this.links.set(id, a);
    });
    this.paint();
  }

  paint() {
    for (const [id, a] of this.links) a.firstElementChild!.textContent = dict().sections[id]!;
  }

  setCurrent(id: string) {
    if (id === this.current) return;
    this.links.get(this.current)?.removeAttribute('aria-current');
    this.links.get(id)?.setAttribute('aria-current', 'true');
    this.current = id;
  }
}
