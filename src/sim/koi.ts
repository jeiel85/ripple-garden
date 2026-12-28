/** Named koi. They only join when a ring of ripples closes around them. `look` is read by the renderer. */
export interface Koi {
  id: string; ko: string; en: string; rank: 1 | 2 | 3 | 4; from: number;
  /** base, patch, ink (linear rgb) */ base: [number, number, number]; patch: [number, number, number]; ink: [number, number, number];
  /** how much of the back the patch covers, how much ink, size of the blotches, metal, scale net */ cover: number; dark: number; blot: number; metal: number; net: number;
  /** drawing rule for special coats: 0 blotches, 1 one round spot on the head, 2 a stripe down the back, 3 lightning ink */ rule: 0 | 1 | 2 | 3;
}
const W: [number, number, number] = [0.86, 0.83, 0.76], R: [number, number, number] = [0.78, 0.075, 0.018], K: [number, number, number] = [0.012, 0.013, 0.018];
export const KOI: readonly Koi[] = [
  { id: 'hongbaek', ko: '홍백', en: 'Kohaku', rank: 1, from: 0, base: W, patch: R, ink: K, cover: 0.52, dark: 0, blot: 1, metal: 0, net: 0.12, rule: 0 },
  { id: 'samsaek', ko: '삼색', en: 'Sanke', rank: 1, from: 0, base: W, patch: R, ink: K, cover: 0.46, dark: 0.2, blot: 0.9, metal: 0, net: 0.1, rule: 0 },
  { id: 'byeolgap', ko: '별갑', en: 'Bekko', rank: 1, from: 0, base: [0.86, 0.5, 0.06], patch: [0.9, 0.62, 0.12], ink: K, cover: 0.3, dark: 0.26, blot: 0.7, metal: 0, net: 0.1, rule: 0 },
  { id: 'cheonhwang', ko: '천황', en: 'Asagi', rank: 1, from: 1, base: [0.16, 0.27, 0.38], patch: [0.72, 0.16, 0.03], ink: [0.05, 0.09, 0.15], cover: 0.18, dark: 0.1, blot: 0.8, metal: 0.1, net: 0.85, rule: 0 },
  { id: 'sohwa', ko: '소화', en: 'Showa', rank: 2, from: 1, base: [0.03, 0.03, 0.036], patch: R, ink: W, cover: 0.4, dark: 0.3, blot: 1.15, metal: 0, net: 0.05, rule: 3 },
  { id: 'nakyeop', ko: '낙엽', en: 'Ochiba', rank: 2, from: 2, base: [0.3, 0.35, 0.37], patch: [0.46, 0.2, 0.05], ink: K, cover: 0.5, dark: 0, blot: 1, metal: 0.15, net: 0.35, rule: 0 },
  { id: 'baeksa', ko: '백사', en: 'Shiro Utsuri', rank: 2, from: 1, base: K, patch: W, ink: K, cover: 0.52, dark: 0, blot: 1.2, metal: 0, net: 0.05, rule: 3 },
  { id: 'bisa', ko: '비사', en: 'Hi Utsuri', rank: 2, from: 2, base: K, patch: [0.86, 0.2, 0.02], ink: K, cover: 0.55, dark: 0, blot: 1.1, metal: 0, net: 0.05, rule: 3 },
  { id: 'chuchwi', ko: '추취', en: 'Shusui', rank: 2, from: 2, base: [0.42, 0.56, 0.64], patch: [0.8, 0.14, 0.02], ink: [0.03, 0.07, 0.14], cover: 0.25, dark: 0.5, blot: 0.8, metal: 0.1, net: 0, rule: 2 },
  { id: 'hwanggeum', ko: '황금', en: 'Yamabuki Ogon', rank: 3, from: 2, base: [0.95, 0.6, 0.1], patch: [1, 0.72, 0.2], ink: K, cover: 0.1, dark: 0, blot: 1, metal: 0.95, net: 0.3, rule: 0 },
  { id: 'baekgeum', ko: '백금', en: 'Platinum', rank: 3, from: 3, base: [0.82, 0.86, 0.9], patch: [0.92, 0.95, 1], ink: K, cover: 0.1, dark: 0, blot: 1, metal: 0.95, net: 0.25, rule: 0 },
  { id: 'gongjak', ko: '공작', en: 'Kujaku', rank: 3, from: 3, base: [0.72, 0.76, 0.8], patch: [0.92, 0.3, 0.03], ink: [0.06, 0.08, 0.12], cover: 0.5, dark: 0, blot: 1, metal: 0.8, net: 0.9, rule: 0 },
  { id: 'songyeop', ko: '송엽', en: 'Matsuba', rank: 3, from: 3, base: [0.82, 0.22, 0.03], patch: [0.9, 0.34, 0.06], ink: [0.05, 0.02, 0.01], cover: 0.2, dark: 0, blot: 1, metal: 0.4, net: 1, rule: 0 },
  { id: 'danjeong', ko: '단정', en: 'Tancho', rank: 3, from: 2, base: [0.92, 0.9, 0.86], patch: [0.82, 0.03, 0.015], ink: K, cover: 0, dark: 0, blot: 1, metal: 0.1, net: 0.08, rule: 1 },
  { id: 'eunrin', ko: '은린', en: 'Ginrin', rank: 4, from: 4, base: [0.9, 0.92, 0.95], patch: [0.86, 0.1, 0.03], ink: K, cover: 0.42, dark: 0, blot: 1, metal: 1, net: 0.7, rule: 0 },
  { id: 'gumunryong', ko: '구문룡', en: 'Kumonryu', rank: 4, from: 4, base: [0.9, 0.92, 0.95], patch: [0.9, 0.92, 0.95], ink: K, cover: 0, dark: 0.62, blot: 1.5, metal: 0.1, net: 0, rule: 3 },
  { id: 'heukryong', ko: '흑룡', en: 'Karasu', rank: 4, from: 5, base: [0.008, 0.009, 0.014], patch: [0.42, 0.05, 0.01], ink: K, cover: 0.08, dark: 0, blot: 0.8, metal: 0.35, net: 0.4, rule: 0 },
  { id: 'cheongryong', ko: '청룡', en: 'Azure', rank: 4, from: 5, base: [0.03, 0.34, 0.42], patch: [0.1, 0.62, 0.6], ink: [0.01, 0.05, 0.12], cover: 0.4, dark: 0.12, blot: 1, metal: 0.9, net: 0.9, rule: 0 },
];
export const KOI_BY = new Map(KOI.map((k, i) => [k.id, i] as const));
/** Coats worn by the unnamed fish of the river. */
export const PLAIN = 6;
