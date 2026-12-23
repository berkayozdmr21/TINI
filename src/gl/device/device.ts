import * as THREE from 'three';
import { damp, lerp, mulberry32, smoother, clamp, TAU } from '../../core/math';
import { FINISHES, type FinishId } from '../../theme/finishes';
import { finishMaterial, wipe } from '../materials';
import { Face } from './face';
import {
  capProfile, circlePath, concentricDots, dialGeometry, holeRect, knurledCircle, loft, pillCap, roundedRect, shapeRect, slab,
} from './geometry';
import { BLACK, BODY, DIAL, KEYS, KNOBS, LAYERS, LAYER_SPREAD, SCREEN, SPEAKER, WHITE, type KeySpec, type LayerId } from './layout';
import { backMask, batteryLabel, boardTextures, contactMask, grainNormal, printMask } from './textures';

interface KeyState {
  spec: KeySpec;
  mesh: THREE.Mesh;
  held: boolean;
  /** 0 up, 1 fully down. */
  depth: number;
  velocity: number;
}

export type Part = { kind: 'key'; midi: number } | { kind: 'dial' } | { kind: 'face' };

/** Remaps UVs to the front view, so flat artwork lines up with the geometry. */
function planarUV(geo: THREE.BufferGeometry, w: number, h: number, cx = 0, cy = 0) {
  const p = geo.attributes.position as THREE.BufferAttribute;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = (p.getX(i) - cx) / w + 0.5;
    uv[i * 2 + 1] = (p.getY(i) - cy) / h + 0.5;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

/** TINI itself. Every part is generated here; there is no model file. */
export class Device {
  readonly root = new THREE.Group();
  readonly layers = {} as Record<LayerId, THREE.Group>;
  readonly face = new Face();
  /** Meshes the pointer can hit. `userData.part` says what was touched. */
  readonly hit: THREE.Mesh[] = [];
  /** Where the strap is tied, in the back cover's space. */
  readonly strapAnchor = new THREE.Vector3(1.905, -1.155, -0.09);

  dial = 0.55;
  explode = 0;
  /** Index into LAYERS of the layer being talked about. Whatever sits in front of it moves out of the way. */
  focus = -1;

  private keys = new Map<number, KeyState>();
  private dialMesh!: THREE.Mesh;
  private knobMeshes: THREE.Mesh[] = [];
  private dialShown = 0.55;
  private lift = LAYERS.map(() => 0);
  private cone!: THREE.Mesh;
  private contact!: THREE.MeshBasicMaterial;
  private grain = grainNormal();
  private steel = new THREE.MeshPhysicalMaterial({ color: '#c9ced4', metalness: 1, roughness: 0.28 });
  private ink = new THREE.MeshPhysicalMaterial({ color: '#0a0c10', roughness: 0.5 });

  constructor() {
    for (const id of LAYERS) {
      const g = new THREE.Group();
      g.name = id;
      this.layers[id] = g;
      this.root.add(g);
    }
    this.buildBack();
    this.buildPower();
    this.buildBoard();
    this.buildMembrane();
    this.buildPlate();
    this.buildCaps();
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh && !o.userData.decal) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  }

  private add(layer: LayerId, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    this.layers[layer].add(m);
    return m;
  }

  private decal(layer: LayerId, geo: THREE.BufferGeometry, mat: THREE.Material, order: number) {
    const m = this.add(layer, geo, mat);
    m.userData.decal = true;
    m.renderOrder = order;
    return m;
  }

  private buildBack() {
    const { w, h, r, back, seam } = BODY;
    const shell = finishMaterial('shell', {
      roughness: 0.5, specularIntensity: 0.55, clearcoat: 0.12, clearcoatRoughness: 0.45,
      normalMap: this.grain, normalScale: new THREE.Vector2(0.22, 0.22),
    });
    const outer = loft(roundedRect(w, h, r, 22), capProfile(seam - 0.006 - back, 0.17, r, 0, 12, 4));
    outer.rotateY(Math.PI);
    outer.translate(0, 0, seam - 0.006);
    this.add('back', outer, shell);

    const wall = 0.085;
    const inner = loft(roundedRect(w, h, r, 22), [
      { d: 0, z: seam - 0.006 }, { d: wall, z: seam - 0.006 }, { d: wall + 0.004, z: seam - 0.02 },
      { d: wall + 0.004, z: -0.145 }, { d: r, z: -0.145 },
    ]);
    const innerMat = shell.clone();
    innerMat.onBeforeCompile = shell.onBeforeCompile;
    innerMat.customProgramCacheKey = shell.customProgramCacheKey;
    innerMat.flatShading = true;
    innerMat.normalMap = null;
    innerMat.customProgramCacheKey = () => 'finish-flat';
    this.add('back', inner, innerMat);

    // Ribs, screw posts and the four screws that hold everything together.
    for (const x of [-1.05, 0, 1.05]) {
      this.add('back', new THREE.BoxGeometry(0.03, 2.05, 0.06), innerMat, x, 0, -0.115);
    }
    const post = new THREE.CylinderGeometry(0.105, 0.12, 0.17, 28).rotateX(Math.PI / 2);
    const head = loft(roundedRect(0.17, 0.17, 0.085, 10), capProfile(0.03, 0.012, 0.085, 0, 4, 2));
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const x = sx * 1.66;
        const y = sy * 0.91;
        this.add('back', post, innerMat, x, y, -0.06);
        const front = this.add('back', head, this.steel, x, y, 0.022);
        front.rotation.z = sx * 0.6 + sy;
        for (const a of [0, Math.PI / 2]) {
          const slot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.022, 0.004), this.ink);
          slot.position.set(x, y, back - 0.016);
          slot.rotation.z = a + sx * 0.4 + sy;
          this.layers.back.add(slot);
        }
        const rear = this.add('back', head, this.steel, x, y, back + 0.014);
        rear.rotation.x = Math.PI;
      }
    }

    // Rubber feet and the moulded text.
    const foot = pillCap(1.1, 0.13, 0.035, 0);
    const rubber = finishMaterial('sharp', { roughness: 0.92, specularIntensity: 0.3 });
    for (const y of [-0.86, 0.86]) {
      const f = this.add('back', foot, rubber, 0, y, back + 0.004);
      f.rotation.x = Math.PI;
    }
    const label = new THREE.PlaneGeometry(2.3, 1.2);
    label.rotateY(Math.PI);
    label.translate(0, 0, back - 0.002);
    this.decal('back', label, finishMaterial('print', { alphaMap: backMask(), transparent: true, roughness: 0.5, depthWrite: false }), 2);

    // Ports along the top edge.
    const port = loft(roundedRect(0.27, 0.1, 0.05, 10), capProfile(0.012, 0.004, 0.05, 0, 3, 2));
    port.rotateX(-Math.PI / 2);
    this.add('back', port, this.steel, 0.55, h / 2 - 0.008, -0.06);
    const slot = loft(roundedRect(0.225, 0.062, 0.031, 10), capProfile(0.014, 0.002, 0.031, 0, 2, 2));
    slot.rotateX(-Math.PI / 2);
    this.add('back', slot, this.ink, 0.55, h / 2 - 0.006, -0.06);
    const jack = new THREE.TorusGeometry(0.05, 0.016, 12, 32).rotateX(Math.PI / 2);
    this.add('back', jack, this.steel, 1.0, h / 2, -0.06);
    this.add('back', new THREE.CylinderGeometry(0.045, 0.045, 0.01, 24), this.ink, 1.0, h / 2, -0.06);

    // Strap eyelet on the lower right corner.
    const eyelet = new THREE.TorusGeometry(0.075, 0.021, 14, 36);
    const e = this.add('back', eyelet, this.steel, 1.885, -1.135, -0.09);
    e.rotation.set(0, Math.PI / 2, 0);
    e.rotation.order = 'ZYX';
    e.rotation.z = Math.PI / 4;
  }

  private buildPower() {
    const battery = loft(roundedRect(1.95, 1.2, 0.09, 8), capProfile(0.105, 0.035, 0.09, 0, 6, 2));
    planarUV(battery, 1.95, 1.2);
    this.add('power', battery, new THREE.MeshPhysicalMaterial({ map: batteryLabel(), roughness: 0.38, metalness: 0.35 }), 0.62, -0.32, -0.138);

    // Driver: steel basket, rubber surround, paper cone.
    const basket = new THREE.LatheGeometry(
      [[0.001, -0.1], [0.17, -0.1], [0.18, -0.09], [0.18, -0.03], [0.3, 0.0], [0.4, 0.02], [0.41, 0.035], [0.4, 0.045], [0.34, 0.045]]
        .map(([x, y]) => new THREE.Vector2(x, y)), 64,
    ).rotateX(Math.PI / 2);
    this.add('power', basket, this.steel, SPEAKER.x, SPEAKER.y - 0.12, -0.04);
    const surround = new THREE.TorusGeometry(0.315, 0.03, 14, 64);
    this.add('power', surround, new THREE.MeshPhysicalMaterial({ color: '#15181c', roughness: 0.7 }), SPEAKER.x, SPEAKER.y - 0.12, 0.005);
    const cone = new THREE.LatheGeometry(
      [[0.001, 0.0], [0.06, -0.004], [0.095, -0.03], [0.1, -0.045], [0.2, -0.025], [0.3, 0.008]].map(([x, y]) => new THREE.Vector2(x, y)), 64,
    ).rotateX(Math.PI / 2);
    this.cone = this.add('power', cone, new THREE.MeshPhysicalMaterial({ color: '#2b3036', roughness: 0.6, clearcoat: 0.3, side: THREE.DoubleSide }), SPEAKER.x, SPEAKER.y - 0.12, 0.0);

    const wire = (color: string, off: number) => {
      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.35, -0.02 + off, -0.08), new THREE.Vector3(-0.62, 0.1 + off, -0.02),
        new THREE.Vector3(-0.72, 0.34 + off, -0.05), new THREE.Vector3(-1.0, 0.42 + off, -0.04),
      ]);
      this.add('power', new THREE.TubeGeometry(c, 40, 0.014, 8), new THREE.MeshPhysicalMaterial({ color, roughness: 0.45 }));
    };
    wire('#e5352b', 0);
    wire('#17191d', 0.05);
  }

  private buildBoard() {
    const outline = shapeRect(BODY.w - 0.24, BODY.h - 0.24, 0.33);
    outline.holes.push(circlePath(SPEAKER.x, SPEAKER.y - 0.12, 0.43));
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) outline.holes.push(circlePath(sx * 1.66, sy * 0.91, 0.12));
    const pcb = planarUV(slab(outline, -0.026, 0.012, 0.004), BODY.w, BODY.h);
    const { map, orm } = boardTextures();
    this.add('board', pcb, new THREE.MeshPhysicalMaterial({
      map, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, clearcoat: 0.55, clearcoatRoughness: 0.25,
    }));

    const chip = (x: number, y: number, w: number, h: number, name: string) => {
      const geo = loft(roundedRect(w, h, 0.02, 4), capProfile(0.05, 0.012, 0.02, 0, 3, 2));
      this.add('board', geo, new THREE.MeshPhysicalMaterial({ color: '#16181c', roughness: 0.42 }), x, y, 0.012).name = name;
      const pins = Math.floor(w / 0.05) - 1;
      const pin = new THREE.BoxGeometry(0.018, 0.045, 0.012);
      const inst = new THREE.InstancedMesh(pin, this.steel, pins * 2);
      const m = new THREE.Matrix4();
      for (let i = 0; i < pins; i++) {
        const px = x + (i - (pins - 1) / 2) * 0.05;
        inst.setMatrixAt(i * 2, m.makeTranslation(px, y + h / 2 + 0.014, 0.018));
        inst.setMatrixAt(i * 2 + 1, m.makeTranslation(px, y - h / 2 - 0.014, 0.018));
      }
      this.layers.board.add(inst);
    };
    chip(-0.45, 0.2, 0.36, 0.2, 'dsp');
    chip(0.72, 0.68, 0.24, 0.3, 'dac');
    chip(1.36, 0.02, 0.26, 0.14, 'amp');
    chip(0.24, 0.24, 0.22, 0.1, 'flash');

    // Loose resistors and capacitors, kept clear of contacts, chips and the display.
    const rnd = mulberry32(77);
    const small = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.052, 0.026, 0.022),
      new THREE.MeshPhysicalMaterial({ roughness: 0.4 }), 90,
    );
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    const zAxis = new THREE.Vector3(0, 0, 1);
    let n = 0;
    for (let guard = 0; n < 90 && guard < 4000; guard++) {
      const x = (rnd() - 0.5) * 3.5;
      const y = (rnd() - 0.5) * 2.0;
      const clear =
        KEYS.every((k) => Math.hypot(k.x - x, k.y - y) > 0.21) &&
        !(Math.abs(x - SCREEN.x) < 0.7 && Math.abs(y - SCREEN.y) < 0.38) &&
        Math.hypot(x - SPEAKER.x, y - SPEAKER.y + 0.12) > 0.5 &&
        Math.hypot(x - DIAL.x, y - DIAL.y) > 0.38;
      if (!clear) continue;
      q.setFromAxisAngle(zAxis, rnd() < 0.5 ? 0 : Math.PI / 2);
      small.setMatrixAt(n, m.compose(new THREE.Vector3(x, y, 0.022), q, one));
      small.setColorAt(n, new THREE.Color(rnd() < 0.45 ? '#c8b48d' : rnd() < 0.5 ? '#1b1e23' : '#8c6a4a'));
      n++;
    }
    this.layers.board.add(small);

    // Rotary encoder under the dial and two potentiometers.
    this.add('board', new THREE.BoxGeometry(0.44, 0.44, 0.09), this.steel, DIAL.x, DIAL.y, 0.055);
    this.add('board', new THREE.CylinderGeometry(0.06, 0.06, 0.16, 28).rotateX(Math.PI / 2), this.steel, DIAL.x, DIAL.y, 0.16);
    for (const k of KNOBS) this.add('board', new THREE.CylinderGeometry(0.03, 0.03, 0.16, 18).rotateX(Math.PI / 2), this.steel, k.x, k.y, 0.09);

    // Display module: it stays on the board, so the face keeps smiling when the cover lifts off.
    const frame = loft(roundedRect(SCREEN.w - 0.012, SCREEN.h - 0.012, SCREEN.r, 12), capProfile(0.155, 0.012, SCREEN.r, 0, 4, 2));
    this.add('board', frame, this.ink, SCREEN.x, SCREEN.y, 0.012);
    const glass = loft(roundedRect(SCREEN.w - 0.03, SCREEN.h - 0.03, SCREEN.r - 0.01, 12), capProfile(0.008, 0.004, SCREEN.r, 0, 3, 2));
    planarUV(glass, SCREEN.w - 0.03, SCREEN.h - 0.03);
    const screen = this.add('board', glass, new THREE.MeshPhysicalMaterial({
      color: '#000', emissive: '#fff', emissiveMap: this.face.texture, emissiveIntensity: 1.15,
      roughness: 0.12, specularIntensity: 0.25, clearcoat: 0.18, clearcoatRoughness: 0.03,
    }), SCREEN.x, SCREEN.y, 0.165);
    screen.userData.part = { kind: 'face' } satisfies Part;
    this.hit.push(screen);
  }

  private buildMembrane() {
    const mat = finishMaterial('membrane', {
      roughness: 0.55, transparent: true, opacity: 0.86, sheen: 1, sheenRoughness: 0.4, clearcoat: 0.2, clearcoatRoughness: 0.6,
    });
    const sheet = slab(shapeRect(3.72, 1.32, 0.28, 0, -0.44), 0.028, 0.046, 0.006);
    this.add('membrane', sheet, mat);
    const domeW = loft(roundedRect(WHITE.w - 0.07, WHITE.h - 0.12, (WHITE.w - 0.07) / 2, 12), capProfile(0.05, 0.04, 0.15, 0, 6, 3));
    const domeB = loft(roundedRect(0.22, 0.22, 0.11, 12), capProfile(0.05, 0.04, 0.105, 0, 6, 3));
    for (const k of KEYS) this.add('membrane', k.sharp ? domeB : domeW, mat, k.x, k.y, 0.044);
  }

  private buildPlate() {
    const { w, h, r, seam, face } = BODY;
    const bevel = 0.019;
    /** Every opening in the cover, `grow` wider on each side than the part that sits in it. */
    const openings = (grow: number) => {
      const holes = KEYS.map((k) => k.sharp
        ? circlePath(k.x, k.y, BLACK.r + grow)
        : holeRect(WHITE.w + grow * 2, WHITE.h + grow * 2, WHITE.w / 2 + grow, k.x, k.y));
      holes.push(holeRect(SCREEN.w + grow * 2, SCREEN.h + grow * 2, SCREEN.r + grow, SCREEN.x, SCREEN.y));
      holes.push(circlePath(SPEAKER.x, SPEAKER.y, SPEAKER.r + grow));
      holes.push(circlePath(DIAL.x, DIAL.y, 0.08 + grow));
      for (const k of KNOBS) holes.push(circlePath(k.x, k.y, 0.04 + grow));
      return holes;
    };
    const outline = shapeRect(w, h, r);
    outline.holes.push(...openings(0.006));

    const plate = finishMaterial('plate', {
      roughness: 0.46, specularIntensity: 0.5, clearcoat: 0.1, clearcoatRoughness: 0.35,
      normalMap: this.grain, normalScale: new THREE.Vector2(0.18, 0.18),
    });
    this.add('plate', slab(outline, seam + 0.008, face, bevel, 20), plate);

    // Dark gasket that closes the hairline gaps around the keys.
    const gasket = shapeRect(w - 0.2, h - 0.2, r - 0.1);
    gasket.holes.push(...openings(-0.03));
    this.add('plate', new THREE.ShapeGeometry(gasket, 16), this.ink, 0, 0, seam + 0.045);

    // Printed artwork and painted contact shadows, both cut with the same holes.
    const inset = shapeRect(w - 0.07, h - 0.07, r - 0.035);
    inset.holes.push(...openings(0.006 + bevel));
    const flat = planarUV(new THREE.ShapeGeometry(inset, 20), w, h);
    const contact = flat.clone().translate(0, 0, face + 0.0012);
    const print = flat.translate(0, 0, face + 0.0024);
    this.contact = new THREE.MeshBasicMaterial({
      color: '#07101c', alphaMap: contactMask(), transparent: true, opacity: 0.42, depthWrite: false, toneMapped: false,
    });
    this.decal('plate', contact, this.contact, 1);
    this.decal('plate', print, finishMaterial('print', { alphaMap: printMask(), transparent: true, roughness: 0.55, depthWrite: false }), 2);

    // Speaker grille with real, drilled holes over black cloth.
    const disc = new THREE.Shape();
    disc.absarc(0, 0, SPEAKER.r - 0.006, 0, TAU, false);
    for (const [x, y] of concentricDots(SPEAKER.r - 0.05, 0.062)) disc.holes.push(circlePath(x, y, 0.0195));
    const grille = slab(disc, 0, 0.03, 0, 8);
    this.add('plate', grille, finishMaterial('grille', { roughness: 0.42, clearcoat: 0.3 }), SPEAKER.x, SPEAKER.y, face - 0.045);
    this.add('plate', new THREE.CircleGeometry(SPEAKER.r, 48), this.ink, SPEAKER.x, SPEAKER.y, face - 0.062);
  }

  private buildCaps() {
    const white = pillCap(WHITE.w, WHITE.h, 0.19, 0.03, 0.045);
    const black = pillCap(BLACK.r * 2, BLACK.r * 2, 0.21, 0.026, 0.034);
    const gloss = { roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.18 };
    const key = finishMaterial('key', gloss);
    const sharp = finishMaterial('sharp', gloss);
    for (const spec of KEYS) {
      const mesh = this.add('caps', spec.sharp ? black : white, spec.sharp ? sharp : key, spec.x, spec.y, 0.085);
      mesh.userData.part = { kind: 'key', midi: spec.midi } satisfies Part;
      this.keys.set(spec.midi, { spec, mesh, held: false, depth: 0, velocity: 0 });
      this.hit.push(mesh);
    }

    this.dialMesh = this.add('caps', dialGeometry(DIAL.r, 0.21), finishMaterial('dial', { roughness: 0.34, clearcoat: 0.5, clearcoatRoughness: 0.25 }), DIAL.x, DIAL.y, BODY.face + 0.008);
    this.dialMesh.userData.part = { kind: 'dial' } satisfies Part;
    this.hit.push(this.dialMesh);

    const knob = loft(knurledCircle(KNOBS[0]!.r, 22, 6, (i) => (i < 6 ? 0.06 : 0)), capProfile(0.13, 0.02, 0.09, 0, 5, 3));
    const knobMat = finishMaterial('knob', { roughness: 0.36, clearcoat: 0.4 });
    const tick = new THREE.BoxGeometry(0.014, 0.07, 0.006);
    for (const k of KNOBS) {
      const mesh = this.add('caps', knob, knobMat, k.x, k.y, BODY.face + 0.006);
      const t = new THREE.Mesh(tick, finishMaterial('dial', { roughness: 0.5 }));
      t.position.set(0, 0.045, 0.131);
      mesh.add(t);
      mesh.rotation.z = -0.6;
      this.knobMeshes.push(mesh);
    }
  }

  press(midi: number) {
    const k = this.keys.get(midi);
    if (k) k.held = true;
  }

  release(midi: number) {
    const k = this.keys.get(midi);
    if (k) k.held = false;
  }

  keyWorld(midi: number, out: THREE.Vector3) {
    const k = this.keys.get(midi);
    if (!k) return this.root.getWorldPosition(out);
    return k.mesh.localToWorld(out.set(0, 0, 0.19));
  }

  /** World position of a point given in the assembled device's space, following its layer. */
  layerPoint(layer: LayerId, x: number, y: number, z: number, out: THREE.Vector3) {
    return this.layers[layer].localToWorld(out.set(x, y, z));
  }

  setFinish(id: FinishId) {
    this.face.color = FINISHES[id].screen;
    (this.dialMesh.material as THREE.MeshPhysicalMaterial).metalness = FINISHES[id].dialMetalness;
  }

  update(dt: number, now: number, wave: Float32Array | null, level: number) {
    for (const k of this.keys.values()) {
      // Damped spring: quick to go down, a small overshoot on the way up.
      const target = k.held ? 1 : 0;
      const stiffness = k.held ? 1900 : 900;
      const damping = k.held ? 80 : 30;
      const steps = 3;
      const h = Math.min(dt, 0.05) / steps;
      for (let i = 0; i < steps; i++) {
        k.velocity += ((target - k.depth) * stiffness - k.velocity * damping) * h;
        k.depth += k.velocity * h;
      }
      k.mesh.position.z = 0.085 - k.depth * 0.058;
    }

    this.dialShown = damp(this.dialShown, this.dial, 14, dt);
    this.dialMesh.rotation.z = lerp(2.356, -2.356, this.dialShown);
    this.knobMeshes.forEach((m, i) => (m.rotation.z = -0.6 + i * 1.3 + Math.sin(now * 0.4 + i) * 0.12));
    this.cone.position.z = level * 0.03;

    const n = LAYERS.length;
    LAYERS.forEach((id, i) => {
      // The front leaves first and the back last, so the stack unzips.
      const start = ((n - 1 - i) / (n - 1)) * 0.35;
      const e = smoother(clamp((this.explode - start) / 0.65));
      const lift = this.focus < 0 || i === this.focus ? 0 : i > this.focus ? 0.62 : -0.12;
      this.lift[i] = damp(this.lift[i]!, lift, 5, dt);
      this.layers[id].position.z = (LAYER_SPREAD[id] + this.lift[i]!) * e;
    });
    this.contact.opacity = 0.42 * (1 - clamp(this.explode * 6));
    const open = this.explode > 0.002;
    this.layers.power.visible = open;
    this.layers.membrane.visible = open;

    this.root.updateMatrixWorld();
    wipe.uDeviceInv.value.copy(this.root.matrixWorld).invert();
    this.face.update(now, dt, wave);
  }
}
