import * as THREE from 'three';
import { TAU } from '../core/math';
import { finishMaterial } from './materials';

const SEG = 520;
const SIDES = 14;

/**
 * A single fat oscilloscope line. The dial's filter value decides how many
 * harmonics survive, so the shape on screen is the shape you hear.
 */
export class Ribbon {
  readonly mesh: THREE.Mesh;
  readonly uniforms = {
    uCut: { value: 0.3 },
    uAmp: { value: 0.7 },
    uLen: { value: 6 },
    uR: { value: 0.1 },
    uPhase: { value: 0 },
    uReveal: { value: 0 },
    uCycles: { value: 2.6 },
  };

  constructor() {
    const t = new Float32Array((SEG + 1) * SIDES);
    const a = new Float32Array((SEG + 1) * SIDES);
    const index: number[] = [];
    for (let i = 0; i <= SEG; i++) {
      for (let j = 0; j < SIDES; j++) {
        t[i * SIDES + j] = i / SEG;
        a[i * SIDES + j] = (j / SIDES) * TAU;
        if (i < SEG) {
          const p = i * SIDES + j;
          const q = i * SIDES + ((j + 1) % SIDES);
          index.push(p, q + SIDES, q, p, p + SIDES, q + SIDES);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(t.length * 3), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(t.length * 3), 3));
    geo.setAttribute('aT', new THREE.BufferAttribute(t, 1));
    geo.setAttribute('aA', new THREE.BufferAttribute(a, 1));
    geo.setIndex(index);

    const mat = finishMaterial('key', { roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.15, side: THREE.DoubleSide });
    const base = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader, renderer) => {
      base.call(mat, shader, renderer);
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute float aT; attribute float aA;
          uniform float uCut, uAmp, uLen, uR, uPhase, uReveal, uCycles;
          float osc(float p){
            float s = 0.0;
            float top = mix(1.0, 11.0, uCut * uCut);
            for (int n = 1; n <= 11; n++) {
              float k = float(n);
              float keep = 1.0 - smoothstep(top - 0.9, top + 1.6, k);
              float sigma = k < 1.5 ? 1.0 : sin(3.14159 * k / 13.0) / (3.14159 * k / 13.0);
              s += sin(p * k) / k * keep * sigma;
            }
            return s;
          }
          vec3 centre(float t){
            float x = t * 2.0 - 1.0;
            float env = 0.55 + 0.45 * cos(x * 2.2);
            return vec3(x * uLen, osc(x * uCycles * 6.28318 - uPhase) * uAmp * env, sin(x * 2.6 + uPhase * 0.15) * 0.5);
          }`,
        )
        .replace(
          '#include <beginnormal_vertex>',
          `vec3 c0 = centre(aT);
          vec3 tangent0 = normalize(centre(aT + 0.0009) - centre(aT - 0.0009));
          vec3 side0 = normalize(cross(tangent0, vec3(0.0, 0.0, 1.0)));
          vec3 up0 = cross(side0, tangent0);
          vec3 objectNormal = side0 * cos(aA) + up0 * sin(aA);
          #ifdef USE_TANGENT
            vec3 objectTangent = vec3(tangent.xyz);
          #endif`,
        )
        .replace(
          '#include <begin_vertex>',
          `float grow = smoothstep(0.0, 0.012, uReveal - aT);
          vec3 transformed = c0 + objectNormal * uR * grow;`,
        );
    };
    mat.customProgramCacheKey = () => 'ribbon';
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
}
