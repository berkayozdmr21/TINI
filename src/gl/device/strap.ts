import * as THREE from 'three';
import { TAU } from '../../core/math';
import { finishMaterial } from '../materials';

const NODES = 24;
const SIDES = 8;
const RADIUS = 0.036;

/** Wrist strap: a Verlet rope in world space whose two ends share one anchor on the device. */
export class Strap {
  readonly mesh: THREE.Mesh;
  private pos = Array.from({ length: NODES }, () => new THREE.Vector3());
  private prev = Array.from({ length: NODES }, () => new THREE.Vector3());
  private anchor = new THREE.Vector3();
  private ready = false;
  private carry = 0;
  private curve: THREE.CatmullRomCurve3;
  private rings: number;

  constructor() {
    this.curve = new THREE.CatmullRomCurve3(this.pos, false, 'centripetal');
    this.rings = NODES * 3;
    const geo = new THREE.BufferGeometry();
    const count = (this.rings + 1) * SIDES;
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const index: number[] = [];
    for (let i = 0; i < this.rings; i++) {
      for (let j = 0; j < SIDES; j++) {
        const a = i * SIDES + j;
        const b = i * SIDES + ((j + 1) % SIDES);
        index.push(a, b + SIDES, b, a, a + SIDES, b + SIDES);
      }
    }
    geo.setIndex(index);
    this.mesh = new THREE.Mesh(geo, finishMaterial('strap', { roughness: 0.75, sheen: 0.4, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
  }

  /** `length` runs from 0 (pulled into the case) to 1 (fully out). */
  update(anchor: THREE.Vector3, scale: number, length: number, dt: number, now: number) {
    const rest = (2.7 * scale * length) / (NODES - 1);
    const jump = this.anchor.distanceTo(anchor);
    if (!this.ready || jump > 1.4) {
      // Teleported (first frame or a jump link): hang the rope afresh instead of whipping it.
      this.pos.forEach((p, i) => {
        const t = i / (NODES - 1);
        const s = Math.sin(t * Math.PI);
        p.set(anchor.x - Math.sin(t * TAU) * 0.22 * scale, anchor.y - s * 1.2 * scale, anchor.z);
        this.prev[i]!.copy(p);
      });
      this.ready = true;
    }
    this.anchor.copy(anchor);

    const h = 1 / 120;
    this.carry = Math.min(this.carry + dt, 0.05);
    while (this.carry >= h) {
      this.carry -= h;
      this.step(h, rest, scale, length, now);
    }
    this.rebuild(scale);
  }

  private step(h: number, rest: number, scale: number, length: number, now: number) {
    const gravity = -13 * h * h;
    const wind = Math.sin(now * 0.9) * 0.5 * h * h;
    for (let i = 0; i < NODES; i++) {
      const p = this.pos[i]!;
      const q = this.prev[i]!;
      const vx = (p.x - q.x) * 0.985;
      const vy = (p.y - q.y) * 0.985;
      const vz = (p.z - q.z) * 0.985;
      q.copy(p);
      p.x += vx + wind;
      p.y += vy + gravity;
      p.z += vz;
    }
    for (let k = 0; k < 10; k++) {
      this.pin(scale);
      for (let i = 0; i < NODES - 1; i++) this.constrain(i, i + 1, rest);
      // Resist folding, so the cord reads as woven nylon and not as thread.
      for (let i = 1; i < NODES - 1; i++) {
        const a = this.pos[i - 1]!;
        const b = this.pos[i + 1]!;
        const p = this.pos[i]!;
        p.x += ((a.x + b.x) / 2 - p.x) * 0.075;
        p.y += ((a.y + b.y) / 2 - p.y) * 0.075;
        p.z += ((a.z + b.z) / 2 - p.z) * 0.075;
      }
      // Keep the two strands apart in a teardrop, so the loop never ties itself in a knot.
      for (let i = 1; i < NODES / 2 - 1; i++) {
        const a = this.pos[i]!;
        const b = this.pos[NODES - 1 - i]!;
        const gap = 0.46 * scale * length * Math.sin((i / (NODES / 2)) ** 1.3 * Math.PI);
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d >= gap) continue;
        const nx = d > 1e-3 ? dx / d : 1;
        const nz = d > 1e-3 ? dz / d : 0;
        const push = (gap - d) * 0.12;
        a.x -= nx * push;
        a.z -= nz * push;
        b.x += nx * push;
        b.z += nz * push;
      }
    }
    this.pin(scale);
  }

  private pin(scale: number) {
    const d = 0.03 * scale;
    this.pos[0]!.set(this.anchor.x - d, this.anchor.y, this.anchor.z);
    this.pos[NODES - 1]!.set(this.anchor.x + d, this.anchor.y, this.anchor.z);
  }

  private constrain(a: number, b: number, rest: number) {
    const p = this.pos[a]!;
    const q = this.pos[b]!;
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const dz = q.z - p.z;
    const len = Math.hypot(dx, dy, dz) || 1e-6;
    const k = ((len - rest) / len) * 0.5;
    p.x += dx * k;
    p.y += dy * k;
    p.z += dz * k;
    q.x -= dx * k;
    q.y -= dy * k;
    q.z -= dz * k;
  }

  private rebuild(scale: number) {
    const geo = this.mesh.geometry;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const nor = geo.attributes.normal as THREE.BufferAttribute;
    const c = new THREE.Vector3();
    const t = new THREE.Vector3();
    const u = new THREE.Vector3();
    const v = new THREE.Vector3();
    const side = new THREE.Vector3(0, 0, 1);
    for (let i = 0; i <= this.rings; i++) {
      const s = i / this.rings;
      this.curve.getPoint(s, c);
      this.curve.getTangent(s, t);
      u.crossVectors(t, side).normalize();
      v.crossVectors(u, t).normalize();
      for (let j = 0; j < SIDES; j++) {
        const a = (j / SIDES) * TAU;
        const nx = u.x * Math.cos(a) + v.x * Math.sin(a);
        const ny = u.y * Math.cos(a) + v.y * Math.sin(a);
        const nz = u.z * Math.cos(a) + v.z * Math.sin(a);
        const r = RADIUS * scale;
        pos.setXYZ(i * SIDES + j, c.x + nx * r, c.y + ny * r, c.z + nz * r);
        nor.setXYZ(i * SIDES + j, nx, ny, nz);
      }
    }
    pos.needsUpdate = nor.needsUpdate = true;
  }
}
