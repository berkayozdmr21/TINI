import * as THREE from 'three';
import { mulberry32, TAU } from '../../core/math';
import { BLACK, BODY, DIAL, KEYS, KNOBS, SCREEN, SOLFEGE, SPEAKER, WHITE } from './layout';

const PPU = 512; // pixels per scene unit
const W = BODY.w * PPU;
const H = BODY.h * PPU;
const px = (x: number) => (x + BODY.w / 2) * PPU;
const py = (y: number) => (BODY.h / 2 - y) * PPU;

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
}

function texture(c: HTMLCanvasElement, color = false) {
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  t.generateMipmaps = true;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const BODY_FONT = '"Instrument Sans Variable", sans-serif';
const DISPLAY_FONT = '"Anybody Variable", sans-serif';

/** Silk-screened labels, as an alpha mask so the ink can take any finish colour. */
export function printMask() {
  const [c, g] = canvas(W, H);
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#fff';
  g.strokeStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';

  g.font = `600 30px ${BODY_FONT}`;
  KEYS.filter((k) => !k.sharp).forEach((k, i) => g.fillText(SOLFEGE[i]!, px(k.x), py(-1.125)));

  // Dial scale: 11 ticks over 270 degrees, longer at both ends and the middle.
  for (let i = 0; i <= 20; i++) {
    const a = ((225 - i * 13.5) * Math.PI) / 180;
    const major = i % 10 === 0;
    const r0 = DIAL.r + 0.05;
    const r1 = r0 + (major ? 0.06 : 0.032);
    g.lineWidth = major ? 9 : 5;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(px(DIAL.x + Math.cos(a) * r0), py(DIAL.y + Math.sin(a) * r0));
    g.lineTo(px(DIAL.x + Math.cos(a) * r1), py(DIAL.y + Math.sin(a) * r1));
    g.stroke();
  }
  g.font = `600 26px ${BODY_FONT}`;
  g.fillText('yankı', px(KNOBS[0]!.x), py(KNOBS[0]!.y - 0.17));
  g.fillText('salınım', px(KNOBS[1]!.x), py(KNOBS[1]!.y - 0.17));

  g.textAlign = 'left';
  g.font = `900 64px ${DISPLAY_FONT}`;
  (g as CanvasRenderingContext2D & { fontStretch?: string }).fontStretch = 'expanded';
  g.fillText('TINI', px(-1.72), py(1.12) + 2);
  return texture(c);
}

/** Contact shadows painted under everything that sits on the plate. */
export function contactMask() {
  const [c, g] = canvas(W / 2, H / 2);
  g.scale(0.5, 0.5);
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  const pill = (x: number, y: number, w: number, h: number, blur: number, a: number, dx = 0.02, dy = -0.03) => {
    g.save();
    g.filter = `blur(${blur}px)`;
    g.fillStyle = `rgba(255,255,255,${a})`;
    g.beginPath();
    g.roundRect(px(x + dx - w / 2), py(y + dy + h / 2), w * PPU, h * PPU, (Math.min(w, h) / 2) * PPU);
    g.fill();
    g.restore();
  };
  for (const k of KEYS) {
    if (k.sharp) pill(k.x, k.y, BLACK.r * 2, BLACK.r * 2, 9, 0.75);
    else pill(k.x, k.y, WHITE.w, WHITE.h, 9, 0.75);
  }
  for (const k of KNOBS) pill(k.x, k.y, k.r * 2.1, k.r * 2.1, 9, 0.85);
  pill(DIAL.x, DIAL.y, DIAL.r * 2.02, DIAL.r * 2.02, 18, 0.9, 0.03, -0.045);
  pill(SCREEN.x, SCREEN.y, SCREEN.w, SCREEN.h, 5, 0.35, 0, 0);
  pill(SPEAKER.x, SPEAKER.y, SPEAKER.r * 2, SPEAKER.r * 2, 5, 0.3, 0, 0);
  return texture(c);
}

/** Fine bead-blast grain as a tangent-space normal map. */
export function grainNormal(size = 256) {
  const rnd = mulberry32(13);
  const height = new Float32Array(size * size);
  for (let i = 0; i < height.length; i++) height[i] = rnd();
  const data = new Uint8Array(size * size * 4);
  const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)]!;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      data[i] = 127 + (at(x - 1, y) - at(x + 1, y)) * 70;
      data[i + 1] = 127 + (at(x, y - 1) - at(x, y + 1)) * 70;
      data[i + 2] = 255;
      data[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** Circuit board: routed traces, key contacts and silkscreen, plus a matching metalness mask. */
export function boardTextures() {
  const [c, g] = canvas(W, H);
  const [m, gm] = canvas(W / 2, H / 2);
  gm.scale(0.5, 0.5);
  const rnd = mulberry32(1307);

  g.fillStyle = '#0b3b36';
  g.fillRect(0, 0, W, H);
  gm.fillStyle = 'rgb(0,150,0)'; // G = roughness, B = metalness
  gm.fillRect(0, 0, W, H);

  // Traces walk on a grid and only ever turn by 45 degrees.
  g.lineCap = g.lineJoin = 'round';
  for (let i = 0; i < 150; i++) {
    let x = Math.round((rnd() * W) / 24) * 24;
    let y = Math.round((rnd() * H) / 24) * 24;
    let dir = Math.floor(rnd() * 8);
    const bundle = 1 + Math.floor(rnd() * 4);
    const steps = 4 + Math.floor(rnd() * 9);
    const path: [number, number][] = [[x, y]];
    for (let s = 0; s < steps; s++) {
      const len = (1 + Math.floor(rnd() * 5)) * 24;
      const a = (dir * Math.PI) / 4;
      x += Math.cos(a) * len;
      y += Math.sin(a) * len;
      path.push([x, y]);
      dir += rnd() < 0.5 ? 1 : -1;
    }
    for (let b = 0; b < bundle; b++) {
      g.strokeStyle = rnd() < 0.25 ? '#2f8e7c' : '#1b6a5e';
      g.lineWidth = 4;
      g.beginPath();
      path.forEach(([a, bY], n) => (n ? g.lineTo(a + b * 10, bY + b * 10) : g.moveTo(a + b * 10, bY + b * 10)));
      g.stroke();
      const [ex, ey] = path[path.length - 1]!;
      for (const ctx of [g, gm]) {
        ctx.fillStyle = ctx === g ? '#e9bd62' : 'rgb(0,70,255)';
        ctx.beginPath();
        ctx.arc(ex + b * 10, ey + b * 10, 5, 0, TAU);
        ctx.fill();
      }
      g.fillStyle = '#0b3b36';
      g.beginPath();
      g.arc(ex + b * 10, ey + b * 10, 2, 0, TAU);
      g.fill();
    }
  }

  // Interdigitated gold contacts, one pair under every key.
  for (const k of KEYS) {
    const r = k.sharp ? 0.11 : 0.15;
    const cy = k.sharp ? k.y : k.y;
    g.fillStyle = '#0b3b36';
    g.beginPath();
    g.arc(px(k.x), py(cy), (r + 0.035) * PPU, 0, TAU);
    g.fill();
    for (const ctx of [g, gm]) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(px(k.x), py(cy), r * PPU, 0, TAU);
      ctx.clip();
      ctx.fillStyle = ctx === g ? '#f0c56b' : 'rgb(0,60,255)';
      for (let i = -9; i < 9; i++) ctx.fillRect(px(k.x) + i * 17, py(cy) - 90, 11, 180);
      ctx.restore();
      ctx.lineWidth = 6;
      ctx.strokeStyle = ctx === g ? '#f0c56b' : 'rgb(0,60,255)';
      ctx.beginPath();
      ctx.arc(px(k.x), py(cy), (r + 0.012) * PPU, 0, TAU);
      ctx.stroke();
    }
  }

  g.fillStyle = '#e8fff7';
  g.font = `600 30px ${BODY_FONT}`;
  g.fillText('TINI ses kartı, rev. 13', px(-1.28), py(-1.07));
  g.font = `600 24px ${BODY_FONT}`;
  g.fillText('buraya kadar geldiysen merhaba :)', px(0.3), py(-1.07));

  return { map: texture(c, true), orm: texture(m) };
}

export function labelTexture(draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, w = 1024, h = 512) {
  const [c, g] = canvas(w, h);
  draw(g, w, h);
  return texture(c, true);
}

export function batteryLabel() {
  return labelTexture((g, w, h) => {
    g.fillStyle = '#d5dade';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ff5a36';
    g.fillRect(0, h * 0.74, w, h * 0.26);
    g.fillStyle = '#1b2430';
    g.font = `800 104px ${DISPLAY_FONT}`;
    g.fillText('18 saat', 56, 160);
    g.font = `500 40px ${BODY_FONT}`;
    g.fillText('Li-Po  3,7 V  2000 mAh', 60, 230);
    g.fillText('Delme, ısıtma, ağlatma.', 60, 290);
    g.fillStyle = '#fff';
    g.font = `700 44px ${BODY_FONT}`;
    g.fillText('+', w - 110, h * 0.9);
    g.fillText('−', w - 60, h * 0.9);
  });
}

/** Mask for the text moulded into the back cover. */
export function backMask() {
  return labelTexture(
    (g, w, h) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      (g as CanvasRenderingContext2D & { fontStretch?: string }).fontStretch = 'ultra-expanded';
      g.font = `900 250px ${DISPLAY_FONT}`;
      g.fillText('TINI', w / 2, h * 0.52);
      (g as CanvasRenderingContext2D & { fontStretch?: string }).fontStretch = 'normal';
      g.font = `600 50px ${BODY_FONT}`;
      g.fillText('Model 13. Dört vida, sıfır sır.', w / 2, h * 0.7);
      g.font = `500 38px ${BODY_FONT}`;
      g.fillText('Vidaları sök, tamir et, geri kapat.', w / 2, h * 0.82);
    },
    1536,
    800,
  );
}
