import type { Sound } from '../audio/sound.ts';
import { ko, n, name, setLang, t, type Key } from '../i18n.ts';
import { GROWN, PIECES, price, type PieceId } from '../meta/garden.ts';
import type { Job } from '../meta/jobs.ts';
import type { Lang, Store } from '../meta/save.ts';
import { PEARLS, PRODUCTS, adverts, earns, shop } from '../platform/native.ts';
import { KOI, KOI_BY } from '../sim/koi.ts';
import { STAGE } from '../sim/river.ts';
import { button, h, icon, koiImg, money } from './kit.ts';

export interface PageHost { store: Store; sound: Sound; toast(s: string): void; refresh(): void; applySettings(): void; bonus(): Promise<boolean>; canBonus(): boolean; buy(id: string): Promise<void>; restore(): Promise<void>; placed(id: PieceId | null, bought: boolean): void; fed(): void }
export type PageId = 'garden' | 'koi' | 'jobs' | 'shop' | 'settings' | 'how' | 'credits' | 'privacy';
export function jobText(j: Job): string { if (j.id.startsWith('k:')) return t('j_k', name(KOI[KOI_BY.get(j.id.slice(2)) ?? 0])); return t(`j_${j.id}` as Key, n(j.goal)); }

export class Pages {
  private root: HTMLElement; private host: PageHost; private stack: { el: HTMLElement; gone?: () => void }[] = [];
  constructor(root: HTMLElement, host: PageHost) { this.root = root; this.host = host; }
  get open(): boolean { return this.stack.length > 0; }
  back(): void { const p = this.stack.pop(); if (!p) return; this.host.sound.play('back'); p.el.classList.add('out'); setTimeout(() => p.el.remove(), 190); p.gone?.(); this.host.refresh(); this.hide(); }
  /** Only the page on top is drawn over the water; whatever it covers steps aside. */
  private hide(): void { const top = this.stack[this.stack.length - 1]?.el; for (const e of this.root.children) if (!e.classList.contains('out')) e.classList.toggle('under', !!top && e !== top && !e.classList.contains('toast')); }
  private sheet(title: string, extra: HTMLElement | null, fill: (body: HTMLElement) => void, o: { low?: boolean; gone?: () => void } = {}): { again: () => void } {
    const body = h('div.body'), wallet = h('div.bar'), page = h(`div.page${o.low ? '.low' : ''}`, { role: 'dialog', 'aria-label': title }, h('div.col', null, h('header', null, h('h2', null, title), extra ?? wallet, button('g', icon('x'), () => this.back(), { 'aria-label': t('close') })), body));
    const again = (): void => { const y = body.scrollTop, x = body.scrollLeft; body.replaceChildren(); fill(body); wallet.replaceChildren(money('coin', n(this.host.store.s.coins)), money('pearl', n(this.host.store.s.pearls))); body.scrollTop = y; body.scrollLeft = x; };
    again(); this.root.append(page); this.stack.push({ el: page, gone: o.gone }); this.hide(); return { again };
  }
  show(id: PageId): void { this.host.sound.play('card', { gain: 0.6 }); this[id](); }

  /** The pond stays in view above; each piece drops into it as it is bought. */
  private garden(): void {
    const { store, sound, toast, placed } = this.host; placed(null, false);
    const p = this.sheet(t('garden'), null, (b) => {
      for (const g of PIECES) {
        const lv = store.s.garden[g.id], c = price(g.id, lv), poor = store.s.coins < c, next = c ? name(g.what(lv + 1)) : name(g.what(lv)), cut = next.match(/\d[\d.,]*/), was = lv && c ? name(g.what(lv)).match(/\d[\d.,]*/) : null;
        b.append(h(`div.piece${lv ? '' : '.none'}`, { onclick: () => lv && placed(g.id, false) }, icon(g.id), h('div.tx', null, h('b', null, name(g)), h('small', null, cut ? [next.slice(0, cut.index), was ? `${was[0]} → ` : '', h('em', null, cut[0]), next.slice(cut.index! + cut[0].length)] : next), h('div.pips', null, Array.from({ length: g.max }, (_, i) => h(`i${i < lv ? '.on' : ''}`)))),
          c ? button(`buy${poor ? '.no' : ''}`, money('coin', n(c)), () => { if (store.build(g.id)) { sound.play('place'); placed(g.id, true); p.again(); } else { sound.play('deny'); toast(t('noCoin')); } }, { 'aria-label': `${name(g)} ${t(lv ? 'raise' : 'build')} ${n(c)}` }) : h('span.buy.no', null, icon('check'))));
      }
    }, { low: true, gone: () => placed(null, false) });
  }
  private koi(): void {
    const { store } = this.host, got = KOI.filter((k) => store.s.koi[k.id]).length;
    const album = this.sheet(t('koi'), h('b.cnt', null, t('count', got, KOI.length)), (b) => b.append(h('p.note', null, t('how2')), h('div.plates', null, KOI.map((k) => { const c = store.s.koi[k.id] ?? 0; return button(`plate1.r${k.rank}${store.feedPrice(k.id) && store.s.coins >= store.feedPrice(k.id) ? '.dot' : ''}`, [koiImg(k.id, !c), h('b', null, c ? name(k) : '???'), c ? this.pips(store.s.grown[k.id] ?? 0, GROWN) : null], () => this.plate(k.id, album.again)); }))));
  }
  private pips(n: number, max: number): HTMLElement { return h('span.lv', null, Array.from({ length: max }, (_, i) => h(`i${i < n ? '.on' : ''}`))); }
  private plate(id: string, done: () => void): void {
    const k = KOI[KOI_BY.get(id)!], { store, sound, toast, fed } = this.host, c = store.s.koi[id] ?? 0; sound.play('tap');
    const p = this.sheet(c ? name(k) : '???', c ? null : h('span'), (b) => {
      const lv = store.s.grown[id] ?? 0, cost = store.feedPrice(id), img = koiImg(id, !c); img.style.transform = `scale(${(0.72 + lv * 0.056).toFixed(3)})`;
      b.append(h(`div.plate.r${k.rank}`, null, img), h('dl.facts', null, ([[t('rank'), '◆'.repeat(k.rank) + '◇'.repeat(4 - k.rank)], c ? [t('home', n(c)), t('brings', n(store.yieldOf(id)))] : [t('unknown'), ''], [t('from', name(STAGE[k.from])), '']] as const).flatMap(([x, v]) => [h('dt', null, x), h('dd', null, v)])));
      if (c) b.append(h('div.row', null, h('div.tx', null, h('b', null, t('feed')), h('small', null, cost ? t('feedDo', n(store.yieldOf(id)), n(store.yieldOf(id, lv + 1))) : t('grown')), this.pips(lv, GROWN)), cost ? button(`buy${store.s.coins < cost ? '.no' : '.gold'}`, money('coin', n(cost)), () => { if (store.feed(id)) { sound.play('place'); fed(); p.again(); } else { sound.play('deny'); toast(t('noCoin')); } }, { 'aria-label': `${t('feed')} ${n(cost)}` }) : h('span.buy.no', null, icon('check'))));
    }, { gone: done });
  }
  private jobs(): void { this.sheet(t('jobs'), null, (b) => { for (const j of this.host.store.s.jobs) b.append(h('div.row', null, h('div.tx', null, h('b', null, jobText(j)), h('div.meter', null, h('i', { style: `width:${Math.min(100, (j.now / j.goal) * 100)}%` })), h('small', null, h('em', null, n(j.now)), ` / ${n(j.goal)}`)), money('pearl', `+${j.pay}`))); }); }
  private shop(): void {
    const { store } = this.host;
    const p = this.sheet(t('shop'), null, (b) => {
      const c0 = shop.price(PRODUCTS.noAds); if (store.s.noAds || c0) b.append(h('div.row', null, icon('ad'), h('div.tx', null, h('b', null, t('noAds')), h('small', null, t('noAdsDo'))), store.s.noAds ? h('span.buy.no', null, t('owned')) : button('buy.hot', c0!, async () => { await this.host.buy(PRODUCTS.noAds); p.again(); })));
      for (const id of PRODUCTS.pearls) { const c = shop.price(id); if (c) b.append(h('div.row', null, icon('pearl'), h('div.tx', null, h('b', null, t('packN', PEARLS[id]))), button('buy', c, async () => { await this.host.buy(id); p.again(); }))); }
      if (!shop.offers.length) b.append(h('p.note', null, t('shopOff'))); b.append(h('div.row', null, button('buy.flat', t('restore'), async () => { await this.host.restore(); p.again(); })));
    });
  }
  private settings(): void {
    const { store, sound } = this.host; let sure = false; const set = (): void => { store.write(); this.host.applySettings(); };
    const p = this.sheet(t('settings'), h('span'), (b) => {
      const s = store.s.settings, row = (label: string, ctl: HTMLElement): HTMLElement => h('div.row', null, h('div.tx', null, h('b', null, label)), ctl);
      const slide = (k: 'sound' | 'music'): HTMLElement => h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: s[k], 'aria-label': t(k), oninput: (e: Event) => { s[k] = +(e.target as HTMLInputElement).value; set(); }, onchange: () => k === 'sound' && sound.play('join') });
      const sw = (k: 'haptic' | 'calm'): HTMLElement => button(`sw${s[k] ? '.on' : ''}`, null, () => { s[k] = !s[k]; set(); sound.play('tap'); p.again(); }, { role: 'switch', 'aria-checked': String(s[k]), 'aria-label': t(k) });
      const seg = <V extends string | number>(opts: [V, string][], cur: V, on: (v: V) => void): HTMLElement => h('div.seg', null, opts.map(([v, l]) => button(v === cur ? 'on' : 'o', l, () => { on(v); set(); sound.play('tap'); p.again(); })));
      const go = (label: string, f: () => void): HTMLElement => h('div.row', null, button('tx', h('b', null, label), f), icon('right'));
      b.append(row(t('sound'), slide('sound')), row(t('music'), slide('music')), ...(typeof navigator.vibrate === 'function' ? [row(t('haptic'), sw('haptic'))] : []), row(t('calm'), sw('calm')), row(t('quality'), seg<number>([[-1, t('q_1')], [0, t('q0')], [1, t('q1')], [2, t('q2')]], s.quality, (v) => { s.quality = v; })),
        row(t('lang'), seg<Lang>([['ko', '한국어'], ['en', 'English']], s.lang, (v) => { s.lang = v; setLang(v); this.host.refresh(); })), go(t('how'), () => this.show('how')), go(t('credits'), () => this.show('credits')), go(t('privacy'), () => this.show('privacy')));
      if (earns) void adverts.privacyNeeded().then((need) => { if (need && b.isConnected) b.append(go(t('adChoice'), () => void adverts.openPrivacy())); });
      b.append(h('div.row', null, button('buy.flat', sure ? t('wipeAsk') : t('wipe'), () => { if (!sure) { sure = true; p.again(); return; } store.wipe(); sure = false; sound.play('lost', { gain: 0.5 }); set(); this.host.placed(null, true); p.again(); }), h('span.sp')));
    });
  }
  private how(): void { this.sheet(t('how'), h('span'), (b) => (['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const).forEach((k, i) => b.append(h('div.step', null, h('b', null, i + 1), h('span', null, t(k)))))); }
  /** The policy is part of the game, so it opens without a connection too. */
  private privacy(): void {
    this.sheet(t('privacy'), h('span'), (b) => { const box = h('div.policy'); b.append(box); void fetch('./privacy.html').then((r) => r.text()).then((x) => { const m = new DOMParser().parseFromString(x, 'text/html').querySelector(ko() ? '#ko' : '#en'); if (m) box.append(...[...m.childNodes].map((q) => document.importNode(q, true))); }).catch((e: unknown) => console.warn('policy', e)); });
  }
  private credits(): void { this.sheet(t('credits'), h('span'), (b) => { const row = (a: string, c: string): HTMLElement => h('div.row', null, h('div.tx', null, h('small', null, a), h('b', null, c))); b.append(row(t('c_made'), 'EL Studio'), row(t('c_art'), t('c_artDo')), row(t('c_font'), 'Hahmlet · Pretendard (SIL OFL 1.1)'), row(t('c_tech'), 'three.js · Capacitor (MIT)')); void ko; }); }
}
