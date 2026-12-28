import { KOI } from '../sim/koi.ts';
import { Rng } from '../sim/rng.ts';
import type { Run } from '../sim/run.ts';
import type { Save } from './save.ts';

/** Three standing jobs; finishing one pays pearls and brings the next. `sum` jobs add up over runs, the rest need one good run. */
export interface Job { id: string; goal: number; now: number; pay: number }
interface Kind { id: string; sum: boolean; goals: readonly (readonly [number, number])[]; from: number; read: (r: Run) => number }
export const KINDS: readonly Kind[] = [
  { id: 'gather', sum: true, goals: [[60, 3], [300, 4], [1200, 6]], from: 0, read: (r) => r.gathered },
  { id: 'bloom', sum: true, goals: [[8, 3], [40, 4], [150, 6]], from: 0, read: (r) => r.blooms },
  { id: 'fall', sum: true, goals: [[3, 3], [10, 5], [30, 7]], from: 0, read: (r) => r.falls },
  { id: 'most', sum: false, goals: [[40, 3], [100, 5], [200, 7], [300, 10]], from: 0, read: (r) => r.most },
  { id: 'ring', sum: false, goals: [[8, 3], [18, 5], [30, 8]], from: 0, read: (r) => r.bestRing },
  { id: 'chain', sum: false, goals: [[3, 3], [5, 5], [8, 8]], from: 1, read: (r) => r.bestChain },
  { id: 'beat', sum: true, goals: [[2, 3], [8, 5], [25, 8]], from: 1, read: (r) => r.beaten },
  { id: 'named', sum: true, goals: [[1, 4], [4, 6]], from: 1, read: (r) => r.kept.length },
  { id: 'star', sum: true, goals: [[20, 5], [80, 8]], from: 6, read: (r) => r.starsGot },
  { id: 'dragon', sum: true, goals: [[1, 6], [3, 10]], from: 5, read: (r) => (r.phase === 'won' ? 1 : 0) },
  ...KOI.filter((k) => k.rank >= 2 && k.rank <= 3).map((k): Kind => ({ id: `k:${k.id}`, sum: true, goals: [[1, k.rank * 2 + 1]], from: k.from + 1, read: (r) => r.kept.filter((x) => KOI[x].id === k.id).length })),
];
export const freshJobs = (): Job[] => [{ id: 'gather', goal: 60, now: 0, pay: 3 }, { id: 'bloom', goal: 8, now: 0, pay: 3 }, { id: 'fall', goal: 3, now: 0, pay: 3 }];

function next(s: Save, not: string[]): Job {
  const rng = new Rng(s.jobSeed++ * 7919), pool = KINDS.filter((k) => !not.includes(k.id) && k.from <= Math.max(1, s.best.falls)), k = rng.pick(pool), step = Math.min(k.goals.length - 1, Math.floor(s.runs / 12 + rng.next() * 0.9)), [goal, pay] = k.goals[step];
  return { id: k.id, goal, now: 0, pay };
}
/** Adds one run to the jobs, pays the finished ones and replaces them. Returns the finished jobs. */
export function progressJobs(s: Save, run: Run): Job[] {
  const done: Job[] = [], not = s.jobs.map((x) => x.id), fresh = (): Job => { const j = next(s, not); not.push(j.id); return j; };
  s.jobs = s.jobs.map((j) => { const k = KINDS.find((x) => x.id === j.id); if (!k) return fresh(); const v = k.read(run); j.now = Math.min(j.goal, k.sum ? j.now + v : Math.max(j.now, v)); if (j.now < j.goal) return j; done.push({ ...j }); s.pearls += j.pay; return fresh(); });
  return done;
}
