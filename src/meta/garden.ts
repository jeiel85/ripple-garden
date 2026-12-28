import { noPerk, type Perk } from '../sim/run.ts';
/** What can be set in the garden. Each piece is seen there, and each helps on the river. */
export type PieceId = 'wheel' | 'lantern' | 'bridge' | 'cherry' | 'cairn' | 'lotus' | 'pavilion' | 'basin';
export interface Piece { id: PieceId; ko: string; en: string; max: number; cost: number; grow: number; what: (n: number) => { ko: string; en: string }; add: (p: Perk, n: number) => void }
export const PIECES: readonly Piece[] = [
  { id: 'wheel', ko: '물레방아', en: 'Water Wheel', max: 5, cost: 120, grow: 1.9, what: (n) => ({ ko: `처음부터 ${n * 2}마리 더`, en: `Start with ${n * 2} more fish` }), add: (p, n) => { p.start += n * 2; } },
  { id: 'lantern', ko: '석등', en: 'Stone Lantern', max: 5, cost: 160, grow: 1.9, what: (n) => ({ ko: `금전 +${n * 6}%`, en: `Coins +${n * 6}%` }), add: (p, n) => { p.coin += n * 0.06; } },
  { id: 'bridge', ko: '무지개다리', en: 'Arched Bridge', max: 5, cost: 220, grow: 1.9, what: (n) => ({ ko: `물결 길이 +${n * 5}%`, en: `Wake length +${n * 5}%` }), add: (p, n) => { p.reach += n * 0.05; } },
  { id: 'cherry', ko: '벚나무', en: 'Cherry Trees', max: 5, cost: 260, grow: 1.85, what: (n) => ({ ko: `이름난 잉어가 나올 확률 +${n * 7}%`, en: `Named koi chance +${n * 7}%` }), add: (p, n) => { p.named += n * 0.07; } },
  { id: 'cairn', ko: '돌탑', en: 'Cairn', max: 2, cost: 500, grow: 3.2, what: (n) => ({ ko: `물길마다 공격 ${n}번을 막음`, en: `Blocks ${n} hit${n > 1 ? 's' : ''} on every reach` }), add: (p, n) => { p.ward += n; } },
  { id: 'lotus', ko: '연꽃밭', en: 'Lotus Bed', max: 3, cost: 420, grow: 2.4, what: (n) => ({ ko: `연꽃 한 송이마다 +${n}마리`, en: `+${n} fish for every lotus` }), add: (p, n) => { p.petal += n; } },
  { id: 'pavilion', ko: '정자', en: 'Pavilion', max: 4, cost: 600, grow: 2, what: (n) => ({ ko: `용으로 나는 시간 +${n * 1.5}초`, en: `Fly as the dragon ${n * 1.5} s longer` }), add: (p, n) => { p.dragon += n * 1.5; } },
  { id: 'basin', ko: '돌확', en: 'Stone Basin', max: 1, cost: 1800, grow: 1, what: () => ({ ko: '폭포 앞에서 원 하나를 그린 채로 시작', en: 'Start each fall with one ring already drawn' }), add: (p, n) => { p.charge += n; } },
];
export const PIECE = new Map(PIECES.map((p) => [p.id, p] as const));
export type Levels = Record<PieceId, number>;
export const bare = (): Levels => ({ wheel: 0, lantern: 0, bridge: 0, cherry: 0, cairn: 0, lotus: 0, pavilion: 0, basin: 0 });
/** The price of the next level, or 0 when it is finished. */
export const price = (id: PieceId, lv: number): number => { const p = PIECE.get(id)!; return lv >= p.max ? 0 : Math.round((p.cost * p.grow ** lv) / 10) * 10; };
/** Koi brought home can be fed: they grow in the pond, dig up more, and every level adds a little to all coins. */
export const GROWN = 5, GROWN_PAY = 0.01, GROWN_YIELD = 0.4;
export const feed = (rank: number, lv: number): number => (lv >= GROWN ? 0 : Math.round(([0, 180, 360, 700, 1400][rank] * 1.75 ** lv) / 10) * 10);
export const perks = (l: Levels, grown = 0): Perk => { const p = noPerk(); p.coin += grown * GROWN_PAY; for (const d of PIECES) if (l[d.id]) d.add(p, l[d.id]); return p; };
