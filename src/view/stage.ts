import * as THREE from 'three';
import { FRONT, type Run, type Slot } from '../sim/run.ts';
import { SPAN, fallZ, half, mid, type Reach } from '../sim/river.ts';
import { Shoalmesh } from './koi.ts';
import { Land } from './land.ts';
import { MOODS, live, moodTo } from './look.ts';
import { Post } from './post.ts';
import { Ripples } from './ripple.ts';
import { Water } from './water.ts';
import { FALL_H, Paints, U, levelAt } from './wet.ts';

const VIEW_W = 11.4, FOV = 30, TILT = 61 * (Math.PI / 180);
const ease = (k: number, dt: number): number => 1 - Math.exp(-k * dt), hash = (n: number): number => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const wrap = (a: number): number => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };
interface Body { x: number; z: number; y: number; vx: number; vz: number; yaw: number; beat: number; bend: number; pitch: number; seen: number; born: number }

/** Reads the rules and draws them. Nothing here ever changes a run. */
export class Stage {
  readonly gl: THREE.WebGLRenderer; readonly post: Post; readonly paints: Paints; readonly rip: Ripples; readonly land: Land; readonly water = new Water(); readonly koi = new Shoalmesh();
  private under = new THREE.Scene(); private over = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(FOV, 1, 2, 90); private rt!: THREE.WebGLRenderTarget; private sun: THREE.WebGLRenderTarget; private sunCam = new THREE.OrthographicCamera(-11, 11, 17, -17, 1, 60); private w = 1; private h = 1; scale = 1;
  private bodies = new Map<number, Body>(); private t = 0; private frame = 0; private cz = 0; private cx = 0; private cy = 0; private built = -99; private mood = 0;
  constructor(canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false }); this.gl.outputColorSpace = THREE.LinearSRGBColorSpace; this.gl.autoClear = false; this.gl.info.autoReset = false; this.post = new Post(this.gl); this.paints = new Paints(Math.min(4, this.gl.capabilities.getMaxAnisotropy()));
    U.tNoise.value = this.paints.get('noise', { srgb: false }); this.rip = new Ripples(); this.land = new Land(this.paints); this.sun = new THREE.WebGLRenderTarget(1024, 1536, { type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); U.tShade.value = this.sun.texture;
    this.over.add(this.land.group, this.water.group, this.koi.air); this.under.add(this.koi.dark, this.koi.body); moodTo(MOODS[0], 1);
  }
  resize(w: number, h: number, dpr: number): void {
    this.w = w; this.h = h; this.gl.setPixelRatio(1); const W = Math.max(2, Math.round(w * dpr * this.scale)), H = Math.max(2, Math.round(h * dpr * this.scale)); this.gl.setSize(W, H, false); this.post.resize(W, H); this.rt?.dispose(); this.rt?.depthTexture?.dispose();
    this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) }); this.water.u.tUnder.value = this.rt.texture; this.water.u.tDepth.value = this.rt.depthTexture; this.water.u.uPx.value.set(1 / W, 1 / H); this.cam.aspect = W / H; this.cam.updateProjectionMatrix();
  }
  build(run: Run): void { const s = run.stage; this.land.keep(s, s + 1); this.water.keep(s - 1, s + 1); this.land.build(s, run as unknown as Reach); this.water.build(s); this.land.build(s + 1, null); this.water.build(s + 1); this.built = s; }

  /** Moves everything one frame on and draws it. */
  render(run: Run, dt: number): void {
    this.t += dt; this.frame++; U.uTime.value = this.t; if (this.built !== run.stage) this.build(run); this.mood = run.stage; moodTo(MOODS[this.mood], this.frame < 3 ? 1 : ease(1.4, dt));
    this.camera(run, dt); this.school(run, dt); this.draw(dt);
  }
  private camera(run: Run, dt: number): void {
    const asp = this.w / this.h, tan = Math.tan((FOV / 2) * (Math.PI / 180)), dist = VIEW_W / 2 / tan / Math.min(asp, 1.15), k = this.frame < 3 ? 1 : ease(9, dt), tall = (VIEW_W / Math.min(asp, 1.15)) / Math.sin(TILT); const aim = run.cam + Math.min(9.2, tall * 0.5 - 2.6); this.cz += (aim - this.cz) * k; this.cx += (mid(this.cz) * 0.55 + run.lead.x * 0.06 - this.cx) * ease(2.2, dt); const lv = levelAt(run.stage * SPAN + 1); this.cy += (lv - this.cy) * (this.frame < 3 ? 1 : ease(3, dt));
    this.cam.position.set(this.cx, this.cy + Math.sin(TILT) * dist, -this.cz + Math.cos(TILT) * dist); this.cam.lookAt(this.cx, this.cy, -this.cz); this.cam.near = Math.max(1, dist - 16); this.cam.far = dist + 22; this.cam.updateProjectionMatrix(); this.water.u.uNF.value.set(this.cam.near, this.cam.far);
  }
  private school(run: Run, dt: number): void {
    const K = this.koi, seen = this.frame, n = run.n; K.begin();
    for (let i = 0; i < n; i++) {
      const f = run.fish[i], s: Slot = run.slot(i); let b = this.bodies.get(f.id); if (!b) { b = { x: s.x, z: s.z, y: 0, vx: 0, vz: 0, yaw: Math.atan2(s.dz, s.dx), beat: f.seed * 6.28, bend: 0, pitch: 0, seen, born: this.t }; this.bodies.set(f.id, b); } b.seen = seen;
      const wob = 0.09 + 0.05 * f.seed, tx = s.x + Math.sin(this.t * (1.1 + f.seed) + f.seed * 40) * wob, tz = s.z + Math.cos(this.t * (0.9 + f.seed * 0.7) + f.seed * 70) * wob, p = 10 - f.seed * 4; const ax = (tx - b.x) * p, az = (tz - b.z) * p, e = ease(9, dt); b.vx += (ax - b.vx) * e; b.vz += (az - b.vz) * e; b.x += b.vx * dt; b.z += b.vz * dt;
      const sp = Math.hypot(b.vx, b.vz), want = sp > 0.5 ? Math.atan2(b.vz, b.vx) : Math.atan2(s.dz, s.dx), turn = wrap(want - b.yaw); b.yaw += turn * ease(10, dt); b.bend += (Math.max(-1, Math.min(1, turn * 1.6)) - b.bend) * ease(8, dt); b.beat += dt * (5 + sp * 1.7); this.put(b, run.stage, f.look, f.seed, f.named ? 0.5 : 0, f.named ? 1.35 : 1, sp);
      if (sp > 2 && ((i + this.frame) % 9 === 0)) this.rip.drop(b.x, b.z, 0.17, 0.012 * Math.min(2, sp * 0.2));
    }
    for (const q of run.shoals) { if (q.z > run.cam + 26) continue; const m = q.named >= 0 ? 1 : q.n; for (let i = 0; i < m; i++) { const id = -(q.id * 512 + i), h = hash(q.id * 31 + i), a = this.t * (0.35 + h * 0.3) * (hash(q.id) > 0.5 ? 1 : -1) + h * 40, r = q.r * Math.sqrt(hash(q.id * 7 + i + 0.5)) * 0.9, tx = q.x + Math.cos(a) * r, tz = q.z + Math.sin(a) * r * 0.85; let b = this.bodies.get(id); if (!b) { b = { x: tx, z: tz, y: 0, vx: 0, vz: 0, yaw: a, beat: h * 6, bend: 0, pitch: 0, seen, born: this.t }; this.bodies.set(id, b); } b.seen = seen; const e = ease(5, dt); b.vx += ((tx - b.x) * 4 - b.vx) * e; b.vz += ((tz - b.z) * 4 - b.vz) * e; b.x += b.vx * dt; b.z += b.vz * dt; const sp = Math.hypot(b.vx, b.vz), turn = wrap(Math.atan2(b.vz, b.vx) - b.yaw); b.yaw += turn * ease(6, dt); b.bend += (Math.max(-1, Math.min(1, turn)) - b.bend) * ease(6, dt); b.beat += dt * (4 + sp * 2); this.put(b, run.stage, q.named >= 0 ? q.named : Math.floor(hash(q.id * 13 + i) * 6), hash(q.id * 3 + i * 1.7), q.named >= 0 ? 0.6 : 0, q.named >= 0 ? 1.35 : 0.92, sp); } }
    for (const [k, b] of this.bodies) if (b.seen !== seen) this.bodies.delete(k); K.end();
    const L = run.lead, v = Math.hypot(L.vx, L.vz); if (v > 1) this.rip.drop(L.x, L.z, 0.3, 0.05 * Math.min(1, v / 8), 0.05 * Math.min(1, v / 8));
  }
  private put(b: Body, stage: number, look: number, seed: number, glow: number, size: number, sp: number): void { const y = levelAt(stage * SPAN + 1) - 0.3 - seed * 0.42 + b.y; this.koi.add(b.x, y, -b.z, b.yaw, (0.86 + seed * 0.24) * size, b.beat, b.bend, b.pitch, look, seed, glow, Math.min(1.25, 0.65 + sp * 0.07)); }

  private draw(dt: number): void {
    const gl = this.gl; gl.info.reset(); this.rip.step(gl, dt, this.cx, this.cz);
    if (this.frame % 2 === 1) { const c = this.sunCam, s = U.uSun.value; c.position.set(this.cx + s.x * 30, this.cy + s.y * 30, -this.cz + s.z * 30); c.up.set(0, 0, -1); c.lookAt(this.cx, this.cy, -this.cz); c.updateMatrixWorld(); U.uShadeM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); gl.setRenderTarget(this.sun); gl.setClearColor(0xffffff, 1); gl.clear(); gl.render(this.land.casters, c); U.uShadeOn.value = 1; }
    gl.setClearColor(0x000000, 1); this.under.add(this.land.group); gl.setRenderTarget(this.rt); gl.clear(); gl.render(this.under, this.cam); this.over.add(this.land.group);
    const p = this.post.u; p.uTime.value = this.t; p.uBloom.value = live.bloom; p.uSat.value = live.sat; p.uWobble.value = 0; this.post.step(dt); this.post.render(this.over, this.cam);
  }
  /** Where a river point lands on the screen, in css pixels. */
  screen(x: number, z: number, y = 0): { x: number; y: number } { const v = new THREE.Vector3(x, levelAt(z) + y, -z).project(this.cam); return { x: (v.x * 0.5 + 0.5) * this.w, y: (0.5 - v.y * 0.5) * this.h }; }
  get perPixel(): number { return VIEW_W / Math.min(this.w, this.h * 1.15); }
}
void FRONT; void fallZ; void half; void FALL_H;
