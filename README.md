<div align="center">

# TINI

A pocket synthesizer you can play in the browser.<br>
The 3D model, the textures and every sound are made by code.

[Türkçe](README.tr.md)

<img src="docs/tini.webp" width="100%" alt="TINI: the page loads, the device comes apart, changes colour and ends up as a pile of loose parts">

</div>

TINI is a synthesizer that does not exist, and a product site for it that does. You scroll through the device, take it apart, change its colour, and play it with your keyboard, mouse or finger. The page downloads JavaScript, CSS, two typefaces and a favicon, and nothing else.

## Watch it with sound

https://github.com/user-attachments/assets/93e92202-4265-42c9-97e6-b5d12b96384c

The whole page in 52 seconds. It starts muted, so turn the sound on: everything you hear is TINI playing live, and its voice changes with its colour.

## The tour

### It plays from the first second

Press **A** to **K** (black keys: **W E T Y U**) anywhere on the page. The keys go down, the face sings with the real waveform, and a ripple crosses the background.

<img src="docs/intro.webp" width="100%" alt="The page loads, the device spins in and plays a few notes">

### It comes apart

Scroll, and six layers lift off one by one: keys, cover, membrane, board, battery, back.

<img src="docs/inside.webp" width="100%" alt="The device opens into six labelled layers">

### One dial, every tone

The dial moves the filter. The word behind it goes from wide and thin to narrow and heavy along with the sound.

<img src="docs/dial.webp" width="100%" alt="The dial turns and the word changes from soft to sharp">

### Four colours, four sounds

Vapur, Çay, Lodos and Gazoz. Each finish has its own synth voice, and the new colour washes over the old one.

<img src="docs/colours.webp" width="100%" alt="The device turns and changes between four finishes">

### Your turn

Play it yourself, or let it play its own tune in hicaz.

<img src="docs/play.webp" width="100%" alt="The device plays its demo tune by itself, then changes colour">

### Every part has its own sound

Throw the loose parts in the air and listen to them land.

<img src="docs/parts.webp" width="100%" alt="Keys, dials and screens fall into a pile and get thrown up again">

### It fits a phone, too

Portrait screens get their own camera path. Taps, slides across the keys and turning the dial all work by touch.

<p align="center"><img src="docs/phone.webp" width="270" alt="The same tour on a phone screen"></p>

## How it works

**The scroll film is data.** Every camera move is a keyframe in [`src/story/track.ts`](src/story/track.ts). A pure function samples that list for any scroll position, so scrolling back always gives the same picture. The stage then eases towards the sampled pose. There are separate tracks for landscape and portrait.

**Type sits behind and in front of the device.** The page is a stack: a background canvas, a layer of text, a transparent WebGL canvas, and another layer of text. The large words are real DOM text. A blurred height mask of the scene is drawn on top of them, which makes the device cast a soft shadow on the letters.

**The device is built from outlines.** Rounded rectangles are extruded, bevelled and lofted into keys, covers and a knurled dial. Labels, the circuit board and the battery sticker are drawn on 2D canvases. A finish change is a wipe inside the shaders, so half of the device can be blue while the other half is already pink.

**The sound is synthesized.** Four voices, a filter that follows the dial, a delay, and a reverb whose impulse response is generated on the spot, all with the Web Audio API. The same analyser drives the face, the header icon, the ribbon and the letters.

**Physics arrives late.** Rapier runs the pile of parts. It is by far the largest file, so it is only fetched when that section gets close.

| | gzipped |
| --- | --- |
| Everything needed for the first screen (JS) | 235 KB |
| Rapier, loaded on approach | 1.67 MB |

## Accessibility and fallbacks

- `prefers-reduced-motion` turns off smooth scrolling, text reveals, idle movement and pointer tilt.
- Every link and button works from the keyboard, the keys can be played from it, and there is a skip link to the playable section.
- A test checks that text on all twelve page colours has a contrast of at least 4.5:1.
- If frames get slow, the renderer lowers its resolution.
- Without WebGL the copy is still there to read.

## Run it

Needs Node 22 or newer.

```bash
npm install
npm run dev
```

| Command | |
| --- | --- |
| `npm run build` | type check and production build into `dist/` |
| `npm run preview` | serve the build |
| `npm test` | unit tests |

Open the page with `?debug` to get a `tini` object in the console. `tini.shot('kadran', 0.5)` jumps to the middle of the dial section.

## Deploy

[`deploy.yml`](.github/workflows/deploy.yml) tests and builds every push to `main`. Once **Settings → Pages → Source** is set to **GitHub Actions**, it publishes the site as well.

## Structure

```
src/
  audio/     voices, effects, the demo tune
  content/   all copy, Turkish and English
  gl/        renderer, device geometry, shaders, physics
  story/     scroll film: poses, keyframes, section logic
  theme/     finishes and page colours
  ui/        header, loader, text animation
```

Built with TypeScript, Three.js, GSAP, Lenis, Rapier and Vite. Typefaces: Anybody and Instrument Sans.

[Boost Software License 1.0](LICENSE)
