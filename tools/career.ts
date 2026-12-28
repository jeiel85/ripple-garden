// A whole career, run after run, spending coins on the garden: node tools/career.ts [skill] [runs]
import { PIECES, perks, price } from '../src/meta/garden.ts';
import { Store } from '../src/meta/save.ts';
import { KOI } from '../src/sim/koi.ts';
import { Run } from '../src/sim/run.ts';
import { BOTS, pilot } from './bots.ts';
const mem = new Map<string, string>(); Object.assign(globalThis, { localStorage: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) } });
const skill = process.argv[2] ?? 'okay', N = +(process.argv[3] ?? 60), st = new Store('ko'), built = (): number => PIECES.reduce((a, p) => a + st.s.garden[p.id], 0), all = PIECES.reduce((a, p) => a + p.max, 0); let min = 0, now = 1e12, earned = 0;
for (let i = 0; i < N; i++) {
  const r = new Run(i * 31 + 5, st.s.gate, perks(st.s.garden, st.grown()), i === 0), f = pilot(BOTS[skill], i + 1); let k = 0; while (r.phase !== 'won' && r.phase !== 'lost' && k++ < 40000) { f(r); r.step(); r.events.length = 0; } min += r.time / 60; now += (r.time + 40) * 1000 + (i % 5 === 4 ? 8 * 3600e3 : 0); const s = st.settle(r, now); earned += s.total; if (i % 5 === 4) earned += st.gather(now);
  for (;;) { const p = PIECES.filter((q) => price(q.id, st.s.garden[q.id]) > 0).sort((a, b) => price(a.id, st.s.garden[a.id]) - price(b.id, st.s.garden[b.id]))[0]; if (!p || !st.build(p.id)) break; }
  if (built() === all) for (;;) { const k = KOI.filter((q) => st.feedPrice(q.id) > 0).sort((a, b) => st.feedPrice(a.id) - st.feedPrice(b.id))[0]; if (!k || !st.feed(k.id)) break; }
  if (i < 6 || i % 10 === 9) console.log(`run ${String(i + 1).padStart(3)}  ${min.toFixed(0).padStart(4)} min  gate ${st.s.gate}/${st.s.gateMax}  ${r.phase === 'won' ? 'dragon ' : `reach ${r.stage + 1}`}  garden ${built()}/${all}  koi ${Object.keys(st.s.koi).length}/${KOI.length}  grown ${st.grown()}/90  coins ${st.s.coins} (earned ${earned})  pearls ${st.s.pearls}`);
}
