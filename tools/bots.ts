import { KOI } from '../src/sim/koi.ts';
import { Rng } from '../src/sim/rng.ts';
import { DT, Run, noPerk, type Perk } from '../src/sim/run.ts';
import { STAGES, fallZ, half, mid } from '../src/sim/river.ts';

/** speed: finger speed in river units; ring: how often it circles instead of just swimming through; dodge: chance to notice a blow coming; rest: pause between moves; charge: rings drawn under a fall; wild: how badly rings miss their mark */
export interface Skill { speed: number; ring: number; dodge: number; rest: number; charge: number; wild: number; pick: 'random' | 'good' }
export const BOTS: Record<string, Skill> = {
  idle: { speed: 0, ring: 0, dodge: 0, rest: 1, charge: 0, wild: 0, pick: 'random' },
  newbie: { speed: 6, ring: 0.45, dodge: 0.15, rest: 0.55, charge: 1, wild: 0.5, pick: 'random' },
  okay: { speed: 8.5, ring: 0.85, dodge: 0.5, rest: 0.3, charge: 2, wild: 0.25, pick: 'random' },
  skilled: { speed: 11, ring: 1, dodge: 0.8, rest: 0.14, charge: 3, wild: 0.1, pick: 'good' },
  master: { speed: 14, ring: 1, dodge: 0.97, rest: 0.05, charge: 3, wild: 0.03, pick: 'good' },
};
const LIKE: Record<string, number> = { scale: 9, long: 8, extra: 8, spawn: 7, ward: 7, pull: 6, chain: 5, stun: 5, petal: 4, escape: 4, spring: 3, calm: 3, gild: 2, name: 1 };

/** A stand-in for a hand: it only sees positions, and only moves `run.aim`. */
export function pilot(k: Skill, seed = 1): (r: Run) => void {
  const rng = new Rng(seed * 977 + 5); let goal: { id: number; kind: 's' | 'b' | 'f'; ring: boolean; R: number; ox: number; oz: number } | null = null, a = 0, swept = -1, wait = 0, dodgeT = 0, dx = 0, dz = 0; const seen = new Set<string>(); let poolRings = 0, dir = 1, stage = -1;
  return (r) => {
    if (r.phase === 'card') { const o = r.offer; if (o.length && r.pt > 0.2) r.choose(k.pick === 'good' ? [...o].sort((p, q) => LIKE[q] - LIKE[p])[0] : rng.pick(o)); goal = null; return; }
    if (k.speed <= 0 && r.phase !== 'pool') return; if (r.stage !== stage) { stage = r.stage; poolRings = 0; goal = null; seen.clear(); }
    const to = (x: number, z: number, v = k.speed): void => { const ax = r.aim.x, az = r.aim.z, tx = x - ax, tz = z - r.cam - az, d = Math.hypot(tx, tz), s = v * DT; if (d <= s) { r.aim.x = x; r.aim.z = z - r.cam; } else { r.aim.x += (tx / d) * s; r.aim.z += (tz / d) * s; } };
    if (r.phase === 'dragon') { const s = r.stars.find((q) => q.z > r.lead.z + 0.5); if (s) to(s.x, Math.min(r.cam + 9, s.z)); return; } if (r.phase !== 'swim' && r.phase !== 'pool') return;
    wait -= DT; dodgeT -= DT;
    for (const f of r.foes) { const key = `${f.id}:${f.hits}`; if ((f.k === 'heron' || (f.k === 'cat' && k.dodge <= 0.6)) && f.st === 'aim' && f.t > 0.22 && !seen.has(key)) { seen.add(key); if (rng.chance(k.dodge)) { dodgeT = 0.6; const lx = f.tx - f.x, lz = f.tz - f.z, l = Math.hypot(lx, lz) || 1, sd = (r.lead.x - f.x) * lz - (r.lead.z - f.z) * lx > 0 ? 1 : -1; if (f.k === 'heron') { const ax = r.lead.x - f.tx || 0.1, az = r.lead.z - f.tz || 0.1, m = Math.hypot(ax, az); dx = r.lead.x + (ax / m) * 2.6; dz = r.lead.z + (az / m) * 2.6; } else { dx = r.lead.x + (lz / l) * sd * 3; dz = r.lead.z - (lx / l) * sd * 3; } goal = null; } } }
    if (dodgeT > 0) { to(dx, Math.min(dz, r.cam + 13), Math.max(9, k.speed * 1.2)); return; }
    if (r.phase === 'pool') {
      const F = fallZ(r.stage), cz = F - 6; if (r.pt < 0.5) { to(0, cz); return; }
      if (r.charge < k.charge && poolRings < k.charge + 2) { if (swept < 0) { swept = 0; a = 0; } const v = Math.max(5, k.speed); a += (v / 1.2) * DT; swept += (v / 1.2) * DT; if (swept > 7) { poolRings++; swept = 0; } to(Math.cos(a) * 1.2, cz + Math.sin(a) * 1.2, v * 1.6); return; }
      const bear = r.foes.find((f) => f.k === 'bear'); let x = 0; if (bear && rng.next() < 2) x = bear.x > 0 ? -2.2 : 2.2; if (k.dodge < 0.3) x = 0; if (r.lead.z < F - 3) to(x, F - 2.5); else if (!bear || k.dodge < 0.3 || (bear.st === 'wait' && bear.t < 0.5) || Math.abs(bear.x - r.lead.x) > 2) to(x, F + 2, 12); else to(x, F - 2.5); return;
    }
    const net = r.foes.find((f) => f.k === 'net' && f.st === 'wait' && f.z > r.lead.z - r.long() && f.z < r.lead.z + 4), log = r.foes.find((f) => f.k === 'log' && f.st !== 'gone' && f.z > r.lead.z - 1 && f.z < r.lead.z + 5 && Math.abs(f.x - r.lead.x) < 1.9), clampNet = (x: number): number => (log && k.dodge > 0.4 && !goal?.ring ? log.x + (r.lead.x > log.x ? 2.3 : -2.3) : net && rng.next() < 2 && k.dodge > 0.1 ? (net.side > 0 ? Math.min(x, net.x - r.wide() * 0.8 - 0.3) : Math.max(x, net.x + r.wide() * 0.8 + 0.3)) : x);
    const spot = (): { x: number; z: number; r: number } | null => { if (!goal) return null; if (goal.kind === 's') { const s = r.shoals.find((q) => q.id === goal!.id); return s ? { x: s.x, z: s.z, r: s.named >= 0 ? 1.3 : s.r } : null; } if (goal.kind === 'b') { const b = r.buds.find((q) => q.id === goal!.id); if (!b || b.open) return null; const g = r.buds.filter((q) => !q.open && Math.hypot(q.x - b.x, q.z - b.z) < 2.6); return { x: g.reduce((p, q) => p + q.x, 0) / g.length, z: g.reduce((p, q) => p + q.z, 0) / g.length, r: g.length > 1 ? 0.75 : 0.2 }; } const f = r.foes.find((q) => q.id === goal!.id); return f && f.st !== 'gone' ? { x: f.k === 'net' ? f.tx : f.x, z: f.z, r: 0.5 } : null; };
    let p = spot(); if (goal && (!p || p.z < r.cam + 1.6)) { goal = null; p = null; swept = -1; }
    if (!goal && wait <= 0) {
      let best = 0; const zone = (z: number): boolean => z > r.cam + 2.6 && z < r.cam + 12.5, far = (x: number, z: number): number => 1.6 + Math.hypot(x - r.lead.x, z - r.lead.z);
      const pick = (id: number, kind: 's' | 'b' | 'f', v: number): void => { if (v > best) { best = v; goal = { id, kind, ring: kind !== 's' || rng.chance(k.ring), R: 0, ox: 0, oz: 0 }; } };
      for (const s of r.shoals) if (zone(s.z)) pick(s.id, 's', (s.named >= 0 ? 14 : s.n) / far(s.x, s.z)); if (k.ring > 0.6) { for (const b of r.buds) if (!b.open && zone(b.z)) pick(b.id, 'b', 6 / far(b.x, b.z)); for (const f of r.foes) if (zone(f.z) && f.st !== 'gone' && ((f.k === 'cat' && (f.st === 'rest' || (f.st === 'aim' && k.dodge > 0.6))) || (f.k === 'log' && k.dodge > 0.6) || (f.k === 'otter' && f.st !== 'wait') || (f.k === 'net' && f.st === 'wait'))) pick(f.id, 'f', (k.dodge > 0.6 ? 40 : 12) / far(f.x, f.z)); }
      if (goal) { const g = goal as { R: number; ox: number; oz: number }; p = spot(); g.R = (p?.r ?? 0.5) + 0.55; g.ox = rng.range(-1, 1) * k.wild * 1.6; g.oz = rng.range(-1, 1) * k.wild * 1.6; swept = -1; dir = rng.sign(); }
    }
    if (!goal || !p) { to(clampNet(mid(r.cam + 7) + Math.sin(r.time * 0.8) * 1.4), r.cam + 6.5, k.speed * 0.5); return; }
    const g = goal; if (!g.ring) { to(clampNet(p.x), Math.min(r.cam + 13, p.z + 0.3)); if (Math.hypot(p.x - r.lead.x, p.z - r.lead.z) < 0.6) { goal = null; wait = k.rest; } return; }
    const cx = p.x + g.ox, cz = p.z + g.oz, hw = half(cz) - 0.7, cl = (x: number): number => Math.max(mid(cz) - hw, Math.min(mid(cz) + hw, x));
    if (swept < 0) { const d = Math.atan2(r.lead.z - cz, r.lead.x - cx); to(cl(cx + Math.cos(d) * g.R), cz + Math.sin(d) * g.R); if (Math.abs(Math.hypot(r.lead.x - cx, r.lead.z - cz) - g.R) < 0.45) { swept = 0; a = d; } }
    else { const w = (k.speed / g.R) * DT; a += w * dir; swept += w; to(cl(cx + Math.cos(a) * g.R), Math.max(r.cam + 1.4, Math.min(r.cam + 13.6, cz + Math.sin(a) * g.R)), k.speed * 1.7); if (swept > 7.1) { goal = null; swept = -1; wait = k.rest * rng.range(0.5, 1.5); } }
  };
}
export interface Trip { sec: number; stage: number; won: boolean; most: number; coins: number; rings: number; chain: number; ringMax: number; blooms: number; named: number; by: string; curve: number[]; lost: number; gathered: number; beaten: number; hurt: Record<string, number>; touch: number }
export function trip(k: Skill, seed: number, gate = 1, perk: Perk = noPerk(), first = false): Trip {
  const r = new Run(seed, gate, perk, first), f = pilot(k, seed), curve: number[] = [], hurt: Record<string, number> = {}; let s = 0, touch = 0; while (r.phase !== 'won' && r.phase !== 'lost' && r.time < 420) { f(r); r.step(); if (r.stage >= s && r.phase === 'leap') { curve[s] = r.n; s = r.stage + 1; } for (const e of r.events) { if (e.t === 'lose') hurt[e.by] = (hurt[e.by] ?? 0) + e.ids.length; if (e.t === 'join' && !e.ring) touch += e.n; } r.events.length = 0; }
  return { sec: r.time, stage: r.stage, won: r.phase === 'won', most: r.most, coins: r.payout().total, rings: r.rings, chain: r.bestChain, ringMax: r.bestRing, blooms: r.blooms, named: r.kept.length, by: r.phase === 'lost' ? r.cause : '-', curve, lost: r.lost, gathered: r.gathered, beaten: r.beaten, hurt, touch };
}
if (typeof process !== 'undefined' && process.argv[1]?.replace(/\\/g, '/').endsWith('tools/bots.ts')) {
  const N = +(process.argv[2] ?? 40), gate = +(process.argv[3] ?? 1), only = process.argv[4], avg = (l: number[]): number => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length); void KOI;
  for (const [name, k] of Object.entries(BOTS)) { if (only && only !== name) continue; const l = Array.from({ length: N }, (_, i) => trip(k, i + 1, gate)), by: Record<string, number> = {}; for (const t of l) by[t.by] = (by[t.by] ?? 0) + 1;
    console.log(name.padEnd(8), `sec ${avg(l.map((t) => t.sec)).toFixed(0)} stage ${avg(l.map((t) => t.stage + 1)).toFixed(1)} [${Array.from({ length: STAGES }, (_, s) => l.filter((t) => t.stage === s && !t.won).length).join(' ')}|${l.filter((t) => t.won).length}] most ${avg(l.map((t) => t.most)).toFixed(0)} coins ${avg(l.map((t) => t.coins)).toFixed(0)} rings ${avg(l.map((t) => t.rings)).toFixed(0)} chain ${avg(l.map((t) => t.chain)).toFixed(1)} ringMax ${avg(l.map((t) => t.ringMax)).toFixed(0)} bloom ${avg(l.map((t) => t.blooms)).toFixed(0)} named ${avg(l.map((t) => t.named)).toFixed(1)} got ${avg(l.map((t) => t.gathered)).toFixed(0)} lost ${avg(l.map((t) => t.lost)).toFixed(0)} beat ${avg(l.map((t) => t.beaten)).toFixed(1)}`, JSON.stringify(by)); const hu: Record<string, number> = {}; for (const t of l) for (const [q, v] of Object.entries(t.hurt)) hu[q] = (hu[q] ?? 0) + v / l.length; console.log('         lost to', Object.entries(hu).map(([q, v]) => `${q} ${v.toFixed(0)}`).join(', '), '| touched', avg(l.map((t) => t.touch)).toFixed(0)); console.log('         school at each fall', Array.from({ length: STAGES }, (_, s) => avg(l.filter((t) => t.curve[s]).map((t) => t.curve[s])).toFixed(0)).join(' ')); }
}
