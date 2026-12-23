import {
  NeutralToneMapping, AmbientLight, Color, DirectionalLight, Mesh, MeshBasicMaterial, VSMShadowMap,
  PerspectiveCamera, Plane, PlaneGeometry, PMREMGenerator, Raycaster, Scene, ShadowMaterial, Texture,
  Vector2, Vector3, WebGLRenderer,
} from 'three';
import { builders, type Model, type ModelName } from './models';

/**
 * One WebGL context is shared by every model on the page. Each model is drawn
 * into the shared buffer, then copied to its own 2D canvas. Nothing is drawn
 * while the page is idle: frames run only while a model is easing.
 */
let renderer: WebGLRenderer | null = null;
let environment: Texture | null = null;
let bufferW = 0, bufferH = 0, raf = 0, last = 0;
const views = new Set<View>();

function getRenderer() {
  if (renderer) return renderer;
  renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = VSMShadowMap;
  renderer.setClearColor(0x000000, 0);
  environment = studio(renderer);
  return renderer;
}

/** A small photo studio. The big panel sits where flat tops reflect it, so tops read bright and sides dark. */
function studio(r: WebGLRenderer) {
  const room = new Scene();
  room.background = new Color(0.22, 0.225, 0.235);
  const panel = (w: number, h: number, power: number, tint: [number, number, number], at: [number, number, number]) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(...tint).multiplyScalar(power), side: 2 }));
    m.position.set(...at);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  panel(15, 9, 2.1, [1, 0.99, 0.97], [6.5, 7.5, -9]);
  panel(4, 7, 3.2, [1, 0.985, 0.96], [-10, 4, -1]);
  panel(3, 5, 1.3, [0.93, 0.96, 1], [9, 3, 5]);
  panel(9, 9, 1.05, [1, 0.98, 0.95], [6, -6, 9]);
  panel(9, 9, 0.85, [1, 0.99, 0.97], [-6.5, -6, -9]);
  const pmrem = new PMREMGenerator(r);
  const texture = pmrem.fromScene(room, 0.03).texture;
  pmrem.dispose();
  return texture;
}

const FRAMING: Record<ModelName, { from: [number, number, number]; at: [number, number, number]; fov: number; tilt: number }> = {
  boundary: { from: [-7.6, 10.4, 14.4], at: [0.05, -0.8, 0], fov: 25.6, tilt: 0.16 },
  drift: { from: [-6.6, 6.4, 9.2], at: [0.5, 1, 0], fov: 23.5, tilt: 0.55 },
  adept: { from: [-6.6, 5.8, 9.2], at: [0, 1.25, 0], fov: 22.5, tilt: 0.55 },
  logic: { from: [-6.6, 6.4, 9.2], at: [0, 0.9, 0], fov: 23.5, tilt: 0.55 },
  omni: { from: [-6.6, 7.4, 9.2], at: [0, 0.4, 0], fov: 23, tilt: 0.55 },
};

export class View {
  private scene = new Scene();
  private camera: PerspectiveCamera;
  private model: Model;
  private ctx: CanvasRenderingContext2D;
  private ray = new Raycaster();
  private ground = new Plane(new Vector3(0, 1, 0), -0.2);
  private hit = new Vector3();
  private tilt: number;
  private fov: number;
  private now = { hover: 0, x: 0, z: 0, push: 0, rx: 0, ry: 0 };
  private to = { hover: 0, x: 0, z: 0, push: 0, rx: 0, ry: 0 };
  private dirty = true;

  constructor(private canvas: HTMLCanvasElement, name: ModelName, private still: boolean) {
    getRenderer();
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas unavailable');
    this.ctx = ctx;
    const f = FRAMING[name];
    this.camera = new PerspectiveCamera(f.fov, 1, 1, 60);
    this.camera.position.set(...f.from);
    this.camera.lookAt(...f.at);
    this.tilt = f.tilt;
    this.fov = f.fov;
    this.scene.environment = environment;
    this.model = builders[name]();
    this.scene.add(this.model.object);

    const key = new DirectionalLight('#fffaf2', 1.5);
    key.position.set(-4, 7, 3);
    this.scene.add(key, new AmbientLight('#ffffff', 0.12));
    if (name !== 'boundary') {
      key.castShadow = true;
      key.shadow.mapSize.set(512, 512);
      key.shadow.radius = 9;
      key.shadow.blurSamples = 16;
      key.shadow.bias = -0.0005;
      key.shadow.normalBias = 0.03;
      Object.assign(key.shadow.camera, { left: -3.4, right: 3.4, top: 3.4, bottom: -3.4, near: 1, far: 16 });
      const floor = new Mesh(new PlaneGeometry(14, 14), new ShadowMaterial({ opacity: 0.2 }));
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      this.scene.add(floor);
    }
    views.add(this);
    this.resize();
  }

  /** Pointer position inside the canvas, both from -1 to 1. */
  point(nx: number, ny: number) {
    this.to.hover = 1;
    this.to.ry = nx * this.tilt;
    this.to.rx = -ny * this.tilt * 0.28;
    if (this.model.boundaryAt) {
      this.ray.setFromCamera(new Vector2(nx, ny), this.camera);
      if (this.ray.ray.intersectPlane(this.ground, this.hit)) {
        const entering = this.now.hover < 0.02;
        this.to.x = this.hit.x;
        this.to.z = this.hit.z;
        if (entering) { this.now.x = this.hit.x; this.now.z = this.hit.z; }
        // Push the line away from the cursor, more strongly the closer it is
        const gap = this.model.boundaryAt(this.hit.x) - this.hit.z;
        this.to.push = Math.tanh(gap * 2.5) * Math.exp(-((gap / 3.6) ** 2));
      }
    }
    wake();
  }

  leave() {
    Object.assign(this.to, { hover: 0, push: 0, rx: 0, ry: 0 });
    wake();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const w = Math.round(this.canvas.clientWidth * dpr), h = Math.round(this.canvas.clientHeight * dpr);
    if (!w || !h || (w === this.canvas.width && h === this.canvas.height)) return;
    this.canvas.width = w;
    this.canvas.height = h;
    this.camera.aspect = w / h;
    // The surface is wide, so widen the lens on narrow canvases to keep it uncropped
    const fit = this.model.boundaryAt ? Math.max(1, 1.42 / this.camera.aspect) : 1;
    this.camera.fov = (Math.atan(Math.tan((this.fov * Math.PI) / 360) * fit) * 360) / Math.PI;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
    wake();
  }

  /** Eases towards the target and draws. Returns true while still moving. */
  step(dt: number) {
    let moving = false;
    for (const k of Object.keys(this.to) as (keyof typeof this.to)[]) {
      const gap = this.to[k] - this.now[k];
      if (gap === 0) continue;
      if (this.still || Math.abs(gap) < 0.0006) this.now[k] = this.to[k];
      else this.now[k] += gap * (1 - Math.exp(-dt * (k === 'push' ? 5.5 : 7.5)));
      moving = true;
    }
    if (!moving && !this.dirty) return false;
    this.dirty = false;
    this.draw();
    return moving;
  }

  private draw() {
    const r = getRenderer(), { width: w, height: h } = this.canvas;
    if (w > bufferW || h > bufferH) {
      bufferW = Math.max(w, bufferW);
      bufferH = Math.max(h, bufferH);
      r.setSize(bufferW, bufferH, false);
    }
    this.model.update(this.now);
    this.model.object.rotation.set(this.now.rx, this.now.ry, 0);
    r.setViewport(0, 0, w, h);
    r.setScissor(0, 0, w, h);
    r.setScissorTest(true);
    r.render(this.scene, this.camera);
    this.ctx.clearRect(0, 0, w, h);
    this.ctx.drawImage(r.domElement, 0, bufferH - h, w, h, 0, 0, w, h);
  }

  dispose() {
    views.delete(this);
    this.scene.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.geometry.dispose();
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
    });
  }
}

function wake() {
  if (raf) return;
  last = performance.now();
  raf = requestAnimationFrame(loop);
}

function loop(now: number) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  let moving = false;
  views.forEach((v) => { if (v.step(dt)) moving = true; });
  raf = moving ? requestAnimationFrame(loop) : 0;
}
