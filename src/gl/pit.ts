import * as THREE from 'three';
import type RAPIER_NS from '@dimforge/rapier3d-compat';
import { clamp, mulberry32 } from '../core/math';
import { FINISHES, FINISH_ORDER } from '../theme/finishes';
import { pentatonic } from '../audio/theory';
import { knurledCircle, looseSolid, roundedRect } from './device/geometry';
import { SHADOW_LAYER } from './softShadow';

type Rapier = typeof RAPIER_NS;

interface Kind {
  geo: THREE.BufferGeometry;
  material?: THREE.Material;
  colors: string[];
  count: number;
  /** Scale degree of the first body, so every kind has its own register. */
  note: number;
  collider: (R: Rapier, s: number) => RAPIER_NS.ColliderDesc;
}

interface Body {
  rigid: RAPIER_NS.RigidBody;
  mesh: THREE.InstancedMesh;
  index: number;
  midi: number;
}

const DEPTH = 1.25;

/**
 * A pit full of loose parts from all four finishes. Rapier (WASM) does the
 * physics and is only downloaded when the visitor gets close to this section.
 */
export class Pit {
  readonly group = new THREE.Group();
  onKnock: (midi: number, velocity: number, x: number, y: number) => void = () => {};
  ready = false;

  private R: Rapier | null = null;
  private world: RAPIER_NS.World | null = null;
  private events: RAPIER_NS.EventQueue | null = null;
  private walls: RAPIER_NS.Collider[] = [];
  private bodies: Body[] = [];
  private byCollider = new Map<number, Body>();
  private paddle: RAPIER_NS.RigidBody | null = null;
  private loading = false;
  private view = { w: 10, h: 6, s: 1.6 };
  private dropped = false;
  private wallPlane: THREE.Mesh;

  constructor(private faceTexture: THREE.Texture, private amount: number) {
    this.group.visible = false;
    this.wallPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.22, color: '#000' }));
    this.wallPlane.receiveShadow = true;
    this.wallPlane.position.z = -DEPTH - 0.05;
    this.group.add(this.wallPlane);
  }

  /** Resolves to true once, when the parts have just been built. */
  async load() {
    if (this.loading) return false;
    this.loading = true;
    const R = (await import('@dimforge/rapier3d-compat')).default;
    await R.init();
    this.R = R;
    this.world = new R.World({ x: 0, y: -16, z: 0 });
    this.events = new R.EventQueue(true);
    this.build();
    this.ready = true;
    return true;
  }

  resize(w: number, h: number, unit: number) {
    const s = unit * 0.178;
    const rescale = this.ready && Math.abs(s - this.view.s) / this.view.s > 0.12;
    this.view = { w, h, s };
    this.wallPlane.scale.set(w * 1.4, h * 1.6, 1);
    if (!this.ready) return;
    if (rescale) this.clear();
    if (rescale) this.build();
    else this.buildWalls();
  }

  private clear() {
    for (const b of this.bodies) this.world!.removeRigidBody(b.rigid);
    if (this.paddle) this.world!.removeRigidBody(this.paddle);
    new Set(this.bodies.map((b) => b.mesh)).forEach((m) => {
      this.group.remove(m);
      m.geometry.dispose();
      m.dispose();
    });
    this.bodies = [];
    this.byCollider.clear();
    this.dropped = false;
  }

  private buildWalls() {
    const R = this.R!;
    for (const c of this.walls) this.world!.removeCollider(c, false);
    const { w, h } = this.view;
    const t = 2;
    const wall = (x: number, y: number, z: number, hx: number, hy: number, hz: number) =>
      this.world!.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(0.5).setRestitution(0.3));
    this.walls = [
      wall(0, -h / 2 - t, 0, w, t, 6),
      wall(-w / 2 - t, h, 0, t, h * 4, 6),
      wall(w / 2 + t, h, 0, t, h * 4, 6),
      wall(0, h, -DEPTH - t, w, h * 4, t),
      wall(0, h, DEPTH + t, w, h * 4, t),
    ];
  }

  private kinds(): Kind[] {
    const pick = (roles: ('key' | 'sharp' | 'dial' | 'plate')[]) => FINISH_ORDER.flatMap((f) => roles.map((r) => FINISHES[f].parts[r]));
    const n = this.amount;
    return [
      {
        geo: looseSolid(roundedRect(0.42, 0.88, 0.21, 12), 0.205, 0.38, 0.12),
        colors: pick(['key', 'plate']), count: Math.round(n * 0.4), note: 5,
        collider: (R, s) => R.ColliderDesc.capsule(0.23 * s, 0.2 * s).setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }),
      },
      {
        geo: looseSolid(roundedRect(0.42, 0.42, 0.21, 12), 0.205, 0.36, 0.1),
        colors: pick(['sharp', 'dial']), count: Math.round(n * 0.27), note: 10,
        collider: (R, s) => R.ColliderDesc.roundCylinder(0.13 * s, 0.16 * s, 0.05 * s),
      },
      {
        geo: looseSolid(knurledCircle(0.46, 44, 5, (i) => (i > 6 && i < 11 ? 0.045 : 0)), 0.45, 0.34, 0.075, 0.03),
        colors: pick(['dial']), count: Math.round(n * 0.2), note: 0,
        collider: (R, s) => R.ColliderDesc.roundCylinder(0.12 * s, 0.41 * s, 0.05 * s),
      },
      {
        geo: this.screenGeometry(), material: this.screenMaterial(), colors: ['#ffffff'], count: Math.max(2, Math.round(n * 0.1)), note: 2,
        collider: (R, s) => R.ColliderDesc.roundCuboid(0.45 * s, 0.11 * s, 0.2 * s, 0.06 * s),
      },
    ];
  }

  /** The display module, still running, with both sides showing the face. */
  private screenGeometry() {
    const geo = looseSolid(roundedRect(1.02, 0.52, 0.13, 10), 0.13, 0.34, 0.05, 0).toNonIndexed();
    const p = geo.attributes.position as THREE.BufferAttribute;
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i += 3) {
      // Project the picture onto the two flat faces only; everything else samples the black border.
      const y = p.getY(i);
      const flat = Math.abs(y) > 0.165 && [1, 2].every((k) => Math.abs(p.getY(i + k) - y) < 1e-4);
      if (!flat) continue;
      for (let k = i; k < i + 3; k++) {
        uv[k * 2] = 0.5 + p.getX(k) / 0.96;
        uv[k * 2 + 1] = 0.5 - (p.getZ(k) * Math.sign(y)) / 0.46;
      }
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return geo;
  }

  private screenMaterial() {
    return new THREE.MeshPhysicalMaterial({
      color: '#0a0c10', emissive: '#fff', emissiveMap: this.faceTexture, emissiveIntensity: 1.1,
      roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05,
    });
  }

  private build() {
    const R = this.R!;
    const world = this.world!;
    const { w, h, s } = this.view;
    this.buildWalls();
    const rnd = mulberry32(5);
    const color = new THREE.Color();

    for (const kind of this.kinds()) {
      kind.geo.scale(s, s, s);
      const mat = kind.material ?? new THREE.MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.2 });
      const mesh = new THREE.InstancedMesh(kind.geo, mat, kind.count);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.layers.enable(SHADOW_LAYER);
      this.group.add(mesh);
      for (let i = 0; i < kind.count; i++) {
        mesh.setColorAt(i, color.set(kind.colors[i % kind.colors.length]!));
        const rigid = world.createRigidBody(
          R.RigidBodyDesc.dynamic()
            .setTranslation((rnd() - 0.5) * (w - 2 * s), h * 0.75 + rnd() * h * 1.9, (rnd() - 0.5) * 0.8)
            .setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6)))
            .setAngularDamping(0.4)
            .setLinearDamping(0.12)
            .setCcdEnabled(true),
        );
        const col = world.createCollider(
          kind.collider(R, s).setRestitution(0.38).setFriction(0.45).setDensity(1)
            .setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(60 * s ** 3),
          rigid,
        );
        const body: Body = { rigid, mesh, index: i, midi: pentatonic(kind.note + (i % 6), 60) };
        this.bodies.push(body);
        this.byCollider.set(col.handle, body);
      }
    }

    this.paddle = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 50, 0));
    world.createCollider(R.ColliderDesc.capsule(0.9, 0.42 * s).setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }).setRestitution(0.6), this.paddle);
  }

  /** Throws everything into the air. */
  burst() {
    for (const b of this.bodies) {
      b.rigid.setLinvel({ x: (Math.random() - 0.5) * 9, y: 7 + Math.random() * 8, z: (Math.random() - 0.5) * 3 }, true);
      b.rigid.setAngvel({ x: (Math.random() - 0.5) * 14, y: (Math.random() - 0.5) * 14, z: (Math.random() - 0.5) * 14 }, true);
    }
  }

  /**
   * @param offsetY how far the section's centre is above the screen's centre, in world units
   * @param pointer pointer on the z = 0 plane in world units, or null
   * @param shake vertical kick coming from the scroll velocity
   */
  update(dt: number, visible: boolean, offsetY: number, pointer: { x: number; y: number } | null, shake: number) {
    this.group.visible = visible && this.ready;
    if (!this.group.visible) return;
    this.group.position.y = offsetY;
    const world = this.world!;

    if (!this.dropped) {
      if (offsetY < -this.view.h * 0.55) return this.sync();
      this.dropped = true;
    }

    const target = pointer ? { x: pointer.x, y: pointer.y - offsetY, z: 0 } : { x: 0, y: 60, z: 0 };
    const at = this.paddle!.translation();
    // Arriving from off-screen must not slap everything across the room.
    if (Math.abs(at.y - target.y) > 20) this.paddle!.setTranslation(target, false);
    else this.paddle!.setNextKinematicTranslation(target);

    if (Math.abs(shake) > 0.02) {
      for (const b of this.bodies) {
        if (b.rigid.translation().y > this.view.h * 0.4) continue;
        const v = b.rigid.linvel();
        b.rigid.setLinvel({ x: v.x, y: v.y + shake, z: v.z }, true);
      }
    }

    world.timestep = clamp(dt, 1 / 240, 1 / 40);
    world.step(this.events!);
    this.events!.drainContactForceEvents((e) => {
      const b = this.byCollider.get(e.collider1()) ?? this.byCollider.get(e.collider2());
      if (!b) return;
      const speed = b.rigid.linvel();
      const v = Math.hypot(speed.x, speed.y, speed.z);
      if (v < 1.1) return;
      const p = b.rigid.translation();
      this.onKnock(b.midi, clamp(v / 9, 0.12, 1), p.x, p.y + offsetY);
    });
    this.sync();
  }

  private sync() {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);
    for (const b of this.bodies) {
      const t = b.rigid.translation();
      const r = b.rigid.rotation();
      b.mesh.setMatrixAt(b.index, m.compose(v.set(t.x, t.y, t.z), q.set(r.x, r.y, r.z, r.w), one));
      b.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
