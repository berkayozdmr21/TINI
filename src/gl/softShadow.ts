import * as THREE from 'three';

/** Objects on this layer drop a soft shadow onto the page behind them. */
export const SHADOW_LAYER = 1;

const quadVert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/**
 * Wide, distance-aware shadow for things that float over the page.
 * Renders a height mask from behind, blurs it twice and shows it on a plane,
 * so the giant type underneath the canvas is shaded as if it were a wall.
 */
export class SoftShadow {
  readonly plane: THREE.Mesh;
  opacity = 0.5;
  readonly color = new THREE.Color('#0a2f55');

  private a: THREE.WebGLRenderTarget;
  private b: THREE.WebGLRenderTarget;
  private cam: THREE.OrthographicCamera;
  private depth: THREE.MeshDepthMaterial;
  private blur: THREE.ShaderMaterial;
  private quad: THREE.Mesh;
  private quadScene = new THREE.Scene();
  private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private view: THREE.ShaderMaterial;

  constructor(private z = -1.5, private reach = 5) {
    const opts = { type: THREE.UnsignedByteType, depthBuffer: true, generateMipmaps: false } as const;
    this.a = new THREE.WebGLRenderTarget(512, 288, opts);
    this.b = new THREE.WebGLRenderTarget(512, 288, { ...opts, depthBuffer: false });
    this.cam = new THREE.OrthographicCamera(-5, 5, 3, -3, 0, reach);
    this.cam.layers.set(SHADOW_LAYER);
    this.cam.rotation.y = Math.PI; // look at the back of the scene, towards +Z

    this.depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
    this.depth.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        /gl_FragColor = vec4\( vec3\( 1\.0 - fragCoordZ \), opacity \);/,
        'gl_FragColor = vec4( vec3( 0.0 ), mix( 1.0, 0.45, fragCoordZ ) );',
      );
    };

    this.blur = new THREE.ShaderMaterial({
      uniforms: { map: { value: null }, dir: { value: new THREE.Vector2() } },
      vertexShader: quadVert,
      fragmentShader: `
        uniform sampler2D map; uniform vec2 dir; varying vec2 vUv;
        void main(){
          float s = 0.0, w = 0.0;
          for (int i = -9; i <= 9; i++) {
            float k = exp(-float(i * i) / 34.0);
            s += texture2D(map, vUv + dir * float(i)).a * k; w += k;
          }
          gl_FragColor = vec4(0.0, 0.0, 0.0, s / w);
        }`,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blur);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);

    this.view = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.a.texture }, color: { value: this.color }, opacity: { value: 0.5 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = vec2(1.0 - uv.x, uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform sampler2D map; uniform vec3 color; uniform float opacity; varying vec2 vUv;
        void main(){
          gl_FragColor = vec4(color, texture2D(map, vUv).a * opacity);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    this.plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.view);
    this.plane.renderOrder = -10;
  }

  /** `w` and `h` are the visible size of the wall in world units. */
  resize(w: number, h: number) {
    const width = w * 1.25;
    const height = h * 1.25;
    this.cam.left = -width / 2;
    this.cam.right = width / 2;
    this.cam.top = height / 2;
    this.cam.bottom = -height / 2;
    this.cam.position.set(0, 0, this.z);
    this.cam.far = this.reach;
    this.cam.updateProjectionMatrix();
    this.plane.scale.set(width, height, 1);
    this.plane.position.set(0.34, -0.5, this.z);
    const px = 480;
    const aspect = width / height;
    this.a.setSize(Math.round(px * Math.min(aspect, 1.8)), Math.round((px * Math.min(aspect, 1.8)) / aspect));
    this.b.setSize(this.a.width, this.a.height);
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    this.view.uniforms.opacity!.value = this.opacity;
    this.plane.visible = this.opacity > 0.004;
    if (!this.plane.visible) return;

    const clear = renderer.getClearAlpha();
    const env = scene.environment;
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setClearAlpha(0);
    scene.environment = null;
    scene.overrideMaterial = this.depth;
    renderer.setRenderTarget(this.a);
    renderer.clear();
    renderer.render(scene, this.cam);
    scene.overrideMaterial = null;
    scene.environment = env;

    for (const r of [1, 1.9]) {
      this.pass(renderer, this.a, this.b, r / this.a.width, 0);
      this.pass(renderer, this.b, this.a, 0, r / this.a.height);
    }
    renderer.setRenderTarget(null);
    renderer.setClearAlpha(clear);
    renderer.shadowMap.autoUpdate = auto;
  }

  private pass(renderer: THREE.WebGLRenderer, src: THREE.WebGLRenderTarget, dst: THREE.WebGLRenderTarget, x: number, y: number) {
    this.blur.uniforms.map!.value = src.texture;
    (this.blur.uniforms.dir!.value as THREE.Vector2).set(x, y);
    renderer.setRenderTarget(dst);
    renderer.clear();
    renderer.render(this.quadScene, this.quadCam);
  }
}
