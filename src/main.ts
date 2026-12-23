import '@fontsource-variable/anybody/standard.css';
import '@fontsource-variable/instrument-sans/standard.css';
import './styles/main.css';

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import * as THREE from 'three';
import { Synth } from './audio/synth';
import { SITE } from './config';
import { bus } from './core/bus';
import { env } from './core/env';
import { KEYS } from './gl/device/layout';
import { bindKeyboard, Interaction } from './gl/interaction';
import { Stage } from './gl/stage';
import { Story } from './story/story';
import type { SectionId } from './story/track';
import { Theme } from './theme/controller';
import { FINISHES, FINISH_ORDER } from './theme/finishes';
import { Header, KeyNav } from './ui/header';
import { dict, paintText, t } from './ui/lang';
import { Loader } from './ui/loader';
import { buildReveals, clearReveals } from './ui/reveal';

gsap.registerPlugin(ScrollTrigger, SplitText);
history.scrollRestoration = 'manual';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

async function start() {
  paintText();
  const loader = new Loader(4);

  // Labels are drawn into textures, so the fonts have to be here first.
  await Promise.allSettled([
    document.fonts.load('900 64px "Anybody Variable"', 'TINI ÇŞĞı'),
    document.fonts.load('600 30px "Instrument Sans Variable"', 'yankı ş'),
  ]);
  await loader.step();

  const synth = new Synth();
  const stage = new Stage($<HTMLCanvasElement>('gl'), $<HTMLCanvasElement>('bg'), synth);
  await loader.step();
  stage.resize();
  stage.compile();
  await loader.step();

  const theme = new Theme(stage, synth);
  const story = new Story(stage, synth, theme);
  const header = new Header(synth);
  const lenis = new Lenis({ autoRaf: false, lerp: env.reducedMotion ? 1 : 0.105, wheelMultiplier: 0.95 });
  lenis.on('scroll', ScrollTrigger.update);

  const go = (id: SectionId, immediate = false) => {
    const to = story.landing(id);
    const far = Math.abs(to - lenis.scroll) / innerHeight;
    lenis.scrollTo(to, { immediate: immediate || env.reducedMotion, duration: Math.min(3.2, 1.1 + far * 0.09), easing: (x) => 1 - (1 - x) ** 4 });
  };
  const nav = new KeyNav(synth, (id) => go(id as SectionId));
  document.querySelectorAll<HTMLElement>('[data-go]').forEach((el) =>
    el.addEventListener('click', (e) => {
      e.preventDefault();
      go(el.dataset.go as SectionId);
    }),
  );

  new Interaction(stage, synth, (v) => story.turnDial(v));
  bindKeyboard(synth, new Map(KEYS.map((k) => [k.code, k.midi])));

  // Sound to picture: every note presses its key, moves the face and rolls across the page.
  const at = new THREE.Vector3();
  bus.on('noteon', ({ midi, velocity, source }) => {
    if (source === 'pit') return;
    stage.device.press(midi);
    stage.device.face.sing(velocity);
    if (!stage.device.root.visible) return;
    const p = stage.project(stage.device.keyWorld(midi, at));
    stage.background.ripple(p.x / stage.width, 1 - p.y / stage.height, 0.35 + velocity * 0.65);
  });
  bus.on('noteoff', ({ midi }) => stage.device.release(midi));
  stage.pit.onKnock = (midi, velocity, x, y) => {
    synth.knock(midi, velocity);
    if (velocity > 0.45) stage.background.ripple(0.5 + x / stage.viewW, 0.5 + y / stage.viewH, velocity * 0.5);
  };

  // Playground controls
  const songBtn = $<HTMLButtonElement>('songBtn');
  const paintSong = () => {
    songBtn.setAttribute('aria-pressed', String(synth.playing));
    songBtn.firstElementChild!.textContent = t(synth.playing ? 'play.stop' : 'play.song');
  };
  songBtn.addEventListener('click', () => synth.toggleSong());
  bus.on('song', paintSong);
  document.addEventListener('visibilitychange', () => document.hidden && synth.stopSong());

  const swatches = FINISH_ORDER.map((id, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.style.setProperty('--shell', FINISHES[id].parts.plate);
    b.style.setProperty('--dot', FINISHES[id].parts.dial);
    b.addEventListener('click', (e) => {
      const r = b.getBoundingClientRect();
      synth.unlock();
      story.pickFinish(id, { x: r.x + r.width / 2, y: r.y + r.height / 2 });
      if (!synth.playing) arpeggio();
      e.stopPropagation();
    });
    b.addEventListener('keydown', (e) => {
      const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      const next = swatches[(i + step + 4) % 4]!;
      next.focus();
      next.click();
    });
    $('swatches').append(b);
    return b;
  });
  const paintSwatches = () =>
    swatches.forEach((b, i) => {
      const id = FINISH_ORDER[i]!;
      const on = theme.finish === id;
      b.setAttribute('aria-checked', String(on));
      b.setAttribute('aria-label', dict().finishes[id].name);
      b.title = dict().finishes[id].name;
      b.tabIndex = on ? 0 : -1;
    });
  bus.on('finish', ({ id }) => {
    paintSwatches();
    if (story.section === 'renkler' || story.section === 'cal') stage.device.face.say(dict().finishes[id].name.toLocaleLowerCase('tr'), 1.5, gsap.ticker.time);
  });
  paintSwatches();

  /** Four quick notes that show off the current voice. */
  let arp: number[] = [];
  function arpeggio() {
    arp.forEach(clearTimeout);
    arp = [62, 66, 69, 72].map((m, i) => window.setTimeout(() => synth.tap(m, 0.7 + i * 0.08, 'demo', i === 3 ? 0.6 : 0.2), i * 130));
  }
  $('colorPlay').addEventListener('click', () => (synth.unlock(), arpeggio()));
  $('burst').addEventListener('click', () => (synth.unlock(), stage.pit.burst()));

  if (SITE.repo) {
    const link = $<HTMLAnchorElement>('repo');
    link.href = SITE.repo;
    link.hidden = false;
  }

  bus.on('lang', () => {
    clearReveals();
    paintText();
    story.buildCopy();
    nav.paint();
    paintSong();
    paintSwatches();
    buildReveals();
    layout();
    stage.device.face.say(dict().hello, 1.4, gsap.ticker.time);
  });

  function layout() {
    stage.resize();
    story.measure();
    ScrollTrigger.refresh();
  }
  let width = innerWidth;
  let height = innerHeight;
  addEventListener('resize', () => {
    // Mobile browsers fire resize when the address bar slides away; ignore those.
    const barOnly = env.touch && innerWidth === width && Math.abs(innerHeight - height) < 140;
    if (barOnly) return;
    width = innerWidth;
    height = innerHeight;
    layout();
  });

  buildReveals();
  layout();
  const hash = location.hash.slice(1) as SectionId;
  if (hash && document.getElementById(hash)) go(hash, true);

  const frame = (now: number, raw: number) => {
    const dt = Math.min(raw, 0.05);
    lenis.raf(now * 1000);
    synth.read();
    story.update(lenis.scroll, lenis.velocity * 60, dt);
    nav.setCurrent(story.section === 'son' ? 'kunye' : story.section);
    stage.update(dt, now, raw);
    header.update(now);
  };
  frame(0, 1 / 60);
  stage.snap();
  frame(0.02, 1 / 60);
  await loader.step();

  document.body.classList.remove('is-loading');
  loader.leave();
  const quick = env.reducedMotion || lenis.scroll > innerHeight;
  gsap.fromTo(stage.intro, { value: 0 }, { value: 1, duration: quick ? 0.01 : 2.1, ease: 'expo.out', delay: quick ? 0 : 0.55 });
  if (!quick) {
    gsap.from('.word span', { y: innerHeight * 0.88, duration: 1.5, ease: 'expo.out', stagger: 0.07, delay: 0.35, clearProps: 'transform' });
    gsap.from('.hero__foot > *', { y: 60, opacity: 0, duration: 1.2, ease: 'expo.out', stagger: 0.12, delay: 1.1 });
    gsap.delayedCall(1.7, () => stage.device.face.say(dict().hello, 1.5, gsap.ticker.time));
  }

  gsap.ticker.lagSmoothing(0);
  gsap.ticker.add((time, delta) => frame(time, delta / 1000));

  if (env.debug) {
    // Jump to any moment of the page and let the springs settle: tini.shot('kadran', 0.5)
    const shot = (id: SectionId, p: number, frames = 120) => {
      lenis.scrollTo(story.at(id, p), { immediate: true, force: true });
      for (let i = 0; i < frames; i++) frame(gsap.ticker.time + i / 60, 1 / 60);
      return scrollY;
    };
    Object.assign(window, { tini: { stage, story, theme, synth, lenis, go, gsap, frame, shot } });
  }
}

start().catch((error: unknown) => {
  console.error(error);
  // Without WebGL the copy still has to be readable.
  document.getElementById('loader')?.remove();
  document.body.classList.replace('is-loading', 'is-plain');
  $('wordmark').textContent = 'TINI';
  document.querySelector('.hero__hint')!.textContent = t('plain');
});
