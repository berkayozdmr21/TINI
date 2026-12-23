import { Color } from 'three';

const VERT = `#version 300 es
in vec2 p; out vec2 v; void main(){ v = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform vec3 uA, uB;
uniform float uWipe, uTime, uAspect, uLevel;
uniform vec2 uOrigin, uLight;
uniform vec4 uRip[8];
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 q = vec2(v.x * uAspect, v.y);
  vec2 org = vec2(uOrigin.x * uAspect, uOrigin.y);
  vec2 d = q - org;
  float ang = atan(d.y, d.x);
  float reach = length(vec2(max(org.x, uAspect - org.x), max(org.y, 1. - org.y))) * 1.12;
  float wob = (sin(ang * 5. + uTime * 2.) + .6 * sin(ang * 9. - uTime * 3.)) * .035 * sin(uWipe * 3.14159);
  float edge = uWipe * reach * (1. + wob);
  float inB = 1. - smoothstep(edge - .0025, edge + .0025, length(d));
  vec3 c = mix(uA, uB, uWipe <= 0. ? 0. : inB);

  // Pool of light behind the product.
  float l = length(q - vec2(uLight.x * uAspect, uLight.y));
  float lum = dot(c, vec3(.3, .6, .1));
  float glow = exp(-l * l * 2.6) * (1. + uLevel * .8);
  c = mix(c * (1. + glow * .55) + glow * .012, c + (1. - c) * glow * .2, smoothstep(.12, .5, lum));
  c *= 1. - .1 * smoothstep(.35, 1.25, l);

  // Every note rolls outwards as a ring.
  float ring = 0.;
  for (int i = 0; i < 8; i++) {
    float age = uTime - uRip[i].z;
    if (age < 0. || age > 2.4) continue;
    float r = length(q - vec2(uRip[i].x * uAspect, uRip[i].y));
    float w = .018 + age * .05;
    float x = (r - age * .62) / w;
    ring += exp(-x * x) * exp(-age * 1.9) * uRip[i].w;
  }
  c = mix(c, lum > .45 ? vec3(1.) : min(c * 2.2 + .12, vec3(1.)), clamp(ring, 0., 1.) * .34);

  c += (hash(gl_FragCoord.xy + fract(uTime) * 61.) - .5) * .014;
  o = vec4(c, 1.);
}`;

/** The page itself: colour, light and the ripples each note sends across it. */
export class Background {
  wipe = 0;
  origin = { x: 0.5, y: 0.5 };
  light = { x: 0.5, y: 0.5 };
  level = 0;

  private gl: WebGL2RenderingContext | null;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private from = new Color('#a9cbe0');
  private to = new Color('#a9cbe0');
  private ripples = new Float32Array(32).fill(-10);
  private next = 0;
  private time = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    const gl = this.gl;
    if (!gl) return;
    const program = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
      gl.attachShader(program, s);
    }
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(p);
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['uA', 'uB', 'uWipe', 'uTime', 'uAspect', 'uLevel', 'uOrigin', 'uLight', 'uRip']) this.u[n] = gl.getUniformLocation(program, n);
  }

  resize(w: number, h: number) {
    // Flat colour and soft light need no retina resolution.
    this.canvas.width = Math.round(w * 0.75);
    this.canvas.height = Math.round(h * 0.75);
    this.gl?.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  /** Starts a new page colour. If a wipe is still running, the dominant side wins. */
  begin(color: string, x: number, y: number) {
    if (this.wipe > 0.4) this.from.copy(this.to);
    this.to.set(color);
    this.origin = { x, y };
    this.wipe = 0;
  }

  end() {
    this.from.copy(this.to);
    this.wipe = 0;
  }

  /** x and y in 0..1, y upwards. */
  ripple(x: number, y: number, strength: number) {
    this.ripples.set([x, y, this.time, strength], this.next * 4);
    this.next = (this.next + 1) % 8;
  }

  render(time: number) {
    const gl = this.gl;
    this.time = time;
    if (!gl) return;
    const a = this.from.clone().convertLinearToSRGB();
    const b = this.to.clone().convertLinearToSRGB();
    gl.uniform3f(this.u.uA!, a.r, a.g, a.b);
    gl.uniform3f(this.u.uB!, b.r, b.g, b.b);
    gl.uniform1f(this.u.uWipe!, this.wipe);
    gl.uniform1f(this.u.uTime!, time);
    gl.uniform1f(this.u.uAspect!, this.canvas.width / this.canvas.height);
    gl.uniform1f(this.u.uLevel!, this.level);
    gl.uniform2f(this.u.uOrigin!, this.origin.x, this.origin.y);
    gl.uniform2f(this.u.uLight!, this.light.x, this.light.y);
    gl.uniform4fv(this.u.uRip!, this.ripples);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
