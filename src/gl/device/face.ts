import * as THREE from 'three';
import { clamp, damp, lerp, TAU } from '../../core/math';

const W = 640;
const H = 320;

/**
 * TINI's face. Two eyes that follow the visitor and a mouth that is really an
 * oscilloscope: silence draws a smile, sound draws its own waveform.
 */
export class Face {
  readonly texture: THREE.CanvasTexture;
  /** -1..1, where the eyes look. */
  look = { x: 0, y: 0 };
  /** 0 awake, 1 asleep. */
  sleep = 0;
  color = '#ffd35c';

  private g: CanvasRenderingContext2D;
  private eye = { x: 0, y: 0 };
  private blink = 0;
  private nextBlink = 1.6;
  private level = 0;
  private happy = 0;
  private frame = 0;
  private message: { text: string; until: number } | null = null;

  constructor() {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    this.g = c.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(c);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
  }

  /** Briefly shows a word instead of the face. */
  say(text: string, seconds: number, now: number) {
    this.message = { text, until: now + seconds };
  }

  /** A note was played: eyes squeeze shut for a moment, like a singer's. */
  sing(velocity: number) {
    this.happy = Math.max(this.happy, 0.6 + velocity * 0.4);
  }

  update(now: number, dt: number, wave: Float32Array | null) {
    this.eye.x = damp(this.eye.x, this.look.x, 10, dt);
    this.eye.y = damp(this.eye.y, this.look.y, 10, dt);
    this.happy = damp(this.happy, 0, 3.2, dt);
    if (now > this.nextBlink) {
      this.blink = 1;
      this.nextBlink = now + 1.8 + Math.random() * 3.4;
    }
    this.blink = Math.max(0, this.blink - dt * 6.5);

    let peak = 0;
    if (wave) for (let i = 0; i < wave.length; i += 4) peak = Math.max(peak, Math.abs(wave[i]!));
    this.level = damp(this.level, clamp(peak * 2.2), peak > this.level ? 24 : 7, dt);

    // 30 fps is plenty for a tiny screen, and it halves the texture uploads.
    if (this.frame++ % 2) return;
    this.draw(now, wave);
    this.texture.needsUpdate = true;
  }

  private draw(now: number, wave: Float32Array | null) {
    const g = this.g;
    g.fillStyle = '#05070a';
    g.fillRect(0, 0, W, H);
    g.fillStyle = g.strokeStyle = this.color;
    g.lineCap = g.lineJoin = 'round';

    if (this.message && now < this.message.until) {
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      let size = 150;
      do {
        g.font = `900 ${size}px "Anybody Variable", sans-serif`;
        size -= 8;
      } while (g.measureText(this.message.text).width > W - 90 && size > 40);
      g.fillText(this.message.text, W / 2, H / 2 + 8);
      return;
    }

    const breath = Math.sin(now * 1.7) * 3;
    const ox = this.eye.x * 26;
    const oy = -this.eye.y * 16 + breath;
    const shut = Math.max(Math.sin(this.blink * Math.PI), this.sleep, clamp(this.happy * 1.4 - 0.45));

    for (const side of [-1, 1]) {
      const x = W / 2 + side * 118 + ox;
      const y = 116 + oy;
      const h = lerp(38, 5, shut);
      if (this.happy > 0.45 && this.sleep < 0.5) {
        g.lineWidth = 17;
        g.beginPath();
        g.arc(x, y + 14, 28, Math.PI * 1.12, Math.PI * 1.88);
        g.stroke();
      } else {
        g.beginPath();
        g.ellipse(x, y, 25, h, 0, 0, TAU);
        g.fill();
      }
    }

    // Mouth: blend from a resting smile to the live waveform.
    const span = lerp(66, 168, this.level);
    const cx = W / 2 + ox * 0.7;
    const cy = 222 + oy * 0.6;
    g.lineWidth = lerp(15, 13, this.level);
    g.beginPath();
    const n = 72;
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * 2 - 1;
      const window = Math.cos((t * Math.PI) / 2) ** 0.8;
      const smile = (1 - t * t) * lerp(20, 4, this.sleep);
      const s = wave ? wave[Math.floor((i / n) * (wave.length * 0.5))]! : 0;
      const y = lerp(smile, clamp(s * 2.1, -1, 1) * 66 * window, this.level);
      if (i) g.lineTo(cx + t * span, cy + y);
      else g.moveTo(cx + t * span, cy + y);
    }
    g.stroke();

    if (this.sleep > 0.5) {
      g.textAlign = 'center';
      for (let i = 0; i < 3; i++) {
        const p = (now * 0.35 + i / 3) % 1;
        g.globalAlpha = Math.sin(p * Math.PI);
        g.font = `800 ${26 + p * 34}px "Anybody Variable", sans-serif`;
        g.fillText('z', W - 130 + p * 60 + Math.sin(p * 7) * 9, 130 - p * 90);
      }
      g.globalAlpha = 1;
    }
  }
}
