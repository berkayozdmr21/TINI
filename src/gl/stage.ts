import * as THREE from 'three';
import { env } from '../core/env';
import { clamp, damp } from '../core/math';
import { REST, type Pose } from '../story/pose';
import type { Synth } from '../audio/synth';
import { Background } from './background';
import { Device } from './device/device';
import { Strap } from './device/strap';
import { studioEnvironment } from './materials';
import { Pit } from './pit';
import { Ribbon } from './ribbon';
import { SHADOW_LAYER, SoftShadow } from './softShadow';

const DISTANCE = 13;
const FOV = 26;

/** Owns the renderer and turns a Pose into pixels. Knows nothing about sections or copy. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
  readonly device = new Device();
  readonly strap = new Strap();
  readonly ribbon = new Ribbon();
  readonly pit: Pit;
  readonly shadow = new SoftShadow();
  readonly background: Background;

  /** Where the scroll position says things should be. */
  readonly target: Pose = { ...REST };
  /** Where they are right now. */
  readonly pose: Pose = { ...REST };
  /** Pointer in -1..1, y up. `inside` is false until the pointer has moved. */
  readonly pointer = { x: 0, y: 0, inside: false };
  /** Extra rotation from the visitor grabbing the device. */
  readonly spin = { x: 0, y: 0, vx: 0, vy: 0, held: false };
  readonly pitState = { visible: false, offset: 0, shake: 0 };
  /** Entrance animation: 0 off stage, 1 landed. */
  intro = { value: 0 };

  width = 1;
  height = 1;
  viewW = 1;
  viewH = 1;
  unit = 1;

  private sun = new THREE.DirectionalLight('#fff7ec', 2.5);
  private rim = new THREE.DirectionalLight('#dfeaff', 0.8);
  private eased = { x: 0, y: 0 };
  private tmp = new THREE.Vector3();
  private maxRatio = env.touch ? 1.6 : 2;
  private ratio = 1;
  private slow = 0;

  constructor(private canvas: HTMLCanvasElement, bg: HTMLCanvasElement, private synth: Synth) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.background = new Background(bg);

    this.scene.environment = studioEnvironment(this.renderer);
    this.scene.environmentIntensity = 0.62;

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(env.touch ? 1024 : 2048);
    this.sun.shadow.radius = 4;
    this.sun.shadow.normalBias = 0.012;
    this.sun.shadow.bias = -0.0006;
    this.scene.add(this.sun, this.sun.target, this.rim);
    this.rim.position.set(5, -2, 4);

    this.pit = new Pit(this.device.face.texture, env.touch ? 26 : 44);
    this.scene.add(this.shadow.plane, this.device.root, this.strap.mesh, this.ribbon.mesh, this.pit.group);
    this.device.root.traverse((o) => {
      if (!o.userData.decal) o.layers.enable(SHADOW_LAYER);
    });
    this.strap.mesh.layers.enable(SHADOW_LAYER);
    this.camera.position.z = DISTANCE;
  }

  resize() {
    this.width = this.canvas.clientWidth || innerWidth;
    this.height = this.canvas.clientHeight || innerHeight;
    this.ratio = Math.min(devicePixelRatio, this.maxRatio);
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    this.viewH = 2 * DISTANCE * Math.tan((FOV * Math.PI) / 360);
    this.viewW = this.viewH * this.camera.aspect;
    this.unit = Math.min(this.viewW, this.viewH * 1.5);
    this.background.resize(this.width, this.height);
    const wall = (DISTANCE + 1.5) / DISTANCE;
    this.shadow.resize(this.viewW * wall, this.viewH * wall);
    this.pit.resize(this.viewW, this.viewH, this.unit);
  }

  get portrait() {
    return this.width / this.height < 0.85;
  }

  /** World position to CSS pixels. */
  project(v: THREE.Vector3) {
    this.tmp.copy(v).project(this.camera);
    return { x: (this.tmp.x * 0.5 + 0.5) * this.width, y: (0.5 - this.tmp.y * 0.5) * this.height };
  }

  /** Jumps straight to the target pose. Used on load and by reduced motion. */
  snap() {
    Object.assign(this.pose, this.target);
  }

  compile() {
    this.device.explode = 1;
    this.device.update(0.016, 0, null, 0);
    this.ribbon.mesh.visible = true;
    this.renderer.compile(this.scene, this.camera);
  }

  /** Fetches the physics engine and compiles the parts ahead of time, so the first throw does not stutter. */
  async loadPit() {
    if (await this.pit.load()) await this.renderer.compileAsync(this.pit.group, this.camera, this.scene);
  }

  /** `raw` is the real frame time; `dt` is the same value clamped for the simulations. */
  update(dt: number, now: number, raw = dt) {
    const p = this.pose;
    const lambda = env.reducedMotion ? 60 : 11;
    for (const k of Object.keys(p) as (keyof Pose)[]) p[k] = damp(p[k], this.target[k], lambda, dt);

    this.eased.x = damp(this.eased.x, this.pointer.x, 5, dt);
    this.eased.y = damp(this.eased.y, this.pointer.y, 5, dt);
    const still = env.reducedMotion ? 0 : 1;

    // Spin left behind by a grab: glides, then a soft spring brings the device home.
    const spin = this.spin;
    if (!spin.held) {
      spin.vx = damp(spin.vx - spin.x * 14 * dt, 0, 3.4, dt);
      spin.vy = damp(spin.vy - spin.y * 14 * dt, 0, 3.4, dt);
      spin.x += spin.vx * dt;
      spin.y += spin.vy * dt;
    }

    const root = this.device.root;
    const arrive = this.intro.value;
    const scale = (p.s * this.unit) / 4;
    root.scale.setScalar(scale * (0.72 + 0.28 * arrive));
    root.rotation.set(
      p.rx + (-this.eased.y * 0.13 * p.tilt + Math.sin(now * 0.7) * 0.02 * p.float) * still + spin.x + (1 - arrive) * 1.1,
      p.ry + (this.eased.x * 0.2 * p.tilt + Math.sin(now * 0.53) * 0.035 * p.float) * still + spin.y - (1 - arrive) * 2.6,
      p.rz + Math.sin(now * 0.41) * 0.012 * p.float * still,
    );
    const focus = this.tmp.set(p.fx, p.fy, 0).multiplyScalar(scale).applyEuler(root.rotation);
    root.position.set(
      (p.x * this.viewW) / 2 - focus.x,
      (p.y * this.viewH) / 2 - focus.y + Math.sin(now * 0.9) * 0.055 * p.float * still - (1 - arrive) * this.viewH * 0.95,
      -focus.z,
    );
    root.visible = Math.abs(root.position.y) < this.viewH * 1.1 + scale;

    this.device.explode = p.explode;
    const face = this.device.face;
    face.sleep = p.sleep;
    face.look.x = clamp(this.eased.x - (p.x || 0), -1, 1);
    face.look.y = clamp(this.eased.y - (p.y || 0), -1, 1);
    if (root.visible || this.pitState.visible) this.device.update(dt, now, this.synth.wave, this.synth.level);

    // The strap is tied to the back cover but lives in world space.
    const strapOn = p.strap > 0.04 && root.visible;
    this.strap.mesh.visible = strapOn;
    if (strapOn) {
      const a = this.device.layers.back.localToWorld(new THREE.Vector3().copy(this.device.strapAnchor));
      this.strap.update(a, root.scale.x, p.strap, dt, now);
    }

    const r = this.ribbon.uniforms;
    this.ribbon.mesh.visible = p.ribbon > 0.002;
    r.uReveal.value = p.ribbon * 1.05;
    r.uLen.value = this.viewW * 0.72;
    r.uR.value = this.unit * 0.0155;
    r.uCycles.value = this.portrait ? 1.3 : 2.4;
    r.uAmp.value = this.viewH * (0.115 + this.synth.level * 0.07);
    r.uCut.value = damp(r.uCut.value, this.device.dial, 12, dt);
    r.uPhase.value += dt * (env.reducedMotion ? 0.2 : 1.6);
    this.ribbon.mesh.position.set(0, -this.viewH * 0.2, -1.2);

    const pit = this.pitState;
    const hand = this.pointer.inside ? { x: (this.pointer.x * this.viewW) / 2, y: (this.pointer.y * this.viewH) / 2 } : null;
    this.pit.update(dt, pit.visible, pit.offset, hand, pit.shake);
    pit.shake = 0;

    // One shadow map, always wrapped tightly around whatever is on stage.
    const onPit = this.pit.group.visible && !root.visible;
    const centre = onPit ? this.pit.group.position : root.position;
    const span = onPit ? Math.max(this.viewW, this.viewH) * 0.62 : scale * (2.7 + p.explode * 1.2);
    this.sun.target.position.copy(centre);
    this.sun.position.set(centre.x - 3.6, centre.y + 6.2, centre.z + 8);
    const cam = this.sun.shadow.camera;
    if (Math.abs(cam.right - span) > 0.01) {
      cam.left = cam.bottom = -span;
      cam.right = cam.top = span;
      cam.near = 0.5;
      cam.far = 26;
      cam.updateProjectionMatrix();
    }

    const at = this.project(centre);
    this.background.light.x = damp(this.background.light.x, at.x / this.width, 6, dt);
    this.background.light.y = damp(this.background.light.y, 1 - at.y / this.height, 6, dt);
    this.background.level = this.synth.level;
    this.background.render(now);

    this.shadow.opacity = onPit ? 0.4 : p.shadow * arrive;
    this.shadow.render(this.renderer, this.scene);
    this.renderer.render(this.scene, this.camera);
    this.watchFrameRate(raw);
  }

  /** Trades resolution for smoothness on machines that cannot keep up. */
  private watchFrameRate(dt: number) {
    if (document.hidden || dt > 0.2) return;
    this.slow = damp(this.slow, dt > 1 / 42 ? 1 : 0, 0.8, dt);
    if (this.slow > 0.75 && this.ratio > 1) {
      this.maxRatio = Math.max(1, this.ratio - 0.35);
      this.ratio = Math.min(devicePixelRatio, this.maxRatio);
      this.renderer.setPixelRatio(this.ratio);
      this.renderer.setSize(this.width, this.height, false);
      this.slow = 0;
    }
  }
}
