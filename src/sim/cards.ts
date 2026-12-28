export type CardId = 'long' | 'pull' | 'extra' | 'stun' | 'scale' | 'spawn' | 'petal' | 'gild' | 'spring' | 'calm' | 'chain' | 'ward' | 'escape' | 'name';
export interface Card { id: CardId; ko: string; en: string; max: number; what: (n: number) => { ko: string; en: string } }
const p = (v: number): string => `${Math.round(v * 100)}%`;
/** Picked one of three at the top of every fall. `n` is the level the card would reach. */
export const CARDS: readonly Card[] = [
  { id: 'long', ko: '긴 물결', en: 'Long Wake', max: 3, what: () => ({ ko: '더 큰 원을 그릴 수 있음 (+30%)', en: 'Close rings 30% larger' }) },
  { id: 'pull', ko: '끌어당김', en: 'Undertow', max: 3, what: () => ({ ko: '소용돌이가 원 밖의 물고기도 끌어옴', en: 'Whirlpools also pull in fish outside the ring' }) },
  { id: 'extra', ko: '덤', en: 'Hangers-on', max: 3, what: () => ({ ko: '원으로 모으면 20% 더 따라옴', en: '20% more fish follow each ring' }) },
  { id: 'stun', ko: '맞물결', en: 'Backwash', max: 2, what: () => ({ ko: '원을 닫으면 둘레의 적이 잠시 멈춤', en: 'Closing a ring stuns foes around it' }) },
  { id: 'scale', ko: '굳은 비늘', en: 'Hard Scales', max: 3, what: () => ({ ko: '한 번에 잃는 수가 25% 줄어듦', en: 'Lose 25% fewer fish to each hit' }) },
  { id: 'spawn', ko: '알', en: 'Spawn', max: 3, what: (n) => ({ ko: `6초마다 떼의 ${p(0.03 * n)}가 새로 태어남`, en: `Every 6 s the school grows by ${p(0.03 * n)}` }) },
  { id: 'petal', ko: '꽃길', en: 'Petal Trail', max: 2, what: (n) => ({ ko: `연꽃 한 송이가 필 때마다 +${n}마리`, en: `+${n} fish for every lotus opened` }) },
  { id: 'gild', ko: '금비늘', en: 'Gilding', max: 3, what: () => ({ ko: '금전 +35%', en: '+35% coins' }) },
  { id: 'spring', ko: '솟구침', en: 'Updraft', max: 2, what: () => ({ ko: '폭포 앞에서 원 하나를 그린 채로 시작', en: 'Start each fall with one ring already drawn' }) },
  { id: 'calm', ko: '느린 물살', en: 'Slack Water', max: 2, what: () => ({ ko: '강이 10% 느리게 흐름', en: 'The river runs 10% slower' }) },
  { id: 'chain', ko: '겹물결', en: 'Overlap', max: 2, what: () => ({ ko: '이어 그리는 시간이 늘고 덤이 커짐', en: 'More time between rings, bigger chain bonus' }) },
  { id: 'ward', ko: '부적', en: 'Ward', max: 2, what: (n) => ({ ko: `물길마다 공격 ${n}번을 막음`, en: `Blocks ${n} hit${n > 1 ? 's' : ''} on every reach` }) },
  { id: 'escape', ko: '흩어짐', en: 'Scatter', max: 2, what: (n) => ({ ko: `맞은 물고기의 ${p(0.3 * n)}가 달아났다가 다시 나타남`, en: `${p(0.3 * n)} of fish hit escape and can be gathered again` }) },
  { id: 'name', ko: '이름난 물', en: 'Famous Waters', max: 2, what: () => ({ ko: '이름난 잉어가 더 자주 나타남', en: 'Named koi appear more often' }) },
];
export const CARD_BY = new Map(CARDS.map((c) => [c.id, c] as const));
