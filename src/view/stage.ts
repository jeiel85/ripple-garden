import { VIEW_W } from '../hand.ts';
import * as THREE from 'three';
import type { Ev, Run } from '../sim/run.ts';
import { SPAN, fallZ, mid, type Reach } from '../sim/river.ts';
import { Actors } from './actors.ts';
import { Drift, Motes, Rain, Ribbon } from './fx.ts';
import { Shoalmesh } from './koi.ts';
import { Garden } from './garden.ts';
import { Land } from './land.ts';
import { MOODS, live, moodTo } from './look.ts';
import { Post } from './post.ts';
import { Ripples } from './ripple.ts';
import { School } from './school.ts';
import { dragonGate, paint } from './props.ts';
import { SKY, Sky } from './sky.ts';
import { Water } from './water.ts';
import { FALL_H, Paints, U, levelAt } from './wet.ts';

/** The most points a picture is drawn with: more is lost on a tablet's screen, and heats it. */
const MOST = 2.0e6;
/** The river bed is painted smaller than the rest: moving water hides the difference. */
const BED = 0.75;
const HOME_W = 12.6, HOME_T = 53, FOV = 30, RAD = Math.PI / 180;
const ease = (k: number, dt: number): number => 1 - Math.exp(-k * dt), smooth = (t: number): number => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number): number => a + (b - a) * t;
interface Loop { r: Ribbon; pts: number[]; t: number; dur: number; k: number; y: number }

/** Reads the rules and draws them. Nothing here ever changes a run. */
export class Stage {
  readonly gl: THREE.WebGLRenderer; readonly post: Post; readonly paints: Paints; readonly rip: Ripples; readonly land: Land; readonly water = new Water(); readonly koi = new Shoalmesh(); readonly fx = new Motes(); readonly school: School; readonly actors: Actors; readonly sky = new Sky();
  readonly under = new THREE.Scene(); readonly over = new THREE.Scene(); readonly cam = new THREE.PerspectiveCamera(FOV, 1, 2, 90); private rt!: THREE.WebGLRenderTarget; private sun: THREE.WebGLRenderTarget; private sunCam = new THREE.OrthographicCamera(-12, 12, 18, -18, 1, 70); w = 1; h = 1; calm = false; quality = 2; /** What the garden's camera looks at, and whether a sheet covers its lower half. */ focus: { x: number; z: number } | null = null; low = 0; private hx = 0; private hz = -13.4; private hw = 12.6;
  private t = 0; private frame = 0; private cz = 0; private cx = 0; private cy = 0; private lean = 0; private built = -99; private wake = new Ribbon(170); private loops: Loop[] = []; private drift = new Drift(); private rain = new Rain(); private swirls: { x: number; z: number; r: number; t: number; dur: number }[] = []; private shake = 0; private snap = true; private still = false; private gate!: THREE.Mesh; /** One of everything a run can show, kept so that its shaders stay compiled. */ readonly samples = new THREE.Scene();
  readonly garden: Garden; /** 1 at home, 0 on the river; between them the camera flies up over the first fall. */ home = 0; /** Whatever lies below the last fall is still there until the school is well past it. */ private behind = false; private flying = 0; private flyT = 0;
  constructor(canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false }); this.gl.outputColorSpace = THREE.LinearSRGBColorSpace; this.gl.autoClear = false; this.gl.info.autoReset = false; this.post = new Post(this.gl); this.paints = new Paints(Math.min(4, this.gl.capabilities.getMaxAnisotropy()));
    U.tNoise.value = this.paints.get('noise', { srgb: false }); this.rip = new Ripples(); this.land = new Land(this.paints); this.school = new School(this.koi, this.rip, this.fx); this.actors = new Actors(this.over, this.under, this.fx, this.rip); this.garden = new Garden(this); this.sun = new THREE.WebGLRenderTarget(1024, 1536, { type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); U.tShade.value = this.sun.texture;
    this.over.add(this.water.group, this.koi.air, this.fx.mesh, this.wake.mesh, this.drift.mesh, this.rain.mesh); this.under.add(this.koi.dark, this.koi.body); this.wake.mesh.visible = false; for (let i = 0; i < 4; i++) { const r = new Ribbon(260, true); r.mesh.visible = false; this.over.add(r.mesh); this.loops.push({ r, pts: [], t: 1, dur: 1, k: 1, y: 0 }); } moodTo(MOODS[0], 1);
  }
  async load(): Promise<void> { await Promise.all([this.paints.ready(), this.actors.load()]); this.sky.ready(this.actors, this.fx); await this.warm(); }
  /** Compiles every shader a run can need while the logo is up. Left to the first frame that shows it, each one stops the river for a tenth of a second or more. */
  private async warm(): Promise<void> {
    this.gate = new THREE.Mesh(dragonGate(), paint({ rough: 0.4 })); this.gate.frustumCulled = false; this.gate.visible = false; this.over.add(this.gate);
    const s = this.samples, dot = new THREE.PlaneGeometry(0.01, 0.01); s.add(this.actors.samples()); for (const m of this.land.materials()) s.add(new THREE.Mesh(dot, m));
    await Promise.race([Promise.all([this.over, this.under, this.sky.scene, s].map((x) => this.gl.compileAsync(x, this.cam))), new Promise((r) => setTimeout(r, 6000))]);
  }
  /** `squeeze` comes after the ceiling: on a sharp screen a smaller share of the uncapped size would still be the ceiling, and change nothing. */
  resize(w: number, h: number, dpr: number, squeeze = 1): void {
    this.w = w; this.h = h; const d = Math.max(0.6, Math.min(dpr, [1, 1.5, 2][this.quality], Math.sqrt(MOST / (w * h))) * squeeze), W = Math.max(2, Math.round(w * d)), H = Math.max(2, Math.round(h * d)); this.post.samples = [0, 2, dpr > 1.4 ? 2 : 4][this.quality]; this.gl.setPixelRatio(1); this.gl.setSize(W, H, false); this.post.resize(W, H); this.rt?.depthTexture?.dispose(); this.rt?.dispose();
    const bw = Math.round(W * BED), bh = Math.round(H * BED); this.rt = new THREE.WebGLRenderTarget(bw, bh, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, depthTexture: new THREE.DepthTexture(bw, bh, THREE.UnsignedIntType) }); this.water.u.tUnder.value = this.rt.texture; this.water.u.tDepth.value = this.rt.depthTexture; this.water.u.uPx.value.set(1 / W, 1 / H); this.cam.aspect = W / H;
  }
  build(run: Run): void { const s = run.stage; this.behind = true; this.land.keep(s - 1, s + 1); this.water.keep(s - 1, s + 1); if (!this.land.chunks.has(s) || !(this.land.chunks.get(s)!.live)) this.land.build(s, run as unknown as Reach); this.water.build(s); if (!this.land.chunks.has(s + 1)) this.land.build(s + 1, null); this.water.build(s + 1); this.gate.visible = s === 5; const G = fallZ(5) + 2.1; this.gate.position.set(0, levelAt(G) - 0.2, -G); this.actors.lamps.build(s, MOODS[s].lamps > 0); if (s < 5) this.actors.lamps.build(s + 1, MOODS[s + 1].lamps > 0); this.built = s; }
  /** Lays the reach after next while the cards are up, so that choosing one does not make the river stutter. */
  ready(stage: number): void { if (!this.land.chunks.has(stage)) this.land.build(stage, null); }
  /** Forgets the last run. */
  reset(): void { this.school.clear(); this.actors.clear(); this.built = -99; this.snap = true; this.lean = 0; this.land.keep(-1, -1); for (const l of this.loops) { l.t = l.dur = 1; l.r.mesh.visible = false; } this.swirls.length = 0; }
  kick(n: number): void { this.shake = Math.min(1, Math.max(this.shake, n)); }
  shock(x: number, z: number, power: number, dur = 0.6): void { const p = this.screen(x, z); this.post.shocks.push({ x: p.x / this.w, y: 1 - p.y / this.h, t: 0, dur, power }); }

  event(e: Ev, run: Run): void {
    this.school.event(e, run); const y = 'z' in e ? levelAt(e.z) : 0;
    switch (e.t) {
      case 'ring': { const l = this.loops.reduce((a, b) => (a.t / a.dur > b.t / b.dur ? a : b)); l.pts = [...e.poly, e.poly[0], e.poly[1]]; l.t = 0; l.dur = e.got || e.buds || e.foes ? 0.75 : 0.4; l.k = e.got || e.buds || e.foes ? 1 : 0.35; l.y = y; (l.r.m.uniforms.uCol.value as THREE.Vector3).set(...((e.chain > 2 ? [2.6, 1.25, 0.3] : [1.7, 1.5, 1.1]) as [number, number, number])); const n = e.poly.length / 2; for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 26))) this.rip.drop(e.poly[i * 2], e.poly[i * 2 + 1], 0.26, 0.13, 0.3); this.swirls.push({ x: e.x, z: e.z, r: Math.max(0.8, e.r), t: 0, dur: 0.95 }); if (this.swirls.length > 4) this.swirls.shift(); if (e.got + e.buds * 2 + e.foes * 4 > 0) { this.fx.spark(e.x, y + 0.25, -e.z, Math.min(40, 8 + e.got * 2 + e.buds * 3), 2 + e.r * 1.4); this.shock(e.x, e.z, Math.min(1.1, 0.3 + e.r * 0.16 + e.chain * 0.06)); if (e.got > 9) this.kick(0.16); } break; }
      case 'bloom': for (let i = 0; i < 6; i++) this.fx.add(1, e.x, y + 0.4, -e.z, (Math.random() - 0.5) * 2.6, 1.2 + Math.random() * 1.6, (Math.random() - 0.5) * 2.6, 0.15, 1.5, [0.75, 0.32, 0.42, 1], 1.4); this.fx.spark(e.x, y + 0.35, -e.z, 7, 1.7, [2, 1.3, 0.5], 0.16); this.rip.drop(e.x, e.z, 0.4, 0.3, 0.2); break;
      case 'coin': break;
      case 'lose': if (e.by !== 'fall') { this.kick(Math.min(0.6, 0.2 + e.ids.length * 0.03)); this.post.u.uRed.value = Math.min(0.8, 0.3 + e.ids.length * 0.04); this.fx.splash(e.x, y, -e.z, Math.min(30, 8 + e.ids.length * 2), 3); } break;
      case 'ward': this.shock(e.x, e.z, 0.7); this.fx.spark(e.x, y + 0.3, -e.z, 26, 3.4, [0.5, 1.6, 2.2], 0.22); break;
      case 'beaten': this.kick(0.22); this.fx.spark(e.x, y + 0.4, -e.z, 24, 3.6); this.shock(e.x, e.z, 0.8); break;
      case 'charge': this.shock(e.x, e.z, 0.5 + e.n * 0.2); this.fx.spark(e.x, y + 0.2, -e.z, 18 + e.n * 8, 3 + e.n * 0.6, [2.4, 1.3, 0.25], 0.26); break;
      case 'leap': this.kick(0.25); break;
      case 'over': if (e.ok) this.fx.spark((Math.random() - 0.5) * 5, levelAt(fallZ(run.stage) + 1) + 0.6, -fallZ(run.stage) - 1.4, 3, 1.8, [2, 1.4, 0.5], 0.16); break;
      case 'star': this.fx.spark(e.x, 1.5, -(e.z - run.cam), 12, 3.2, [2.4, 1.5, 0.5], 0.24); break;
      case 'dragon': this.post.u.uFlash.value = 1.1; this.kick(0.7); moodTo(SKY, 1); this.fx.step(9, () => -99); break;
      case 'stage': if (this.built !== -99) this.build(run); break;
    }
  }
  /** Moves everything one frame on and draws it. */
  render(run: Run | null, dt: number): void {
    this.t += dt; this.frame++; U.uTime.value = this.t; const p = this.post.u; p.uFlash.value *= Math.exp(-dt * 2.6); p.uRed.value *= Math.exp(-dt * 4.2); this.shake *= Math.exp(-dt * 5);
    if (run && (run.phase === 'dragon' || run.phase === 'won')) { moodTo(SKY, ease(3, dt)); this.sky.update(run, dt, this.t, this.w / this.h); this.aim(0, 6.9, 0, 0, dt); this.sky.scene.add(this.fx.mesh); this.fx.step(dt, () => -99); U.uShadeOn.value = 0; this.finish(this.sky.scene, dt); return; }
    if (this.fx.mesh.parent !== this.over) this.over.add(this.fx.mesh);
    if (this.home && !run) { this.koi.begin(); this.garden.update(dt); this.koi.end(); this.actors.lotus.update([], 0, dt); const wide = this.w > this.h, f = this.focus, k = this.snap ? 1 : ease(3.4, dt); this.hw += ((f ? 9.6 : HOME_W) - this.hw) * k; this.hx += ((f ? f.x * 0.45 : 0) + (this.low && wide ? 4 : 0) - this.hx) * k; this.hz += ((f ? f.z : -13.4) - (this.low && !wide ? (f ? 6 : 8.4) : 0) - this.hz) * k; this.cx = this.hx; this.cz = this.hz; this.cy = levelAt(-1); this.aim(this.cx, this.cz, this.cy, 0, dt, this.hw, HOME_T); this.wake.mesh.visible = false; for (const l of this.loops) l.r.mesh.visible = false; }
    else if (run) { if (this.built !== run.stage) this.build(run); moodTo(MOODS[run.stage], this.snap ? 1 : ease(1.6, dt)); this.follow(run, dt); if (this.behind && !this.home && run.cam > run.stage * SPAN + 13) { this.behind = false; this.garden.show(false); this.land.drop(run.stage - 1); } this.koi.begin(); if (this.home) this.garden.update(dt); this.school.update(run, dt, this.t, run.lead); this.koi.end(); this.actors.update(run.foes, run.cam, dt, this.t); this.actors.lotus.update(run.buds, run.cam, dt); this.lines(run, dt); }
    this.weather(dt); this.actors.lamps.update(this.cz - 7, dt, live.lamps, this.rip); this.fx.step(dt, levelAt); this.draw(dt); this.snap = false;
  }
  private weather(dt: number): void {
    this.drift.u.uAt.value.set(this.cx, 0, -this.cz); this.rain.u.uAt.value.set(this.cx, levelAt(this.cz), -this.cz); this.rain.u.uAmt.value = live.rain; this.rain.mesh.visible = live.rain > 0.05; if (live.rain > 0.05) { this.still = !this.still; for (let i = 0; i < 5; i++) { const x = (Math.random() - 0.5) * 11 + this.cx, z = this.cz + (Math.random() - 0.5) * 28; this.rip.drop(x, z, 0.1, -0.16 * live.rain, 0.1); if (i < 2) this.fx.add(0, x, levelAt(z) + 0.03, -z, 0, 1, 0, 0.045, 0.2); } }
    const F = SPAN * Math.ceil(this.cz / SPAN + 1e-4), near = F - this.cz; if (near < 15 && near > -6) { const n = dt * 26; for (let i = 0; i < n; i++) if (Math.random() < n) { const x = (Math.random() - 0.5) * 9, y = levelAt(F - 1); this.fx.add(3, x, y + 0.2, -F + 0.9 + Math.random() * 0.5, (Math.random() - 0.5) * 0.7, 0.5 + Math.random() * 1.1, 0.7 + Math.random() * 0.9, 0.9 + Math.random() * 1.1, 1.5, [1, 1, 1, 0.3], -0.2); if (Math.random() < 0.6) this.fx.add(0, x, y + 0.1, -F + 0.9, (Math.random() - 0.5) * 1.6, 1.6 + Math.random() * 2.4, 0.6 + Math.random() * 1.4, 0.06, 0.7); if (Math.random() < 0.35) this.rip.drop(x, F - 0.8 - Math.random() * 0.8, 0.22, (Math.random() - 0.5) * 0.16, 0.25); } }
    const m = MOODS[Math.max(0, Math.min(5, Math.floor(this.cz / SPAN)))], d = this.drift.u; d.uKind.value = m.drift === 'petal' ? 0 : m.drift === 'leaf' ? 1 : 2; d.uAmt.value = m.drift === 'none' ? 0 : m.drift === 'leaf' ? 0.25 : 0.8; for (let i = 0; i < 4; i++) { const s = this.swirls[i], v = this.water.u.uSwirl.value[i]; if (s && (s.t += dt) < s.dur) { const k = s.t / s.dur; v.set(s.x, -s.z, s.r, smooth(k * 5) * (1 - smooth((k - 0.35) / 0.65))); } else v.w = 0; } this.swirls = this.swirls.filter((s) => s.t < s.dur);
    if (m.drift === 'petal' && Math.random() < dt * 5) this.fx.add(1, this.cx + (Math.random() - 0.5) * 11, levelAt(this.cz) + 4 + Math.random() * 2, -this.cz + (Math.random() - 0.5) * 20, 0.6, -0.7, 0.3, 0.14, 4.5, live.lamps > 0.5 ? [0.5, 0.35, 0.5, 1] : [0.74, 0.44, 0.5, 1], 0.25);
  }
  /** The wake that can still be closed, and the rings that just were. */
  private lines(run: Run, dt: number): void {
    const L = run.reach(), n = Math.min(168, Math.ceil(L / 0.2)), on = run.phase === 'swim' || run.phase === 'pool'; if (on) { const c = this.wake.m.uniforms.uCol.value as THREE.Vector3, gold = run.phase === 'pool' ? 1 : 0; c.lerp(new THREE.Vector3(1.35 + gold * 0.9, 1.3 - gold * 0.1, 1.15 - gold * 0.75), ease(4, dt)); this.wake.set(n, (i) => { const s = run.trail((i / (n - 1)) * L); return [s.x, levelAt(s.z), -s.z]; }, (t) => 0.16 + 0.2 * smooth(t * 5) * (1 - t * 0.35), 1); } else this.wake.mesh.visible = false;
    for (const l of this.loops) { l.t += dt; const u = l.t / l.dur; if (u >= 1) { l.r.mesh.visible = false; continue; } l.r.m.uniforms.uT.value = u; const m = l.pts.length / 2; l.r.set(Math.min(260, m), (i) => { const j = Math.floor((i / Math.max(1, Math.min(260, m) - 1)) * (m - 1)); return [l.pts[j * 2], l.y, -l.pts[j * 2 + 1]]; }, () => (0.2 + u * 0.75) * l.k); }
  }
  private follow(run: Run, dt: number): void {
    const asp = this.w / this.h, tall = VIEW_W / Math.min(asp, 1.15) / Math.sin(61 * RAD), want = run.cam + Math.min(9.2, tall * 0.5 - 2.6), F = fallZ(run.stage), leap = run.phase === 'leap', k = this.snap ? 1 : ease(leap ? 2.6 : 5, dt); this.lean += ((leap ? 1 : 0) - this.lean) * (this.snap ? 1 : ease(leap ? 3.4 : 2.4, dt));
    const top = run.phase === 'card'; this.cz += ((leap ? F - 1.6 : top ? F + 6 : want) - this.cz) * k; this.cx += ((leap ? run.lead.x * 0.2 : mid(this.cz) * 0.55 + run.lead.x * 0.07) - this.cx) * (this.snap ? 1 : ease(2.2, dt)); const lv = levelAt(top ? F + 1 : F - 1) + (leap ? FALL_H * 0.42 : 0); this.cy += (lv - this.cy) * (this.snap ? 1 : ease(3, dt)); this.aim(this.cx, this.cz, this.cy, smooth(this.lean), dt);
  }
  /** Goes home. */
  goHome(): void { this.reset(); this.home = 1; this.behind = false; this.focus = null; this.low = 0; this.hz = -13.4; this.hx = 0; this.hw = HOME_W; this.flying = 0; this.garden.show(true); if (this.garden.levels) this.garden.build(this.garden.levels); moodTo(this.garden.mood, 1); }
  /** Leaves home: the camera goes with the school, up over the first fall. */
  depart(run: Run, sec: number): void { this.reset(); this.home = 1; this.behind = false; this.flying = sec; this.flyT = 0; this.build(run); }
  /** Starts on the river at once. */
  cut(): void { this.reset(); this.home = 0; this.flying = 0; this.garden.show(true); if (this.garden.levels) this.garden.build(this.garden.levels); }
  get aloft(): boolean { return this.flying > 0; }
  private aim(x: number, z: number, y: number, lean: number, dt: number, width = 0, deg = 0): void {
    if (this.flying > 0) { this.flyT += dt; const u = Math.min(1, this.flyT / this.flying), k = smooth(u), up = Math.sin(u * Math.PI) * 2.2; x = mix(0, x, k); z = mix(this.hz, z, k); y = mix(levelAt(-1), y, smooth(Math.max(0, (u - 0.18) / 0.6))) + up * 0.4; width = mix(this.hw, VIEW_W, k); deg = mix(HOME_T, 61, k) - Math.sin(u * Math.PI) * 11; this.cx = x; this.cz = z; this.cy = y; if (u >= 1) { this.flying = 0; this.home = 0; } }
    const asp = this.w / this.h, tan = Math.tan((FOV / 2) * RAD), tilt = (deg || mix(61, 27, lean)) * RAD, dist = (width || mix(VIEW_W, 8.6, lean)) / 2 / tan / Math.min(asp, 1.15), s = this.calm ? 0 : this.shake * 0.35, jx = Math.sin(this.t * 61) * s, jy = Math.sin(this.t * 47 + 1) * s; this.cam.position.set(x + jx, y + Math.sin(tilt) * dist + jy, -z + Math.cos(tilt) * dist); this.cam.lookAt(x + jx, y + jy, -z); this.cam.near = Math.max(1, dist - mix(19, 24, lean)); this.cam.far = dist + mix(deg ? 40 : 24, 60, lean); this.cam.updateProjectionMatrix(); this.water.u.uNF.value.set(this.cam.near, this.cam.far);
  }
  private draw(dt: number): void {
    const gl = this.gl; this.rip.step(gl, dt, this.cx, this.cz);
    if (this.frame % 2 === 1 || this.snap) { const c = this.sunCam, s = U.uSun.value; c.position.set(this.cx + s.x * 34, this.cy + s.y * 34, -this.cz + s.z * 34); c.up.set(0, 0, -1); c.lookAt(this.cx, this.cy, -this.cz); c.updateMatrixWorld(); U.uShadeM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); gl.setRenderTarget(this.sun); gl.setClearColor(0xffffff, 1); gl.clear(); gl.render(this.land.casters, c); U.uShadeOn.value = 1; }
    gl.setClearColor(0x000000, 1); this.under.add(this.land.group); this.land.look(true); gl.setRenderTarget(this.rt); gl.clear(); gl.render(this.under, this.cam); this.land.look(false); this.over.add(this.land.group); this.finish(this.over, dt);
  }
  private finish(s: THREE.Scene, dt: number): void { const p = this.post.u; p.uTime.value = this.t; p.uBloom.value = live.bloom; p.uSat.value = live.sat; p.uWobble.value = 0; this.post.step(dt); this.post.render(s, this.cam); this.gl.info.reset(); }
  /** Where a river point lands on the screen, in css pixels. */
  screen(x: number, z: number, y = 0): { x: number; y: number } { const v = new THREE.Vector3(x, levelAt(z) + y, -z).project(this.cam); return { x: (v.x * 0.5 + 0.5) * this.w, y: (0.5 - v.y * 0.5) * this.h }; }
  screenSky(x: number, z: number): { x: number; y: number } { const v = new THREE.Vector3(x, 1.5, -z).project(this.cam); return { x: (v.x * 0.5 + 0.5) * this.w, y: (0.5 - v.y * 0.5) * this.h }; }
  /** The point on the water under a css pixel. */
  pick(px: number, py: number, y = this.cy): { x: number; z: number } | null { const v = new THREE.Vector3((px / this.w) * 2 - 1, 1 - (py / this.h) * 2, 0.5).unproject(this.cam).sub(this.cam.position); if (v.y > -1e-4) return null; const k = (y - this.cam.position.y) / v.y; return { x: this.cam.position.x + v.x * k, z: -(this.cam.position.z + v.z * k) }; }
  pickSky(px: number, py: number): { x: number; z: number } | null { return this.pick(px, py, 1.4); }
  /** River units under one css pixel. */
  get perPixel(): number { return VIEW_W / Math.min(this.w, this.h * 1.15); }
}
