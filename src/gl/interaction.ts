import * as THREE from 'three';
import { clamp } from '../core/math';
import { bus } from '../core/bus';
import type { Synth } from '../audio/synth';
import { BODY, DIAL, type LayerId } from './device/layout';
import type { Part } from './device/device';
import type { Stage } from './stage';

/** Pointer input on the 3D device: press keys, slide across them, turn the dial, or grab and spin. */
export class Interaction {
  private ray = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private blocker: THREE.Mesh;
  private mode: 'idle' | 'keys' | 'dial' | 'spin' = 'idle';
  private note: number | null = null;
  private last = { x: 0, y: 0, angle: 0 };

  constructor(private stage: Stage, private synth: Synth, private setDial: (v: number) => void) {
    // Invisible body, so keys cannot be played through the back cover.
    this.blocker = new THREE.Mesh(new THREE.BoxGeometry(BODY.w, BODY.h, BODY.face - BODY.back));
    this.blocker.position.z = (BODY.face + BODY.back) / 2;
    this.blocker.visible = false;
    stage.device.root.add(this.blocker);

    addEventListener('pointermove', this.move, { passive: true });
    addEventListener('pointerdown', this.down);
    addEventListener('pointerup', this.up);
    addEventListener('pointercancel', this.up);
    document.documentElement.addEventListener('pointerleave', () => (stage.pointer.inside = false));
  }

  private track(e: PointerEvent) {
    const { stage } = this;
    stage.pointer.x = (e.clientX / stage.width) * 2 - 1;
    stage.pointer.y = 1 - (e.clientY / stage.height) * 2;
    stage.pointer.inside = true;
  }

  private pick(e: PointerEvent): Part | 'body' | null {
    const { stage } = this;
    if (!stage.device.root.visible) return null;
    this.ndc.set((e.clientX / stage.width) * 2 - 1, 1 - (e.clientY / stage.height) * 2);
    this.ray.setFromCamera(this.ndc, stage.camera);
    const open = stage.pose.explode > 0.05;
    const list = open ? stage.device.hit : [...stage.device.hit, this.blocker];
    const hit = this.ray.intersectObjects(list, false)[0];
    if (!hit) return null;
    return hit.object === this.blocker ? 'body' : (hit.object.userData.part as Part);
  }

  private static onUi(e: Event) {
    return e.target instanceof Element && !!e.target.closest('a, button, input, [data-ui]');
  }

  private dialAngle(e: PointerEvent) {
    const layer: LayerId = 'caps';
    const c = this.stage.project(this.stage.device.layerPoint(layer, DIAL.x, DIAL.y, 0.3, new THREE.Vector3()));
    return Math.atan2(e.clientY - c.y, e.clientX - c.x);
  }

  private down = (e: PointerEvent) => {
    this.track(e);
    if (e.button !== 0 || Interaction.onUi(e)) return;
    const part = this.pick(e);
    if (!part) return;
    this.synth.unlock();
    this.last = { x: e.clientX, y: e.clientY, angle: 0 };
    if (part === 'body') {
      if (e.pointerType === 'mouse') {
        this.mode = 'spin';
        this.stage.spin.held = true;
      }
    } else if (part.kind === 'key') {
      this.mode = 'keys';
      this.play(part.midi);
    } else if (part.kind === 'dial') {
      this.mode = 'dial';
      this.last.angle = this.dialAngle(e);
      this.synth.setDrone(true);
    } else {
      this.stage.device.face.sing(1);
      this.synth.tap(74, 0.6, 'pointer');
      setTimeout(() => this.synth.tap(79, 0.7, 'pointer'), 110);
    }
    document.documentElement.classList.toggle('is-grabbing', this.mode === 'spin' || this.mode === 'dial');
  };

  private move = (e: PointerEvent) => {
    this.track(e);
    const dx = e.clientX - this.last.x;
    const dy = e.clientY - this.last.y;
    if (this.mode === 'keys') {
      const part = this.pick(e);
      if (part && part !== 'body' && part.kind === 'key') {
        if (part.midi !== this.note) this.play(part.midi);
      } else this.stop();
    } else if (this.mode === 'dial') {
      const a = this.dialAngle(e);
      let d = a - this.last.angle;
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      this.last.angle = a;
      this.setDial(clamp(this.stage.device.dial + d / 4.712));
    } else if (this.mode === 'spin') {
      const s = this.stage.spin;
      s.y += dx * 0.0075;
      s.x += dy * 0.0075;
      s.vy = dx * 0.35;
      s.vx = dy * 0.35;
      this.last.x = e.clientX;
      this.last.y = e.clientY;
    } else if (e.pointerType === 'mouse') {
      const part = Interaction.onUi(e) ? null : this.pick(e);
      const cursor = !part ? '' : part === 'body' ? 'grab' : part.kind === 'dial' ? 'grab' : 'pointer';
      if (document.documentElement.style.cursor !== cursor) document.documentElement.style.cursor = cursor;
    }
  };

  private up = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') this.stage.pointer.inside = false;
    this.stop();
    if (this.mode === 'dial') this.synth.setDrone(false);
    this.stage.spin.held = false;
    this.mode = 'idle';
    document.documentElement.classList.remove('is-grabbing');
  };

  private play(midi: number) {
    this.stop();
    this.note = midi;
    this.synth.noteOn(midi, 0.8, 'pointer');
  }

  private stop() {
    if (this.note !== null) this.synth.noteOff(this.note);
    this.note = null;
  }
}

/** Plays the synth from the computer keyboard. */
export function bindKeyboard(synth: Synth, codes: Map<string, number>) {
  const held = new Set<string>();
  addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select')) return;
    const midi = codes.get(e.code);
    if (midi === undefined) return;
    held.add(e.code);
    synth.unlock();
    synth.noteOn(midi, 0.8, 'keyboard');
  });
  const release = (code: string) => {
    const midi = codes.get(code);
    if (midi !== undefined && held.delete(code)) synth.noteOff(midi);
  };
  addEventListener('keyup', (e) => release(e.code));
  addEventListener('blur', () => [...held].forEach(release));
  bus.on('sound', ({ on }) => { if (!on) [...held].forEach(release); });
}
