// One WebGL renderer for every pass on the page. Each view owns a 2D canvas; the
// shared renderer draws into its own buffer and the result is copied across.
// Views that are off screen or at rest cost nothing.
import { AmbientLight, Camera, DirectionalLight, PMREMGenerator, Scene, Texture, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export interface View {
  canvas: HTMLCanvasElement;
  scene: Scene;
  camera: Camera;
  /** Advances the view. Returns true while it still moves. */
  update(dt: number, t: number): boolean;
  visible: boolean;
  dirty: boolean;
}

let renderer: WebGLRenderer | null = null;
let environment: Texture | null = null;
let failed = false;
const views = new Set<View>();
const compiled = new WeakSet<View>();
const compiling = new WeakSet<View>();
let frame = 0;
let last = 0;
let pending = 0; // views whose shaders are still building

function ensure(): WebGLRenderer | null {
  if (renderer || failed) return renderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true, premultipliedAlpha: true });
  } catch {
    failed = true;
    return null;
  }
  renderer.setPixelRatio(1);
  renderer.setSize(16, 16, false);
  renderer.setScissorTest(true);
  // Reading a shader's log blocks the page until the driver has linked it.
  renderer.debug.checkShaderErrors = false;
  const pmrem = new PMREMGenerator(renderer);
  environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  return renderer;
}

export const supported = () => ensure() !== null;
/** Given to each material, so that its own reflection strength applies. */
export const envTexture = () => (ensure(), environment);

export function lit(scene: Scene) {
  if (!ensure()) return;
  const key = new DirectionalLight(0xffffff, 1.45);
  key.position.set(-3, 4, 5);
  const rim = new DirectionalLight(0xffd9c9, 0.7);
  rim.position.set(4, -1, 2);
  scene.add(new AmbientLight(0xffffff, 1.15), key, rim);
}

function draw(view: View) {
  const r = ensure();
  const { width, height } = view.canvas;
  if (!r || !width || !height) return;
  const size = r.domElement;
  if (width > size.width || height > size.height) r.setSize(Math.max(width, size.width), Math.max(height, size.height), false);
  r.setViewport(0, 0, width, height);
  r.setScissor(0, 0, width, height);
  r.render(view.scene, view.camera);
  const ctx = view.canvas.getContext('2d')!;
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(r.domElement, 0, r.domElement.height - height, width, height, 0, 0, width, height);
}

function tick(now: number) {
  frame = 0;
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
  last = now;
  let busy = false;
  for (const view of views) {
    if (!view.visible) continue;
    prepare(view);
    if (!compiled.has(view)) continue;
    const moving = view.update(dt, now / 1000);
    if (moving || view.dirty) {
      view.dirty = false;
      draw(view);
    }
    busy ||= moving;
  }
  if (busy) wake();
  else last = 0;
}

export function wake() {
  if (!frame && !document.hidden) frame = requestAnimationFrame(tick);
}

document.addEventListener('visibilitychange', () => {
  last = 0;
  if (!document.hidden) wake();
});

/** Builds a view's shaders beside the page, so that scrolling never waits for them. */
function prepare(view: View) {
  const r = ensure();
  if (!r || compiling.has(view)) return;
  compiling.add(view);
  pending++;
  const done = () => {
    pending--;
    compiled.add(view);
    view.dirty = true;
    wake();
  };
  void r.compileAsync(view.scene, view.camera).then(done, done);
}

export function add(view: View) {
  views.add(view);
  wake();
}

export function remove(view: View) {
  views.delete(view);
}

/** Sizes a view's canvas to its box and keeps its visibility current. */
export function watch(view: View, onResize: (width: number, height: number) => void): () => void {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const resize = new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    if (!width || !height) return;
    view.canvas.width = Math.round(width * ratio);
    view.canvas.height = Math.round(height * ratio);
    onResize(width, height);
    prepare(view);
    view.dirty = true;
    wake();
  });
  resize.observe(view.canvas);
  const seen = new IntersectionObserver(([entry]) => {
    view.visible = entry.isIntersecting;
    if (view.visible) {
      view.dirty = true;
      wake();
    }
  }, { rootMargin: '120px' });
  seen.observe(view.canvas);
  return () => {
    resize.disconnect();
    seen.disconnect();
  };
}

/** Resolves once the passes on the first screen have their shaders, so the preloader can leave. */
export function settled(): Promise<void> {
  return new Promise((done) => {
    let quiet = 0;
    const look = () => {
      quiet = pending ? 0 : quiet + 1;
      if (quiet > 8) done();
      else requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
}

export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A critically damped spring toward a target. */
export class Spring {
  v = 0;
  constructor(public x = 0, public target = x, private k = 170, private d = 22) {}
  step(dt: number): boolean {
    this.v += ((this.target - this.x) * this.k - this.v * this.d) * dt;
    this.x += this.v * dt;
    const moving = Math.abs(this.target - this.x) > 0.0006 || Math.abs(this.v) > 0.004;
    if (!moving) {
      this.x = this.target;
      this.v = 0;
    }
    return moving;
  }
}
