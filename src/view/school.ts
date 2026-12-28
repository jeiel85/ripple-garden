import type { Ev, Run, Slot } from '../sim/run.ts';
import { fallZ, half, mid } from '../sim/river.ts';
import type { Motes } from './fx.ts';
import { CAP, type Shoalmesh } from './koi.ts';
import type { Ripples } from './ripple.ts';
import { FALL_H, levelAt } from './wet.ts';

const ease = (k: number, dt: number): number => 1 - Math.exp(-k * dt), hash = (n: number): number => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }, clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const wrap = (a: number): number => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };
export interface Body { x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; beat: number; bend: number; pitch: number; seen: number; air: boolean; swirl: number; sx: number; sz: number; sr: number; sa: number; glow: number; roll: number; look: number; seed: number; size: number; fx: number; fz: number; up: boolean; /** It has cleared this fall and only swims until the others are up. */ done: boolean }
interface Ghost { b: Body; t: number; mode: 'flee' | 'fall' }
const LEN = 1.12;

/** Turns the rules' tidy slots into fish that swim, swirl, leap and flee. */
export class School {
  bodies = new Map<number, Body>(); private ghosts: Ghost[] = []; private frame = 0; private mesh: Shoalmesh; private rip: Ripples; private fx: Motes; landed = 0; onLand: (ok: boolean, x: number, z: number) => void = () => {};
  constructor(mesh: Shoalmesh, rip: Ripples, fx: Motes) { this.mesh = mesh; this.rip = rip; this.fx = fx; }
  clear(): void { this.bodies.clear(); this.ghosts.length = 0; }
  private body(x: number, z: number, yaw: number, look: number, seed: number, size: number): Body { return { x, y: levelAt(z) - 0.5, z, vx: 0, vy: 0, vz: 0, yaw, beat: seed * 6.28, bend: 0, pitch: 0, seen: this.frame, air: false, swirl: 0, sx: 0, sz: 0, sr: 0, sa: 0, glow: 0, roll: 0, look, seed, size, fx: 0, fz: 0, up: false, done: false }; }
  event(e: Ev, run: Run): void {
    if (e.t === 'join') { const near = [...this.bodies].filter(([k, b]) => k < 0 && Math.hypot(b.x - e.x, b.z - e.z) < 2.6).sort((p, q) => Math.hypot(p[1].x - e.x, p[1].z - e.z) - Math.hypot(q[1].x - e.x, q[1].z - e.z)); for (const id of e.ids) { const f = run.fish.find((q) => q.id === id); if (!f) continue; const o = near.shift(), s = f.seed; let b: Body; if (o) { b = o[1]; this.bodies.delete(o[0]); if (f.named) b.look = f.look; else f.look = b.look; f.seed = b.seed; } else b = this.body(e.x + (hash(id) - 0.5) * 1.4, e.z + (hash(id + 0.3) - 0.5) * 1.4, s * 6.28, f.look, s, 1); if (e.ring) { b.glow = f.named ? 2.2 : 1.1; if (hash(id * 3.3) < 0.4) { b.air = true; b.up = false; b.vy = 2.6 + hash(id * 5) * 1.7; b.y = levelAt(b.z); } } this.bodies.set(id, b); } }
    else if (e.t === 'ring') { for (const f of run.fish) { const b = this.bodies.get(f.id); if (b && Math.hypot(b.x - e.x, b.z - e.z) < e.r * 1.4 + 0.4 && b.glow > 0.4) { b.swirl = 0.5; b.sx = e.x; b.sz = e.z; b.sr = Math.hypot(b.x - e.x, b.z - e.z); b.sa = Math.atan2(b.z - e.z, b.x - e.x); } } }
    else if (e.t === 'lose') for (const id of e.ids) { const b = this.bodies.get(id); if (!b) continue; this.bodies.delete(id); if (e.by === 'fall') this.ghosts.push({ b, t: 0, mode: 'fall' }); else { const a = Math.atan2(b.z - e.z, b.x - e.x) + (hash(id) - 0.5); b.vx = Math.cos(a) * 5; b.vz = Math.sin(a) * 5; if (hash(id * 7) < 0.5) { b.air = true; b.up = false; b.vy = 3.2 + hash(id) * 2; b.y = levelAt(b.z); } this.ghosts.push({ b, t: 0, mode: 'flee' }); } }
  }
  /** One school for the picture: followers, drifting shoals, and those just lost. */
  update(run: Run, dt: number, t: number, over: { x: number; z: number }): void {
    this.frame++; const n = run.n, leap = run.phase === 'leap', F = fallZ(run.stage), lv = levelAt(F - 1), when = leap ? new Map(run.leaps().map((l) => [l.id, l] as const)) : null; void over; const stride = Math.max(5, Math.round(n / 14));
    for (let i = 0; i < n; i++) {
      const f = run.fish[i], s: Slot = run.slot(i); let b = this.bodies.get(f.id); if (!b) { b = this.body(s.x, s.z, Math.atan2(s.dz, s.dx), f.look, f.seed, f.named ? 1.35 : 1); this.bodies.set(f.id, b); } b.seen = this.frame; b.size = f.named ? 1.35 : 1; b.look = f.look; const L = when?.get(f.id);
      if (L) { this.jump(b, L.at, L.ok, run.pt, f.id, F, lv, run.lead.x, t, dt); continue; } b.done = false;
      const wob = 0.09 + 0.06 * f.seed; let tx = s.x + Math.sin(t * (1.1 + f.seed) + f.seed * 40) * wob, tz = s.z + Math.cos(t * (0.9 + f.seed * 0.7) + f.seed * 70) * wob, p = 10 - f.seed * 4; if (b.swirl > 0) { b.swirl -= dt; const k = 1 - b.swirl / 0.5; b.sa += dt * (13 - k * 5); const r = b.sr * (1 - k * 0.55) + 0.25; tx = b.sx + Math.cos(b.sa) * r; tz = b.sz + Math.sin(b.sa) * r; p = 16; }
      const e = ease(b.air ? 3 : 9, dt), far = Math.hypot(tx - b.x, tz - b.z), cap = Math.min(1, 13 / Math.max(0.01, far * p)); b.vx += ((tx - b.x) * p * cap - b.vx) * e; b.vz += ((tz - b.z) * p * cap - b.vz) * e; this.go(b, dt, Math.atan2(s.dz, s.dx), t); const sp = Math.hypot(b.vx, b.vz); if (sp > 2 && !b.air && (i + this.frame) % stride === 0) this.rip.drop(b.x, b.z, 0.18, 0.016 * Math.min(2, sp * 0.18)); this.put(b, f.named ? 0.5 : 0);
    }
    for (const q of run.shoals) { if (q.z > run.cam + 24) continue; const m = q.named >= 0 ? 1 : q.n; for (let i = 0; i < m; i++) { const id = -(q.id * 512 + i), h = hash(q.id * 31 + i), a = t * (0.35 + h * 0.3) * (hash(q.id) > 0.5 ? 1 : -1) + h * 40, r = q.r * Math.sqrt(hash(q.id * 7 + i + 0.5)), tx = q.x + Math.cos(a) * r, tz = q.z + Math.sin(a) * r * 0.9; let b = this.bodies.get(id); if (!b) { b = this.body(tx, tz, a, q.named >= 0 ? q.named : Math.floor(hash(q.id * 13 + i) * 6), hash(q.id * 3 + i * 1.7), q.named >= 0 ? 1.35 : 0.94); this.bodies.set(id, b); } b.seen = this.frame; const e = ease(5, dt), p = q.scared > 0 ? 7 : 4; b.vx += ((tx - b.x) * p - b.vx) * e; b.vz += ((tz - b.z) * p - b.vz) * e; this.go(b, dt, b.yaw, t); this.put(b, q.named >= 0 ? 0.75 : 0); } }
    this.ghosts = this.ghosts.filter((g) => { g.t += dt; const b = g.b; if (g.mode === 'fall') { if (b.air) { b.vy -= 13 * dt; b.vz += (-1.6 - b.vz) * ease(3, dt); b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt; b.pitch -= dt * 5; b.beat += dt * 26; if (b.z > F - 0.75) b.z = F - 0.75; if (b.y < lv) { b.air = false; b.pitch = 0; this.fx.splash(b.x, lv, -b.z, 7, 2.6); this.rip.drop(b.x, b.z, 0.28, -0.3, 0.5); b.vz = -4; } } else { b.vz += (-5 - b.vz) * ease(2, dt); b.vx *= 1 - dt * 2; this.go(b, dt, -Math.PI / 2, t); } } else { const e = 1 - dt * 0.6; b.vx *= e; b.vz *= e; this.go(b, dt, b.yaw, t); if (!b.air) b.y -= dt * 0.5; } b.glow = 0; this.put(b, 0); return g.t < (g.mode === 'fall' ? 2.6 : 1.5) && Math.abs(b.x - mid(b.z)) < half(b.z) + 1.5; });
    for (const [k, b] of this.bodies) if (b.seen !== this.frame) this.bodies.delete(k);
    if (!leap && run.phase !== 'card') { const L = run.lead, v = Math.hypot(L.vx, L.vz); if (v > 0.8) { this.rip.drop(L.x, L.z, 0.32, 0.075 * Math.min(1, v / 7), 0.1 * Math.min(1, v / 9)); } }
  }
  /** Steers a swimming fish one frame on; hops come down on their own. */
  private go(b: Body, dt: number, rest: number, t: number): void {
    b.x += b.vx * dt; b.z += b.vz * dt; const sp = Math.hypot(b.vx, b.vz), turn = wrap((sp > 0.4 ? Math.atan2(b.vz, b.vx) : rest) - b.yaw); b.yaw += turn * ease(10, dt); b.bend += (clamp(turn * 1.5, -1, 1) - b.bend) * ease(8, dt); b.beat += dt * (5 + sp * 1.7 + (b.air ? 16 : 0)); b.glow = Math.max(0, b.glow - dt * 1.5); const y = levelAt(b.z + 0.001) - 0.27 - b.seed * 0.4;
    if (b.air) { b.vy -= 11 * dt; b.y += b.vy * dt; b.pitch = clamp(b.vy * 0.22, -1, 1); if (b.vy < 0 && b.y < y + 0.2) { b.air = false; this.fx.splash(b.x, y + 0.3, -b.z, 6, 2); this.rip.drop(b.x, b.z, 0.24, -0.22, 0.4); } } else { b.y += (y + Math.sin(t * 0.8 + b.seed * 30) * 0.03 - b.y) * ease(6, dt); b.pitch *= 1 - ease(7, dt); b.roll *= 1 - ease(7, dt); }
  }
  /** Gathers at the foot of the fall, then goes up it. */
  private jump(b: Body, at: number, ok: boolean, pt: number, id: number, F: number, lv: number, lx: number, t: number, dt: number): void {
    const u = (pt - at) / 0.95, side = hash(id * 1.7) * 2 - 1; if (u < 0) { const wait = Math.min(1, -u * 2), tx = clamp(lx * 0.7 + side * 2.3, -3.6, 3.6), tz = F - 1.15 - wait * (0.6 + b.seed * 2.4); b.vx += ((tx - b.x) * 9 - b.vx) * ease(10, dt); b.vz += ((tz - b.z) * 9 - b.vz) * ease(10, dt); b.fx = b.x; b.fz = b.z; this.go(b, dt, Math.PI / 2, t); if (u > -0.05) b.pitch = 0.6; this.put(b, 0); return; }
    if (!b.up && !b.done) { b.air = true; b.up = true; b.fx = b.x; b.fz = b.z; this.fx.splash(b.x, lv, -b.z, 9, 3); this.rip.drop(b.x, b.z, 0.3, 0.4, 0.8); } const k = Math.min(1, u), top = ok ? FALL_H + 0.9 + b.seed * 1.1 : FALL_H * (0.52 + b.seed * 0.3), px = b.x, py = b.y, pz = b.z;
    if (b.up) { const peak = ok ? 0.72 : 0.6, q = k < peak ? 1 - (1 - k / peak) ** 2 : 1 - ((k - peak) / (1 - peak)) ** 2 * (ok ? (top - FALL_H + 0.3) / top : 0.5); b.y = lv - 0.2 + (top + 0.2) * q; b.x = b.fx + (lx * 0.45 + side * 2.5 - b.fx) * k; b.z = b.fz + ((ok ? F + 1.7 + b.seed * 1.4 : F - 0.75) - b.fz) * k ** 1.25; b.vx = (b.x - px) / dt; b.vy = (b.y - py) / dt; b.vz = (b.z - pz) / dt; const h = Math.hypot(b.vx, b.vz); b.pitch = Math.atan2(b.vy, Math.max(0.5, h)); const turn = wrap(Math.PI / 2 - b.vx * 0.12 - b.yaw); b.yaw += turn * ease(12, dt); b.beat += dt * 30; b.bend = Math.sin(t * 19 + b.seed * 20) * 0.7; b.roll = (hash(id * 9.1) < 0.5 ? -1 : 1) * (0.7 + b.seed * 0.6) * Math.min(1, k * 5); if (Math.random() < dt * 16) this.fx.add(0, b.x, b.y, -b.z, 0, -1, 0.6, 0.07, 0.5);
      if (k >= 1) { b.up = false; b.air = false; b.done = true; b.pitch = -0.4; this.fx.splash(b.x, lv + FALL_H, -b.z, 9, 2.8); this.rip.drop(b.x, b.z, 0.3, -0.35, 0.7); this.onLand(ok, b.x, b.z); } }
    else { const tz = F + 3.4 + b.seed * 5 + (pt - at) * 0.7, tx = side * 2.8; b.vx += ((tx - b.x) * 2 - b.vx) * ease(5, dt); b.vz += ((tz - b.z) * 2 - b.vz) * ease(5, dt); this.go(b, dt, Math.PI / 2, t); }
    this.put(b, 0);
  }
  private put(b: Body, glow: number): void { if (this.mesh.n >= CAP) return; const sp = Math.hypot(b.vx, b.vz); this.mesh.add(b.x, b.y, -b.z, b.yaw, (LEN + b.seed * 0.3) * b.size, b.beat, b.bend, b.pitch, b.look + b.roll * 0.25, b.seed, glow + b.glow * 0.8, Math.min(1.3, 0.62 + sp * 0.06)); }
}
