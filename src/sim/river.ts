import { Rng } from './rng.ts';
/** The shape of the river, and what waits in each reach. x runs across, z runs upstream. */
export const REACH = 64, POOL = 13, STAGES = 6;
export const STAGE = [
  { id: 'spring', ko: '벚꽃 여울', en: 'Cherry Shallows' }, { id: 'lotus', ko: '연꽃 늪', en: 'Lotus Marsh' }, { id: 'rain', ko: '장마 여울', en: 'Monsoon Run' },
  { id: 'maple', ko: '단풍 계곡', en: 'Maple Gorge' }, { id: 'lantern', ko: '등불 강', en: 'Lantern River' }, { id: 'gate', ko: '용문', en: 'Dragon Gate' },
] as const;
/** Each stage is its reach, then the pool under its fall. */
export const SPAN = REACH + POOL;
export const stageAt = (z: number): number => Math.max(0, Math.min(STAGES - 1, Math.floor(z / SPAN)));
export const fallZ = (stage: number): number => (stage + 1) * SPAN;
export const mid = (z: number): number => { const k = pinch(z); return (Math.sin(z * 0.061) * 0.75 + Math.sin(z * 0.023 + 1.3) * 0.6) * k; };
/** 0 at a fall, 1 away from it: the river runs straight where it drops. */
export const pinch = (z: number): number => { const m = ((z % SPAN) + SPAN) % SPAN, d = Math.min(m, SPAN - m); const t = Math.max(0, Math.min(1, (d - 3) / 12)); return t * t * (3 - 2 * t); };
export const half = (z: number): number => 4.35 + Math.sin(z * 0.047 + 0.6) * 0.35 * pinch(z);

export type FoeKind = 'heron' | 'cat' | 'otter' | 'net' | 'log' | 'bear';
export interface Shoal { id: number; x: number; z: number; n: number; r: number; vx: number; vz: number; hx: number; hz: number; scared: number; named: number; ph: number }
export interface Bud { id: number; x: number; z: number; open: boolean; seed: number }
export interface Rock { x: number; z: number; r: number; seed: number }
export interface Foe { id: number; k: FoeKind; x: number; z: number; st: 'wait' | 'aim' | 'strike' | 'rest' | 'gone'; t: number; tx: number; tz: number; hits: number; /** nets: the bank side it hangs from; logs: drift */ side: number; held: number; hp: number; seed: number }
export interface Reach { shoals: Shoal[]; buds: Bud[]; rocks: Rock[]; foes: Foe[] }

export const shoalR = (n: number): number => 0.35 + 0.17 * Math.sqrt(n);
interface Mix { herons: number; cats: number; otters: number; nets: number; logs: number }
const MIX: Mix[] = [
  { herons: 1, cats: 0, otters: 0, nets: 0, logs: 0 }, { herons: 2, cats: 2, otters: 0, nets: 0, logs: 0 }, { herons: 1, cats: 2, otters: 1, nets: 0, logs: 4 },
  { herons: 2, cats: 2, otters: 1, nets: 2, logs: 2 }, { herons: 2, cats: 3, otters: 2, nets: 2, logs: 0 }, { herons: 2, cats: 2, otters: 2, nets: 1, logs: 4 },
];
/** Fish to be found in each reach, before the gate's own difficulty. */
const STOCK = [36, 70, 108, 145, 182, 190];

/** Lays out one reach. `first` is the very first river: it teaches, so its opening is fixed. */
export function lay(rng: Rng, stage: number, gate: number, ids: () => number, named: number[], first: boolean): Reach {
  const z0 = stage * SPAN, out: Reach = { shoals: [], buds: [], rocks: [], foes: [] }, m = MIX[stage], hard = 1 + (gate - 1) * 0.07;
  const at = (z: number, u: number): number => mid(z) + u * (half(z) - 0.9);
  const shoal = (z: number, u: number, n: number, nm = -1): void => { const x = at(z, u); out.shoals.push({ id: ids(), x, z, n, r: nm >= 0 ? 0.5 : shoalR(n), vx: 0, vz: 0, hx: x, hz: z, scared: 0, named: nm, ph: rng.range(0, 6.28) }); };
  const buds = (z: number, u: number, n: number): void => { const cx = at(z, u * 0.6), r = 0.55 + n * 0.11, a0 = rng.range(0, 6.28); for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 6.283; out.buds.push({ id: ids(), x: cx + Math.cos(a) * r * (n > 1 ? 1 : 0), z: z + Math.sin(a) * r * (n > 1 ? 1 : 0), open: false, seed: rng.next() }); } };
  const foe = (k: FoeKind, z: number, u: number, side = 0): void => { out.foes.push({ id: ids(), k, x: at(z, u), z, st: 'wait', t: 0, tx: 0, tz: 0, hits: 0, side, held: 0, hp: 1, seed: rng.next() }); };
  const rock = (z: number, u: number, r: number): void => { out.rocks.push({ x: at(z, u), z, r, seed: rng.next() }); };
  let start = z0 + 11;
  if (first && stage === 0) { shoal(z0 + 10, 0, 4); shoal(z0 + 16, -0.45, 5); buds(z0 + 23, 0.4, 3); shoal(z0 + 30, 0.1, 6); start = z0 + 38; }
  // The reach is cut into beats; every beat has something to gather, and foes are dealt over them.
  const end = z0 + REACH - 4, beats = Math.floor((end - start) / 7.2), deck: FoeKind[] = [];
  const many = (n: number): number => Math.round(n * (first && stage === 0 ? 0.7 : 1) * Math.min(1.5, (stage < 3 ? 0.94 : 0.84) + (gate - 1) * 0.055));
  for (const [k, n] of [['heron', m.herons], ['cat', m.cats], ['otter', m.otters], ['net', m.nets], ['log', m.logs]] as const) for (let i = 0; i < many(n); i++) deck.push(k);
  for (let i = deck.length - 1; i > 0; i--) { const j = rng.int(0, i); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  let left = STOCK[stage] / Math.sqrt(hard) - out.shoals.reduce((a, s) => a + s.n, 0), side = rng.sign() as number;
  const slots: FoeKind[][] = Array.from({ length: beats }, () => []); deck.forEach((k, i) => slots[(stage === 0 ? beats - 1 - (i % beats) : (i * 3 + 1) % beats)].push(k));
  const special = named.length ? rng.int(1, Math.max(1, beats - 2)) : -1;
  for (let b = 0; b < beats; b++) {
    const z = start + b * 7.2 + rng.range(-0.8, 0.8); side = rng.chance(0.75) ? -side : side; const share = Math.max(2, Math.round((left / (beats - b)) * rng.range(0.75, 1.3)));
    const big = share >= 12 && rng.chance(0.4), parts = big ? 1 : share >= 9 ? 2 : 1;
    for (let i = 0; i < parts; i++) shoal(z + rng.range(-1.2, 1.2) + i * 2.4, (i ? -side : side) * rng.range(0.15, 0.75), Math.max(2, Math.round(share / parts))); left -= share;
    if (rng.chance(stage === 1 ? 0.95 : 0.55)) buds(z + 3.4, -side * rng.range(0.2, 0.9), rng.int(3, stage === 1 ? 6 : 5));
    if (rng.chance(0.5)) rock(z + rng.range(2.4, 4.4), side * rng.range(0.55, 1.05), rng.range(0.45, 0.85));
    for (const k of slots[b]) {
      if (k === 'heron') foe('heron', z + 1.5, side * 1.12, side); else if (k === 'cat') foe('cat', z + rng.range(1, 3), rng.range(-0.5, 0.5));
      else if (k === 'otter') foe('otter', z, side * 0.8, side); else if (k === 'net') foe('net', z + 3.6, side * rng.range(0.02, 0.28), side); else foe('log', z + 9, rng.range(-0.75, 0.75), 0);
    }
    if (b === special) shoal(z + 4.6, -side * 0.25, 1, rng.pick(named));
  }
  if (rng.chance(0.5) && stage > 0) foe('bear', fallZ(stage) + 0.2, rng.range(-0.7, 0.7)); else if (stage >= 3) foe('bear', fallZ(stage) + 0.2, rng.range(-0.7, 0.7));
  return out;
}
