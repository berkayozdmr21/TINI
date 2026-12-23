import * as THREE from 'three';
import { FINISHES, type FinishId, type Role } from '../theme/finishes';

/** Shared by every finish material, so one tween recolours the whole device in a single sweep. */
export const wipe = {
  uWipe: { value: 0 },
  uDeviceInv: { value: new THREE.Matrix4() },
  uEdge: { value: new THREE.Color('#ffffff') },
};

interface Slot {
  from: { value: THREE.Color };
  to: { value: THREE.Color };
}
const slots = new Map<Role, Slot>();

function slot(role: Role): Slot {
  let s = slots.get(role);
  if (!s) {
    const c = new THREE.Color(FINISHES.vapur.parts[role]);
    s = { from: { value: c.clone() }, to: { value: c.clone() } };
    slots.set(role, s);
  }
  return s;
}

/** Point every role at the next finish. Whatever was half-way becomes the new start. */
export function beginWipe(id: FinishId) {
  for (const [role, s] of slots) {
    if (wipe.uWipe.value > 0.5) s.from.value.copy(s.to.value);
    s.to.value.set(FINISHES[id].parts[role]);
  }
  wipe.uEdge.value.set(FINISHES[id].screen);
  wipe.uWipe.value = 0;
}

export function endWipe() {
  for (const s of slots.values()) s.from.value.copy(s.to.value);
  wipe.uWipe.value = 0;
}

/** A physical material whose base colour follows the current finish. */
export function finishMaterial(role: Role, params: THREE.MeshPhysicalMaterialParameters = {}) {
  const mat = new THREE.MeshPhysicalMaterial(params);
  const s = slot(role);
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, wipe, { uFrom: s.from, uTo: s.to });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 uDeviceInv;\nvarying vec3 vDevicePos;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 dp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          dp = instanceMatrix * dp;
        #endif
        vDevicePos = (uDeviceInv * modelMatrix * dp).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uFrom;
        uniform vec3 uTo;
        uniform vec3 uEdge;
        uniform float uWipe;
        varying vec3 vDevicePos;
        float wipeEdge;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float sweep = vDevicePos.x * 0.8 + vDevicePos.y * 0.55 + sin(vDevicePos.y * 5.0 + vDevicePos.x * 2.0) * 0.07;
        float front = mix(-2.6, 2.6, uWipe);
        float covered = 1.0 - smoothstep(front - 0.02, front + 0.02, sweep);
        wipeEdge = smoothstep(front - 0.2, front, sweep) * covered * step(0.001, uWipe);
        diffuseColor.rgb *= mix(uFrom, uTo, covered);`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uEdge * wipeEdge * 1.4;');
  };
  mat.customProgramCacheKey = () => 'finish';
  return mat;
}

/** Studio made of soft boxes. Baked once into a PMREM and used for all reflections. */
export function studioEnvironment(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  const room = new THREE.Mesh(
    new THREE.SphereGeometry(20, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader:
        'varying vec3 vP; void main(){ float t = vP.y*.5+.5; vec3 c = mix(vec3(.16,.17,.2), vec3(.62,.64,.68), smoothstep(.1,.95,t)); gl_FragColor = vec4(c,1.); }',
    }),
  );
  scene.add(room);

  const box = (w: number, h: number, intensity: number, pos: [number, number, number], tint = '#ffffff') => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(intensity), side: THREE.DoubleSide }),
    );
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  box(12, 6, 7, [-4, 11, 7]);
  box(3, 14, 5, [-13, 2, 3], '#f2f6ff');
  box(2, 12, 6, [13, 3, 2], '#fff6ea');
  box(9, 1.2, 5, [4, 5, 13]);
  box(14, 3, 1.4, [0, -11, 5], '#eef3ff');

  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(scene, 0.025);
  pmrem.dispose();
  scene.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  });
  return target.texture;
}
