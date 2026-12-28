import { KOI } from '../sim/koi.ts';
import type { Run } from '../sim/run.ts';
import { GROWN, GROWN_YIELD, PIECES, bare, feed, price, type Levels, type PieceId } from './garden.ts';
import { freshJobs, progressJobs, type Job } from './jobs.ts';

export type Lang = 'ko' | 'en';
export interface Settings { sound: number; music: number; haptic: boolean; calm: boolean; quality: number; lang: Lang }
export interface Save {
  v: 1; coins: number; pearls: number; garden: Levels; gate: number; gateMax: number; runs: number; wins: number; taught: boolean; /** How many of each named koi have come home. */ koi: Record<string, number>; /** How far each has been fed up. */ grown: Record<string, number>;
  best: { most: number; falls: number; ring: number; chain: number }; jobs: Job[]; jobSeed: number; /** When the pond was last gathered, in ms. */ pond: number;
  noAds: boolean; /** Pearl packs already handed out, so one purchase is never given twice. */ tokens: string[]; bonus: { day: string; used: number }; settings: Settings;
}
export const GATES = 12, POND_HOURS = 6;
/** Bonuses that cost an advert (or nothing, once adverts are bought out) per day. */
export const BONUS_CAP = 10;
export const REVIVE_PEARLS = 10, REROLL_PEARLS = 3;
export const KEY = 'ripple.save.2';

export const fresh = (lang: Lang): Save => ({
  v: 1, coins: 0, pearls: 5, garden: bare(), gate: 1, gateMax: 1, runs: 0, wins: 0, taught: false, koi: {}, grown: {}, best: { most: 0, falls: 0, ring: 0, chain: 0 }, jobs: freshJobs(), jobSeed: 4, pond: 0, noAds: false, tokens: [], bonus: { day: '', used: 0 }, settings: { sound: 0.9, music: 0.7, haptic: true, calm: false, quality: -1, lang },
});
const num = (v: unknown, d: number, lo = 0, hi = 1e12): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
/** Anything unreadable falls back to a sane value, field by field, so a damaged save never loses the rest. */
export function repair(raw: unknown, lang: Lang): Save {
  const d = fresh(lang); if (!raw || typeof raw !== 'object') return d; const r = raw as Partial<Save>, st = (r.settings ?? {}) as Partial<Settings>;
  for (const p of PIECES) d.garden[p.id] = Math.round(num(r.garden?.[p.id], 0, 0, p.max));
  d.coins = Math.round(num(r.coins, 0)); d.pearls = Math.round(num(r.pearls, d.pearls)); d.gateMax = Math.round(num(r.gateMax, 1, 1, GATES)); d.gate = Math.round(num(r.gate, 1, 1, d.gateMax)); d.runs = Math.round(num(r.runs, 0)); d.wins = Math.round(num(r.wins, 0)); d.taught = r.taught === true; d.noAds = r.noAds === true; d.pond = num(r.pond, 0, 0, 1e14);
  d.tokens = Array.isArray(r.tokens) ? r.tokens.filter((x) => typeof x === 'string').slice(-30) : []; for (const k of ['most', 'falls', 'ring', 'chain'] as const) d.best[k] = num(r.best?.[k], 0); for (const k of KOI) { const n = Math.round(num(r.koi?.[k.id], 0, 0, 1e6)); if (n) d.koi[k.id] = n; const g = Math.round(num(r.grown?.[k.id], 0, 0, GROWN)); if (n && g) d.grown[k.id] = g; }
  d.jobSeed = num(r.jobSeed, d.jobSeed); if (Array.isArray(r.jobs) && r.jobs.length === 3 && r.jobs.every((j) => j && typeof j.id === 'string' && typeof j.goal === 'number')) d.jobs = r.jobs.map((j) => ({ id: j.id, goal: num(j.goal, 1, 1), now: num(j.now, 0), pay: num(j.pay, 3, 1, 50) }));
  if (r.bonus && typeof r.bonus.day === 'string') d.bonus = { day: r.bonus.day, used: num(r.bonus.used, 0, 0, 1e4) };
  d.settings = { sound: num(st.sound, d.settings.sound, 0, 1), music: num(st.music, d.settings.music, 0, 1), haptic: st.haptic !== false, calm: st.calm === true, quality: Math.round(num(st.quality, -1, -1, 2)), lang: st.lang === 'en' || st.lang === 'ko' ? st.lang : lang };
  return d;
}

export interface Settled { total: number; record: boolean; fresh: string[]; gateUp: number; jobs: Job[] }
export class Store {
  s: Save;
  constructor(lang: Lang) { let raw: unknown = null; try { raw = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch (e) { console.warn('save unreadable, starting from what can be saved', e); } this.s = repair(raw, lang); }
  write(): void { try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch (e) { console.warn('save not written', e); } }
  wipe(): void { const { settings, noAds, tokens } = this.s; this.s = { ...fresh(settings.lang), settings, noAds, tokens }; this.write(); }

  canBuild(): boolean { return PIECES.some((p) => { const c = price(p.id, this.s.garden[p.id]); return c > 0 && this.s.coins >= c; }); }
  build(id: PieceId): boolean { const c = price(id, this.s.garden[id]); if (!c || this.s.coins < c) return false; this.s.coins -= c; this.s.garden[id]++; this.write(); return true; }
  grown(): number { return Object.values(this.s.grown).reduce((a, b) => a + b, 0); }
  /** The price of feeding one koi up a level; 0 when it is fully grown or not at home. */
  feedPrice(id: string): number { const k = KOI.find((x) => x.id === id); return k && this.s.koi[id] ? feed(k.rank, this.s.grown[id] ?? 0) : 0; }
  canFeed(): boolean { return KOI.some((k) => { const c = this.feedPrice(k.id); return c > 0 && this.s.coins >= c; }); }
  feed(id: string): boolean { const c = this.feedPrice(id); if (!c || this.s.coins < c) return false; this.s.coins -= c; this.s.grown[id] = (this.s.grown[id] ?? 0) + 1; this.write(); return true; }
  spendPearls(n: number): boolean { if (this.s.pearls < n) return false; this.s.pearls -= n; this.write(); return true; }
  /** The named koi at home, rarest last; no more than `max` swim at once. */
  pond(max = 26): { k: number; lv: number }[] { const l: number[] = []; KOI.forEach((k, i) => { for (let j = 0; j < Math.min(3, this.s.koi[k.id] ?? 0); j++) l.push(i); }); return l.sort((a, b) => KOI[b].rank - KOI[a].rank).slice(0, max).map((k, i, all) => ({ k, lv: all.indexOf(k) === i ? this.s.grown[KOI[k].id] ?? 0 : 0 })); }

  // ---- bonuses ----
  private today(now: number): string { const d = new Date(now); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }
  bonusLeft(now = Date.now()): number { return this.s.bonus.day === this.today(now) ? Math.max(0, BONUS_CAP - this.s.bonus.used) : BONUS_CAP; }
  useBonus(now = Date.now()): void { const day = this.today(now); if (this.s.bonus.day !== day) this.s.bonus = { day, used: 0 }; this.s.bonus.used++; this.write(); }

  // ---- what the koi bring up from the bed while the player is away ----
  /** Coins an hour. */
  yieldOf(id: string, lv = this.s.grown[id] ?? 0): number { const k = KOI.find((x) => x.id === id)!, c = this.s.koi[id] ?? 0; return c ? Math.round([0, 5, 9, 16, 28][k.rank] * (1 + 0.15 * Math.min(4, c - 1)) * (1 + GROWN_YIELD * lv)) : 0; }
  yield(): number { return KOI.reduce((a, k) => a + this.yieldOf(k.id), 0); }
  found(now = Date.now()): number { if (!this.s.pond) return 0; const h = Math.max(0, Math.min(POND_HOURS, (now - this.s.pond) / 3600e3)); return Math.floor(this.yield() * h); }
  gather(now = Date.now(), twice = false): number { const c = this.found(now) * (twice ? 2 : 1); this.s.coins += c; this.s.pond = now; this.write(); return c; }

  // ---- after a run ----
  settle(run: Run, now = Date.now()): Settled {
    const s = this.s, p = run.payout(), out: Settled = { total: p.total, record: run.most > s.best.most && s.runs > 0, fresh: [], gateUp: 0, jobs: [] }; s.runs++; s.taught = true; s.coins += p.total; if (!s.pond) s.pond = now;
    for (const i of run.kept) { const k = KOI[i]; if (!s.koi[k.id]) { out.fresh.push(k.id); s.pearls += k.rank; } s.koi[k.id] = (s.koi[k.id] ?? 0) + 1; }
    s.best.most = Math.max(s.best.most, run.most); s.best.falls = Math.max(s.best.falls, run.falls); s.best.ring = Math.max(s.best.ring, run.bestRing); s.best.chain = Math.max(s.best.chain, run.bestChain);
    if (run.phase === 'won') { s.wins++; s.pearls += 2; if (run.gate === s.gateMax && s.gateMax < GATES) { s.gateMax++; s.gate = s.gateMax; out.gateUp = s.gateMax; } }
    out.jobs = progressJobs(s, run); this.write(); return out;
  }
  /** Puts a bought pearl pack in the save, once. */
  addPack(token: string, pearls: number): boolean { if (!token || this.s.tokens.includes(token)) return false; this.s.pearls += pearls; this.s.tokens = [...this.s.tokens, token].slice(-30); this.write(); return true; }
  double(total: number): void { this.s.coins += total; this.write(); }
}
