import { CARDS, type CardId } from './cards.ts';
import { KOI, PLAIN } from './koi.ts';
import { Rng } from './rng.ts';
import { POOL, SPAN, STAGES, fallZ, half, lay, mid, shoalR, type Bud, type Foe, type FoeKind, type Reach, type Shoal } from './river.ts';

export const DT = 1 / 60, STEP = 0.16, FRONT = 14.2, BACK = 1.2, FALL_AT = POOL - 0.6, MAX_FISH = 420, CHARGES = 3;
export type Phase = 'swim' | 'pool' | 'leap' | 'card' | 'dragon' | 'won' | 'lost';
export interface Fish { id: number; look: number; named: boolean; seed: number }
export interface Slot { x: number; z: number; dx: number; dz: number }
/** What the garden at home adds to a run. */
export interface Perk { start: number; reach: number; coin: number; named: number; charge: number; ward: number; petal: number; dragon: number }
export const noPerk = (): Perk => ({ start: 0, reach: 0, coin: 0, named: 0, charge: 0, ward: 0, petal: 0, dragon: 0 });
export type Ev =
  | { t: 'join'; n: number; x: number; z: number; ring: boolean; named: number; ids: number[] }
  | { t: 'ring'; poly: number[]; x: number; z: number; r: number; got: number; chain: number; buds: number; foes: number }
  | { t: 'bloom'; x: number; z: number; id: number; i: number } | { t: 'coin'; n: number; x: number; z: number }
  | { t: 'lose'; ids: number[]; x: number; z: number; by: FoeKind | 'fall' } | { t: 'ward'; x: number; z: number }
  | { t: 'aim'; id: number; k: FoeKind; x: number; z: number; tx: number; tz: number } | { t: 'strike'; id: number; k: FoeKind; x: number; z: number; tx: number; tz: number; n: number }
  | { t: 'beaten'; id: number; k: FoeKind; x: number; z: number } | { t: 'scatter'; x: number; z: number }
  | { t: 'pool'; stage: number } | { t: 'charge'; n: number; x: number; z: number } | { t: 'leap'; stage: number; n: number; charge: number } | { t: 'over'; id: number; i: number; ok: boolean } | { t: 'top'; stage: number; made: number; of: number }
  | { t: 'cards'; ids: CardId[] } | { t: 'stage'; stage: number } | { t: 'dragon' } | { t: 'star'; x: number; z: number; i: number } | { t: 'won' } | { t: 'lost' };

const FLOOR = [5, 10, 15, 21, 27, 32], FRAC = [0.14, 0.2, 0.24, 0.26, 0.28, 0.29], SPEED = [2.55, 2.75, 3.0, 3.15, 3.3, 3.6];
const NEED = [14, 28, 44, 62, 80, 100];
/** Each gate asks for this much more at every fall, and pays this much more. */
export const GATE_NEED = 0.07, GATE_PAY = 0.25;
const hash = (n: number): number => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** One run up the river. Pure rules: no picture, no sound, no clock of its own. */
export class Run {
  readonly rng: Rng; readonly gate: number; readonly perk: Perk; readonly first: boolean; phase: Phase = 'swim'; time = 0; pt = 0; stage = 0; cam = 0.5;
  /** Where the finger wants the lead fish, across and ahead of the camera. */ aim = { x: 0, z: 6 };
  lead = { x: 0, z: 6.5, vx: 0, vz: 0 }; path: number[] = []; fish: Fish[] = []; most = 0; events: Ev[] = [];
  shoals: Shoal[] = []; buds: Bud[] = []; rocks: Reach['rocks'] = []; foes: Foe[] = []; stars: { x: number; z: number; i: number }[] = [];
  chain = 0; chainT = 0; bestChain = 0; bestRing = 0; coins = 0; charge = 0; chargeT = 0; wards = 0; cards = new Map<CardId, number>(); offer: CardId[] = []; rerolls = 0;
  gathered = 0; blooms = 0; rings = 0; leapt = 0; falls = 0; beaten = 0; starsGot = 0; lost = 0; /** Named koi that have cleared a fall: they are kept whatever happens next. */ kept: number[] = []; revived = false; safe = 0; cause: FoeKind | 'fall' | '' = '';
  private uid = 1; private spawnT = 6; private leapList: { id: number; at: number; ok: boolean }[] = []; private leapI = 0; private leapMade = 0; private idle = 0; private lastAim = { x: 0, z: 6 }; private ringT = 0; private dragonT = 0; private poolT = 0;
  constructor(seed: number, gate = 1, perk: Perk = noPerk(), first = false) {
    this.rng = new Rng(seed); this.gate = gate; this.perk = perk; this.first = first;
    for (let i = 0; i < 80; i++) { const z = 6.5 - (80 - i) * STEP; this.path.push(mid(Math.max(0, z)), z); }
    this.lead.x = mid(6.5); this.aim.x = this.lead.x; for (let i = 0; i < 8 + perk.start; i++) this.fish.push(this.make(-1)); this.most = this.fish.length; this.enter(0);
  }
  private ids = (): number => this.uid++;
  private make(named: number): Fish { return { id: this.uid++, look: named >= 0 ? named : this.rng.int(0, PLAIN - 1), named: named >= 0, seed: this.rng.next() }; }
  lv(c: CardId): number { return this.cards.get(c) ?? 0; }
  private enter(stage: number): void {
    this.stage = stage; this.phase = 'swim'; this.pt = 0; this.charge = Math.min(CHARGES - 1, this.perk.charge + this.lv('spring')); this.wards = this.lv('ward') + this.perk.ward;
    const names: number[] = [], luck = 0.78 + this.perk.named + this.lv('name') * 0.3 + (this.gate - 1) * 0.02, pool = KOI.map((_, i) => i).filter((i) => KOI[i].from <= stage + Math.floor((this.gate - 1) / 2)); if (this.rng.next() < luck || (this.first && stage === 0)) for (let i = 0; i < 3; i++) names.push(this.rng.weighted(pool, (i) => [0, 8, 4, 2, 1][KOI[i].rank]));
    const r = lay(this.rng, stage, this.gate, this.ids, names, this.first); this.shoals = r.shoals; this.buds = r.buds; this.rocks = r.rocks; this.foes = r.foes; this.events.push({ t: 'stage', stage });
  }

  // ---- the shape of the school ----
  get n(): number { return this.fish.length; }
  wide(n = this.n): number { return Math.min(2.05, 0.34 + 0.155 * Math.sqrt(n)); }
  long(n = this.n): number { return Math.max(1.6, (n * 0.4) / (2 * this.wide(n))); }
  /** How much wake can be closed into a ring. */
  reach(): number { return (10.4 + this.long() * 0.55) * (1 + this.lv('long') * 0.3 + this.perk.reach); }
  /** A point on the wake, `a` behind the lead. */
  trail(a: number): Slot {
    const P = this.path, m = P.length / 2 - 1, i = Math.max(0, Math.min(m - 1, m - 1 - Math.floor(a / STEP))), f = Math.max(0, Math.min(1, a / STEP - Math.floor(a / STEP))), x1 = P[i * 2 + 2], z1 = P[i * 2 + 3], x0 = P[i * 2], z0 = P[i * 2 + 1], d = Math.hypot(x1 - x0, z1 - z0) || 1;
    return { x: x1 + (x0 - x1) * f, z: z1 + (z0 - z1) * f, dx: (x1 - x0) / d, dz: (z1 - z0) / d };
  }
  /** Where fish number i of the school swims. */
  slot(i: number): Slot {
    const n = this.n, f = this.fish[i], u = (i + 0.35 + hash(f.id) * 0.5) / Math.max(1, n), s = this.trail(u * this.long()), side = hash(f.id + 0.5) * 2 - 1, w = this.wide() * Math.min(1, 0.32 + u * 3.2) * Math.min(1, 0.3 + (1 - u) * 2.4);
    s.x += -s.dz * side * w; s.z += s.dx * side * w; const h = half(s.z) - 0.35, c = mid(s.z); s.x = Math.max(c - h, Math.min(c + h, s.x)); return s;
  }

  // ---- gaining and losing ----
  private join(n: number, x: number, z: number, ring: boolean, named = -1): void {
    n = Math.min(n, MAX_FISH - this.n); if (n <= 0) return; const ids: number[] = [];
    for (let i = 0; i < n; i++) { const f = this.make(named); ids.push(f.id); if (named >= 0) this.fish.splice(Math.min(2, this.n), 0, f); else this.fish.push(f); }
    this.gathered += n; this.most = Math.max(this.most, this.n); this.events.push({ t: 'join', n, x, z, ring, named, ids });
  }
  private pay(n: number, x: number, z: number): void { this.coins += n * (1 + this.lv('gild') * 0.35); this.events.push({ t: 'coin', n: Math.round(n), x, z }); }
  /** How many fish the coming fall asks for. */
  need(stage = this.stage): number { return Math.round(NEED[stage] * (1 + (this.gate - 1) * GATE_NEED)); }
  /** The part of the school that will clear the fall, with `charge` rings drawn under it. */
  lift(charge = this.charge): number { return Math.max(0.04, Math.min(1, ((this.n * (0.7 + 0.15 * charge)) / this.need()) ** 1.5)); }
  /** The most fish one hit may take. */
  cap(): number { const g = 1 + (this.gate - 1) * 0.09; return Math.max(1, Math.round(Math.max(FLOOR[this.stage] * g, this.n * FRAC[this.stage] * Math.min(1.7, g)) * 0.75 ** this.lv('scale'))); }
  private take(idx: number[], by: FoeKind | 'fall', x: number, z: number): number {
    if (!idx.length) return 0; if (this.safe > 0 && by !== 'fall') return 0;
    if (this.wards > 0 && by !== 'fall') { this.wards--; this.safe = 0.9; this.events.push({ t: 'ward', x, z }); return 0; }
    const gone = new Set(idx), ids: number[] = []; this.fish = this.fish.filter((f, i) => { if (!gone.has(i)) return true; ids.push(f.id); return false; }); this.lost += ids.length; this.cause = by; this.events.push({ t: 'lose', ids, x, z, by });
    const esc = Math.round(ids.length * 0.3 * this.lv('escape')); if (esc > 0 && by !== 'fall') { const sz = Math.min(this.cam + 13, z + 3.5), sx = mid(sz) + this.rng.range(-0.6, 0.6) * half(sz); this.shoals.push({ id: this.uid++, x, z, n: esc, r: shoalR(esc), vx: 0, vz: 0, hx: sx, hz: sz, scared: 1, named: -1, ph: 0 }); }
    if (!this.n) { this.phase = 'lost'; this.pt = 0; this.events.push({ t: 'lost' }); }
    return ids.length;
  }
  /** Fish nearest a point, up to the most one hit may take. */
  private near(x: number, z: number, r: number, max: number): number[] { const l: [number, number][] = []; for (let i = 0; i < this.n; i++) { const s = this.slot(i), d = Math.hypot(s.x - x, s.z - z); if (d < r) l.push([d, i]); } return l.sort((a, b) => a[0] - b[0]).slice(0, max).map((e) => e[1]); }

  // ---- time ----
  step(): void {
    this.time += DT; this.pt += DT; this.safe = Math.max(0, this.safe - DT);
    if (this.phase === 'card' || this.phase === 'won' || this.phase === 'lost') return;
    if (this.phase === 'dragon') { this.fly(); return; }
    if (this.phase === 'swim') { const end = fallZ(this.stage) - FALL_AT, v = SPEED[this.stage] * (1 + (this.gate - 1) * 0.016) * (1 - this.lv('calm') * 0.1) * (this.first && this.stage === 0 ? 0.86 : 1); this.cam = Math.min(end, this.cam + v * DT * Math.min(1, 0.35 + this.pt * 0.6)); if (this.cam >= end) { this.phase = 'pool'; this.pt = 0; this.poolT = 0; this.events.push({ t: 'pool', stage: this.stage }); } }
    this.swim(); if (this.phase === 'leap') { this.leaping(); return; }
    this.chainT -= DT; if (this.chainT <= 0) this.chain = 0; this.ringT -= DT; this.chargeT -= DT;
    if (this.lv('spawn') && (this.spawnT -= DT) <= 0) { this.spawnT = 6; const s = this.trail(this.long() * 0.6); this.join(Math.max(1, Math.round(this.n * 0.03 * this.lv('spawn'))), s.x, s.z, false); }
    this.drift(); this.hunt(); if (this.phase === 'pool') { this.poolT += DT; if (this.poolT > 9) { this.poolT = 5.6; const z = fallZ(this.stage) - 1, u = this.rng.range(-0.8, 0.8); this.foes.push({ id: this.uid++, k: 'log', x: mid(z) + u * half(z), z, st: 'wait', t: 0, tx: 0, tz: 0, hits: 0, side: 0, held: 0, hp: 1, seed: this.rng.next() }); } }
  }
  private swim(): void {
    const L = this.lead, leap = this.phase === 'leap'; let tx = this.aim.x, tz = this.cam + this.aim.z;
    const moved = Math.hypot(this.aim.x - this.lastAim.x, this.aim.z - this.lastAim.z); this.lastAim.x = this.aim.x; this.lastAim.z = this.aim.z; this.idle = moved > 0.004 ? 0 : this.idle + DT;
    if (this.idle > 0.35 && this.phase === 'pool') { const k = Math.min(1, (this.idle - 0.35) * 2); tx += Math.cos(this.time * 3.6) * 0.75 * k; tz += Math.sin(this.time * 3.6) * 0.75 * k; }
    if (leap) { tx = L.x; tz = fallZ(this.stage) + 3.2; } else { const F = fallZ(this.stage), top = this.phase === 'pool' ? F + 0.6 : this.cam + FRONT; tz = Math.max(this.cam + BACK, Math.min(top, tz)); }
    const h = half(tz) - 0.55, c = mid(tz); tx = Math.max(c - h, Math.min(c + h, tx));
    let vx = (tx - L.x) * 15, vz = (tz - L.z) * 15; const v = Math.hypot(vx, vz), max = leap ? 6 : 15; if (v > max) { vx *= max / v; vz *= max / v; } const k = 1 - Math.exp(-26 * DT); L.vx += (vx - L.vx) * k; L.vz += (vz - L.vz) * k; L.x += L.vx * DT; L.z += L.vz * DT;
    for (const r of this.rocks) { const dx = L.x - r.x, dz = L.z - r.z, d = Math.hypot(dx, dz), m = r.r + 0.25; if (d < m && d > 1e-4) { L.x = r.x + (dx / d) * m; L.z = r.z + (dz / d) * m; } }
    const P = this.path; let px = P[P.length - 2], pz = P[P.length - 1], d = Math.hypot(L.x - px, L.z - pz); while (d >= STEP) { px += ((L.x - px) / d) * STEP; pz += ((L.z - pz) / d) * STEP; P.push(px, pz); d -= STEP; if (this.idle < 0.3 && !leap) this.close(); } if (P.length > 1400) P.splice(0, 400);
    if (this.phase === 'pool' && L.z > fallZ(this.stage) - 0.25) this.startLeap();
  }

  /** Has the wake just crossed itself? Then everything inside the ring is caught. */
  private close(): void {
    if (this.ringT > 0) return; const P = this.path, m = P.length / 2, ax = P[m * 2 - 4], az = P[m * 2 - 3], bx = P[m * 2 - 2], bz = P[m * 2 - 1], back = Math.min(m - 3, Math.floor(this.reach() / STEP));
    for (let j = 9; j < back; j++) {
      const i = m - 1 - j, cx = P[i * 2], cz = P[i * 2 + 1], dx = P[i * 2 + 2], dz = P[i * 2 + 3]; if (Math.abs(cx - bx) > 0.5 || Math.abs(cz - bz) > 0.5) continue;
      const o1 = (bx - ax) * (cz - az) - (bz - az) * (cx - ax), o2 = (bx - ax) * (dz - az) - (bz - az) * (dx - ax), o3 = (dx - cx) * (az - cz) - (dz - cz) * (ax - cx), o4 = (dx - cx) * (bz - cz) - (dz - cz) * (bx - cx); if (o1 * o2 > 0 || o3 * o4 > 0) continue;
      const poly: number[] = []; let area = 0, gx = 0, gz = 0; for (let k = i + 1; k < m; k++) poly.push(P[k * 2], P[k * 2 + 1]); const q = poly.length / 2; for (let k = 0; k < q; k++) { const n = (k + 1) % q; area += poly[k * 2] * poly[n * 2 + 1] - poly[n * 2] * poly[k * 2 + 1]; gx += poly[k * 2]; gz += poly[k * 2 + 1]; } area = Math.abs(area) / 2; if (area < 0.35) return;
      this.ring(poly, gx / q, gz / q, Math.sqrt(area / Math.PI)); return;
    }
  }
  private inside(p: number[], x: number, z: number): boolean { let c = false; for (let i = 0, j = p.length / 2 - 1; i < p.length / 2; j = i++) { const zi = p[i * 2 + 1], zj = p[j * 2 + 1]; if (zi > z !== zj > z && x < ((p[j * 2] - p[i * 2]) * (z - zi)) / (zj - zi) + p[i * 2]) c = !c; } return c; }
  private ring(poly: number[], x: number, z: number, r: number): void {
    this.ringT = 0.22; this.rings++; const pull = r * (1.05 + this.lv('pull') * 0.32), has = (px: number, pz: number, pr = 0): boolean => this.inside(poly, px, pz) || Math.hypot(px - x, pz - z) < pull + pr * 0.4; let got = 0, buds = 0, foes = 0;
    const caught = this.shoals.filter((s) => has(s.x, s.z, s.r)), hit = this.foes.filter((f) => f.st !== 'gone' && f.k !== 'bear' && has(f.k === 'net' ? f.tx : f.x, f.z, 0.4)), open = this.buds.filter((b) => !b.open && has(b.x, b.z));
    const good = caught.length + hit.length + open.length > 0; if (good) { this.chain = this.chainT > 0 ? this.chain + 1 : 1; this.chainT = 3 + this.lv('chain') * 1.2; this.bestChain = Math.max(this.bestChain, this.chain); }
    const more = 1 + this.lv('extra') * 0.2 + Math.min(0.6, Math.max(0, this.chain - 1) * (0.08 + this.lv('chain') * 0.05));
    for (const s of caught) { const n = s.named >= 0 ? 1 : Math.ceil(s.n * more); got += n; this.join(n, s.x, s.z, true, s.named); if (s.named >= 0) this.pay(15 * KOI[s.named].rank, s.x, s.z); }
    this.shoals = this.shoals.filter((s) => !caught.includes(s)); this.bestRing = Math.max(this.bestRing, got);
    for (const b of open) { b.open = true; this.blooms++; this.events.push({ t: 'bloom', x: b.x, z: b.z, id: b.id, i: buds++ }); } if (buds) { this.pay(buds * (2 + this.stage * 0.6) * (1 + buds * 0.12), x, z); const add = buds * (this.lv('petal') + this.perk.petal); if (add) this.join(add, x, z, true); }
    for (const f of hit) { foes++; this.beat(f); }
    if (this.lv('stun')) for (const f of this.foes) if (f.st !== 'gone' && f.k !== 'bear' && !hit.includes(f) && Math.hypot(f.x - x, f.z - z) < r + 2.2 + this.lv('stun')) { f.st = 'rest'; f.t = 0; }
    this.events.push({ t: 'ring', poly, x, z, r, got, chain: this.chain, buds, foes });
    if (this.phase === 'pool' && this.charge < CHARGES && this.chargeT <= 0 && r > 0.6) { this.charge++; this.chargeT = 0.4; this.events.push({ t: 'charge', n: this.charge, x, z }); }
  }
  private beat(f: Foe): void { f.st = 'gone'; f.t = 0; this.beaten++; this.events.push({ t: 'beaten', id: f.id, k: f.k, x: f.x, z: f.z }); this.pay(({ heron: 8, cat: 14, otter: 12, net: 8, log: 6, bear: 0 } as const)[f.k] * (1 + this.stage * 0.25), f.x, f.z); const back = f.k === 'net' ? f.held + 2 : f.k === 'cat' ? 3 + this.stage + f.held : f.held; if (back) this.join(back, f.x, f.z, true); }

  // ---- the river's life ----
  private drift(): void {
    const L = this.lead;
    for (const s of this.shoals) {
      if (s.z < this.cam - 3) continue; const dx = s.x - L.x, dz = s.z - L.z, d = Math.hypot(dx, dz) || 1; s.scared = Math.max(0, s.scared - DT);
      if (s.named >= 0) { if (d < 1.7) { s.hx = s.x + (dx / d) * 1.6; s.hz = s.z + (dz / d) * 1.2 + 0.4; } }
      else if (d < s.r + 0.45 && s.scared <= 0) { const k = Math.max(1, Math.ceil(s.n * 0.2)); this.join(k, s.x, s.z, false); s.n -= k; s.r = shoalR(s.n); s.scared = 2; this.events.push({ t: 'scatter', x: s.x, z: s.z }); const a = Math.atan2(dz, dx) + this.rng.range(-0.7, 0.7); s.hx = s.x + Math.cos(a) * 3.4; s.hz = s.z + Math.sin(a) * 2.4 + 1.2; }
      const h = half(s.hz) - 0.8, c = mid(s.hz); s.hx = Math.max(c - h, Math.min(c + h, s.hx)); const w = s.scared > 0 ? 5 : s.named >= 0 ? 2.6 : 0.8; const gx = s.hx + Math.sin(this.time * 0.7 + s.ph) * 0.5 - s.x, gz = s.hz + Math.cos(this.time * 0.5 + s.ph * 1.7) * 0.4 - s.z, gd = Math.hypot(gx, gz) || 1, sp = Math.min(w, gd * 2.4); s.vx += ((gx / gd) * sp - s.vx) * 0.12; s.vz += ((gz / gd) * sp - s.vz) * 0.12; s.x += s.vx * DT; s.z += s.vz * DT;
    }
    this.shoals = this.shoals.filter((s) => s.n > 0 && s.z > this.cam - 4);
  }
  private hunt(): void {
    const L = this.lead, g = 1 + (this.gate - 1) * 0.05;
    for (const f of this.foes) {
      if (f.st === 'gone') { f.t += DT; continue; } if (f.z > this.cam + 15.5 || f.z < this.cam - 5) { if (f.k !== 'otter') continue; } f.t += DT;
      switch (f.k) {
        case 'heron': {
          if (f.st === 'wait' && f.t > 0.5 && f.hits < 3) { // looks down its beak at the head of the school, or at the body if that is closer
            let bx = L.x + L.vx * 0.25, bz = L.z + L.vz * 0.25, bd = Math.hypot(bx - f.x, bz - f.z); if (bd > 5.6) { const s = this.trail(this.long() * 0.45); bx = s.x; bz = s.z; bd = Math.hypot(bx - f.x, bz - f.z); }
            if (bd < 5.6) { f.st = 'aim'; f.t = 0; f.tx = bx; f.tz = bz; this.events.push({ t: 'aim', id: f.id, k: 'heron', x: f.x, z: f.z, tx: bx, tz: bz }); }
          } else if (f.st === 'aim' && f.t > 0.92 / g) { f.st = 'strike'; f.t = 0; f.hits++; const n = this.take(this.near(f.tx, f.tz, 0.95, this.cap()), 'heron', f.tx, f.tz); this.events.push({ t: 'strike', id: f.id, k: 'heron', x: f.x, z: f.z, tx: f.tx, tz: f.tz, n }); }
          else if (f.st === 'strike' && f.t > 0.4) { f.st = 'rest'; f.t = 0; } else if (f.st === 'rest' && f.t > 1.7 / g) { f.st = 'wait'; f.t = 0.5; }
          break;
        }
        case 'cat': {
          if (f.st === 'wait') { if (Math.hypot(L.x - f.x, L.z - f.z) < 4.6) { f.st = 'aim'; f.t = 0; } }
          else if (f.st === 'aim') { const s = f.t < 0.85 ? { x: L.x + L.vx * 0.2, z: L.z + L.vz * 0.2 } : null; if (s) { const d = Math.hypot(s.x - f.x, s.z - f.z) || 1, k = 6.5; f.tx = f.x + ((s.x - f.x) / d) * k; f.tz = f.z + ((s.z - f.z) / d) * k; } if (f.t < DT * 1.5) this.events.push({ t: 'aim', id: f.id, k: 'cat', x: f.x, z: f.z, tx: f.tx, tz: f.tz }); if (f.t > 1.35 / g) { f.st = 'strike'; f.t = 0; this.events.push({ t: 'strike', id: f.id, k: 'cat', x: f.x, z: f.z, tx: f.tx, tz: f.tz, n: 0 }); } }
          else if (f.st === 'strike') { const d = Math.hypot(f.tx - f.x, f.tz - f.z), v = 13 * DT; if (d > v) { f.x += ((f.tx - f.x) / d) * v; f.z += ((f.tz - f.z) / d) * v; } const room = this.cap() - f.held; if (room > 0) f.held += this.take(this.near(f.x, f.z, 0.62, Math.min(room, 3)), 'cat', f.x, f.z); if (d <= v || f.t > 0.7) { f.st = 'rest'; f.t = 0; } }
          else if (f.st === 'rest' && f.t > 2.6) { f.st = 'gone'; f.t = 0; }
          break;
        }
        case 'otter': {
          if (f.st === 'wait') { if (this.cam > f.z - 4) { f.st = 'strike'; f.t = 0; f.z = this.cam - 1.5; f.x = mid(f.z) + f.side * 2; this.events.push({ t: 'aim', id: f.id, k: 'otter', x: f.x, z: f.z, tx: f.x, tz: f.z }); } break; }
          const s = this.trail(this.long() * 0.96), dx = s.x - f.x, dz = s.z - f.z, d = Math.hypot(dx, dz) || 1, v = (f.st === 'rest' ? 1 : 4.7 * g) * DT; f.x += (dx / d) * Math.min(v, d); f.z += (dz / d) * Math.min(v, d); f.tx = dx / d; f.tz = dz / d; f.side += DT;
          if (f.st === 'rest' && f.t > 0.75) { f.st = 'strike'; f.t = 0; } else if (f.st === 'strike' && d < 0.75) { const n = this.take(this.near(f.x, f.z, 1.1, Math.max(1, Math.round(this.cap() * 0.3))), 'otter', f.x, f.z); f.held += Math.floor(n / 2); f.hits++; f.st = 'rest'; f.t = 0; this.events.push({ t: 'strike', id: f.id, k: 'otter', x: f.x, z: f.z, tx: s.x, tz: s.z, n }); }
          if (f.hits >= 5) { f.st = 'gone'; f.t = 0; }
          break;
        }
        case 'net': {
          f.tx = f.x; if (f.t < 0.11 || f.st !== 'wait') break; f.t = 0; const cap = this.cap(); if (f.held >= cap) { f.st = 'rest'; break; } const l: number[] = [];
          for (let i = 0; i < this.n && l.length < Math.max(1, Math.round(cap * 0.18)); i++) { const s = this.slot(i); if (Math.abs(s.z - f.z) < 0.22 && (s.x - f.x) * f.side > 0) l.push(i); }
          if (l.length) { const s = this.slot(l[0]), n = this.take(l, 'net', s.x, f.z); f.held += n; if (n) this.events.push({ t: 'strike', id: f.id, k: 'net', x: s.x, z: f.z, tx: s.x, tz: f.z, n }); }
          break;
        }
        case 'log': {
          f.z -= (1.5 + f.seed * 0.7) * DT * (this.phase === 'pool' ? 1.6 : 1); f.side = f.seed * 0.9 - 0.45 + Math.sin(this.time * 0.6 + f.seed * 9) * 0.2; if (f.held >= this.cap()) break; const cx = Math.cos(f.side), cz = Math.sin(f.side), l: number[] = [];
          for (let i = 0; i < this.n && l.length < 2; i++) { const s = this.slot(i), dx = s.x - f.x, dz = s.z - f.z, a = Math.max(-1.05, Math.min(1.05, dx * cx + dz * cz)); if (Math.hypot(dx - a * cx, dz - a * cz) < 0.36) l.push(i); }
          if (l.length && f.t > 0.09) { f.t = 0; const s = this.slot(l[0]), n = this.take(l, 'log', s.x, s.z); f.held += n; if (n) this.events.push({ t: 'strike', id: f.id, k: 'log', x: s.x, z: s.z, tx: f.x, tz: f.z, n }); }
          break;
        }
        case 'bear': this.bear(f); break;
      }
    }
    this.foes = this.foes.filter((f) => f.z > this.cam - 7 && !(f.st === 'gone' && f.t > 3));
  }
  /** The bear walks the lip of the fall and swipes on a steady beat: leave when the paw has just come down. */
  private bear(f: Foe): void {
    f.t += this.phase === 'leap' ? DT : 0; const beat = 2.1 / (1 + (this.gate - 1) * 0.03);
    if (f.st === 'wait') { f.x += Math.sign(f.seed - 0.5) * Math.sin(this.time * 0.55 + f.seed * 6) * 1.1 * DT; if (f.t > beat - 0.7) { f.st = 'aim'; f.t = 0; this.events.push({ t: 'aim', id: f.id, k: 'bear', x: f.x, z: f.z, tx: f.x, tz: f.z }); } }
    else if (f.st === 'aim' && f.t > 0.7) { f.st = 'strike'; f.t = 0; let n = 0; if (this.phase === 'leap' && Math.abs(this.lead.x - f.x) < 1.75) { const max = this.cap(), l: number[] = []; for (const e of this.leapList) if (l.length < max && Math.abs(e.at - this.pt) < 0.34 && e.ok) { const i = this.fish.findIndex((q) => q.id === e.id); if (i >= 0) l.push(i); } n = this.take(l, 'bear', f.x, f.z); } this.events.push({ t: 'strike', id: f.id, k: 'bear', x: f.x, z: f.z, tx: f.x, tz: f.z - 0.6, n }); }
    else if (f.st === 'strike' && f.t > 0.45) { f.st = 'wait'; f.t = 0; }
  }

  // ---- the fall ----
  private startLeap(): void {
    this.phase = 'leap'; this.pt = 0; this.leapI = 0; this.leapMade = 0; const gap = Math.min(0.055, 2.5 / Math.max(1, this.n)), p = this.lift();
    this.leapList = this.fish.map((f, i) => ({ id: f.id, at: 0.12 + i * gap, ok: f.named || this.rng.next() < p })); this.foes = this.foes.filter((f) => f.k === 'bear'); this.events.push({ t: 'leap', stage: this.stage, n: this.n, charge: this.charge });
  }
  /** When each fish leaves the water, for the picture. */
  leaps(): readonly { id: number; at: number; ok: boolean }[] { return this.leapList; }
  private leaping(): void {
    for (const f of this.foes) if (f.k === 'bear') this.bear(f); if (this.phase !== 'leap') return;
    while (this.leapI < this.leapList.length && this.pt >= this.leapList[this.leapI].at + 0.55) { const e = this.leapList[this.leapI++], i = this.fish.findIndex((f) => f.id === e.id); if (i < 0) continue; this.events.push({ t: 'over', id: e.id, i: this.leapMade, ok: e.ok }); if (e.ok) this.leapMade++; else this.take([i], 'fall', this.lead.x, fallZ(this.stage)); if (this.phase !== 'leap') return; }
    if (this.leapI >= this.leapList.length && this.pt > (this.leapList.at(-1)?.at ?? 0) + 1.35) this.top();
  }
  private top(): void {
    this.falls++; this.leapt += this.leapMade; const F = fallZ(this.stage); if (this.charge >= CHARGES) this.join(Math.max(2, Math.round(this.n * 0.08)), this.lead.x, F + 1, true); this.pay(this.leapMade * (0.35 + this.stage * 0.2), this.lead.x, F + 2);
    for (const f of this.fish) if (f.named) { this.kept.push(f.look); f.named = false; } this.events.push({ t: 'top', stage: this.stage, made: this.leapMade, of: this.leapList.length });
    if (this.stage === STAGES - 1 && this.leapMade < this.need() * 0.18) { this.cause = 'fall'; this.phase = 'lost'; this.pt = 0; this.events.push({ t: 'lost' }); return; }
    if (this.stage === STAGES - 1) { this.phase = 'dragon'; this.pt = 0; this.dragonT = 12 + this.perk.dragon; this.cam = F + 0.5; this.stars = []; let i = 0; for (let z = F + 9; z < F + 140; z += 2.1) { const w = Math.floor(z / 14) % 3, u = w === 0 ? Math.sin(z * 0.42) * 3.2 : w === 1 ? Math.sin(z * 0.9) * 1.6 + 1.6 : -Math.sin(z * 0.6) * 3; this.stars.push({ x: u, z, i: i++ }); if (w === 1) this.stars.push({ x: -u, z, i: i++ }); } this.events.push({ t: 'dragon' }); return; }
    this.phase = 'card'; this.pt = 0; this.deal();
  }
  private deal(): void { const l = CARDS.filter((c) => this.lv(c.id) < c.max && !(c.id === 'spring' && this.perk.charge + this.lv('spring') >= CHARGES - 1)), out: CardId[] = []; while (out.length < 3 && l.length) out.push(l.splice(this.rng.int(0, l.length - 1), 1)[0].id); this.offer = out; this.events.push({ t: 'cards', ids: out }); }
  reroll(): void { if (this.phase === 'card') { this.rerolls++; this.deal(); } }
  choose(c: CardId): void { if (this.phase !== 'card' || !this.offer.includes(c)) return; this.cards.set(c, this.lv(c) + 1); this.offer = []; const s = this.stage + 1; this.cam = s * SPAN + 0.5; this.aim = { x: this.lead.x, z: Math.max(3, this.lead.z - this.cam) }; this.enter(s); }

  /** Past the last fall the school is a dragon, and the sky is full of stars. */
  private fly(): void {
    this.dragonT -= DT; this.cam += 9.5 * DT; const L = this.lead, tx = Math.max(-4.3, Math.min(4.3, this.aim.x)), tz = this.cam + Math.max(3, Math.min(FRONT, this.aim.z)), k = 1 - Math.exp(-9 * DT); L.vx = ((tx - L.x) * k) / DT; L.vz = ((tz - L.z) * k) / DT; L.x += (tx - L.x) * k; L.z += (tz - L.z) * k;
    const P = this.path; let px = P[P.length - 2], pz = P[P.length - 1], d = Math.hypot(L.x - px, L.z - pz); while (d >= STEP) { px += ((L.x - px) / d) * STEP; pz += ((L.z - pz) / d) * STEP; P.push(px, pz); d -= STEP; } if (P.length > 1400) P.splice(0, 400);
    this.stars = this.stars.filter((s) => { if (Math.hypot(s.x - L.x, s.z - L.z) < 1.25) { this.starsGot++; this.coins += (3 + this.gate * 0.5) * (1 + this.lv('gild') * 0.35); this.events.push({ t: 'star', x: s.x, z: s.z, i: this.starsGot }); return false; } return s.z > this.cam - 3; });
    if (this.dragonT <= 0) { this.phase = 'won'; this.pt = 0; this.events.push({ t: 'won' }); }
  }
  get dragonLeft(): number { return Math.max(0, this.dragonT); }

  /** Brings back part of a lost school, once a run. */
  revive(): void { if (this.phase !== 'lost' || this.revived) return; this.revived = true; const back = Math.max(8, Math.round(this.most * 0.4)); for (let i = 0; i < back; i++) this.fish.push(this.make(-1)); this.safe = 3; this.foes = this.foes.filter((f) => f.k === 'bear'); const F = fallZ(this.stage); this.phase = this.cam >= F - FALL_AT - 1e-6 ? 'pool' : 'swim'; this.lead.z = Math.min(this.lead.z, F - 3); this.aim = { x: this.lead.x, z: this.lead.z - this.cam }; this.pt = 1; }
  /** Fish rescued from a fall that failed, and everything else, turned into coins. */
  payout(): { coins: number; bonus: number; total: number } { const base = Math.round(this.coins + this.gathered * 0.25), bonus = 1 + (this.gate - 1) * GATE_PAY + this.perk.coin; return { coins: base, bonus, total: Math.round(base * bonus) }; }
}
