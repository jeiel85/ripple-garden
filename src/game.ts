import { Sound } from './audio/sound.ts';
import { HAND } from './hand.ts';
import { ko, n, name, nth, setLang, t } from './i18n.ts';
import { perks, type PieceId } from './meta/garden.ts';
import { GATES, REROLL_PEARLS, REVIVE_PEARLS, Store, type Settled } from './meta/save.ts';
import { LAST, SHARE, hold } from './meta/heat.ts';
import { PEARLS, PRODUCTS, adverts, buzz, earns, heat, native, shell, shop } from './platform/native.ts';
import { CARD_BY, type CardId } from './sim/cards.ts';
import { KOI, KOI_BY } from './sim/koi.ts';
import { SPAN, STAGE, fallZ } from './sim/river.ts';
import { CHARGES, DT, FALL_AT, GATE_NEED, GATE_PAY, Run, type Ev } from './sim/run.ts';
import { Hud } from './ui/hud.ts';
import { LOGO, button, count, h, icon, koiImg, money } from './ui/kit.ts';
import { Pages, jobText, type PageId } from './ui/pages.ts';
import { Stage } from './view/stage.ts';

type State = 'home' | 'fly' | 'play' | 'result';
/** The five notes of the pyeongjo scale: everything that chimes, chimes in it. */
const PENTA = [0, 2, 5, 7, 9, 12, 14, 17, 19, 21, 24, 26, 29], up = (i: number): number => 2 ** (PENTA[Math.min(PENTA.length - 1, Math.max(0, i))] / 12);

/** Ties the rules, the picture, the sound and the menus together. */
export class Game {
  readonly store: Store; readonly stage: Stage; readonly sound = new Sound(); run: Run | null = null; private ui: HTMLElement; private pages: Pages; private state: State = 'home'; private hud: Hud | null = null; private title: HTMLElement | null = null; private over: HTMLElement | null = null; /** The pause page has its own place: it can open over a sheet that must still be there afterwards. */ private menu: HTMLElement | null = null; /** An advert is up: the app is hidden, but the run is waiting for it and is not paused. */ private watching = false; paused = false; private sheetFor = '';
  private acc = 0; private drawn = 0; private beat = 0; private quick = 0; private held = 0; private felt = 0; private hold = 0; private slow = 0; private slowTo = 1; private last = 0; private clock = 0; private frames: number[] = []; private squeeze = 1; private endIn = 0; private drag = { on: false, px: 0, py: 0, mouse: false, mx: 0, my: 0, home: 0 }; private keys = new Set<string>(); private note = 0; private noteT = 0; private lesson = false; private told = new Set<string>(); private tipT = 0; private queue: { at: number; f: () => void }[] = []; pilot: ((r: Run) => void) | null = null;

  constructor(ui: HTMLElement, canvas: HTMLCanvasElement) {
    this.ui = ui; this.store = new Store(navigator.language.startsWith('ko') ? 'ko' : 'en'); setLang(this.store.s.settings.lang); this.stage = new Stage(canvas);
    this.pages = new Pages(ui, { store: this.store, sound: this.sound, toast: (s) => this.toast(s), refresh: () => this.state === 'home' && this.drawTitle(), applySettings: () => this.settings(), bonus: () => this.bonus(), canBonus: () => this.canBonus(), buy: (id) => this.buy(id), restore: () => this.restore(), placed: (id, b) => this.placed(id, b), fed: () => { this.restock(); buzz(this.store.s.settings.haptic, [10, 20, 26]); } });
  }
  async start(): Promise<void> {
    const mark = h('div.splash', null, h('b', null, 'EL Studio')); this.ui.append(mark); const t0 = performance.now(); this.listen(); this.settings(); await Promise.all([this.stage.load(), document.fonts.load('800 20px Hahmlet', '리플')]); this.fit(); this.home(); this.stage.render(null, 0.016);
    void this.connect(); this.sound.prefetch(); if (native) this.sound.wake(); await new Promise((r) => setTimeout(r, Math.max(0, 1000 - (performance.now() - t0)))); this.last = performance.now(); requestAnimationFrame((x) => this.frame(x)); mark.classList.add('out'); setTimeout(() => mark.remove(), 460);
  }
  private async connect(): Promise<void> { shop.onPurchase((p) => void this.grant(p.id, p.token)); const r = await shop.load(); if (r) { this.store.s.noAds = r.noAds; this.store.write(); } if (!this.store.s.noAds && this.store.s.runs > 0) adverts.start(); }

  // ---- settings, size, input ------------------------------------------------------------------
  private settings(): void { const s = this.store.s.settings; this.sound.volumes(s.sound, s.music); this.stage.calm = s.calm; const low = ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4, q = s.quality >= 0 ? s.quality : low ? 1 : 2; if (q !== this.stage.quality) { this.stage.quality = q; this.squeeze = 1; this.frames.length = 0; this.fit(); } }
  private fit(): void { if (innerWidth && innerHeight) this.stage.resize(innerWidth, innerHeight, devicePixelRatio, this.squeeze * SHARE[this.held]); this.drawn = 0; }
  private listen(): void {
    addEventListener('resize', () => this.fit()); for (const k of ['touchmove', 'gesturestart']) document.addEventListener(k, (e) => { if (!(e.target as HTMLElement).closest('.body')) e.preventDefault(); }, { passive: false }); addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.sound.sleep(true); if (this.state === 'play') this.pause(); } else { this.sound.sleep(false); this.last = performance.now(); } });
    addEventListener('pointerdown', (e) => { this.sound.wake(); if ((e.target as HTMLElement).closest('button,.page,.sheet,.result')) return; this.down(e); }, { passive: false }); addEventListener('pointermove', (e) => this.move(e)); for (const k of ['pointerup', 'pointercancel'] as const) addEventListener(k, () => { this.drag.on = false; });
    addEventListener('keydown', (e) => { this.sound.wake(); if (e.repeat) return; if (e.key === 'Escape') { this.back(); return; } this.keys.add(e.key.toLowerCase()); if ((e.key === ' ' || e.key === 'Enter') && this.state === 'home' && !this.pages.open && !(document.activeElement as HTMLElement | null)?.closest('button')) { e.preventDefault(); this.go(); } }); addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase())); shell.onBack(() => this.back());
  }
  private back(): void { if (this.pages.open) this.pages.back(); else if (this.state === 'play') { if (this.paused) this.resume(); else this.pause(); } else if (this.state === 'result') this.home(); else if (this.state === 'home') shell.exit(); }
  private down(e: PointerEvent): void {
    const d = this.drag; d.on = true; d.px = e.clientX; d.py = e.clientY; d.mouse = e.pointerType === 'mouse'; d.mx = e.clientX; d.my = e.clientY; if (this.state === 'home') this.poke(e.clientX, e.clientY);
  }
  private poke(x: number, y: number): void { const p = this.stage.pick(x, y); if (!p) return; const k = this.stage.garden.touch(p.x, p.z); this.sound.play('drop', { gain: 0.6, rate: 0.9 + Math.random() * 0.3 }); if (k >= 0) { this.sound.play('join', { gain: 0.6, rate: up(KOI[k].rank * 2) }); this.ui.querySelector('.petname')?.remove(); const el = h('div.petname', { style: `left:${Math.max(8, Math.min(innerWidth - 110, x - 40))}px;top:${Math.max(60, y - 62)}px` }, name(KOI[k])); this.ui.append(el); setTimeout(() => el.remove(), 1700); } }
  private move(e: PointerEvent): void {
    const d = this.drag, r = this.run; d.mouse = e.pointerType === 'mouse'; d.mx = e.clientX; d.my = e.clientY; if (this.state === 'home' && d.on && !this.pages.open) { if (Math.hypot(e.clientX - d.px, e.clientY - d.py) > 26) { d.px = e.clientX; d.py = e.clientY; const p = this.stage.pick(e.clientX, e.clientY); if (p) this.stage.rip.drop(p.x, p.z, 0.26, -0.16, 0.08); } return; }
    if (this.state !== 'play' || !r || this.paused || d.mouse || !d.on) return; const u = this.stage.perPixel * HAND, dx = (e.clientX - d.px) * u, dy = (d.py - e.clientY) * u; d.px = e.clientX; d.py = e.clientY; r.aim.x = Math.max(-4.6, Math.min(4.6, r.aim.x + dx)); r.aim.z = Math.max(1.2, Math.min(14.2, r.aim.z + dy * 1.12));
  }

  // ---- home -----------------------------------------------------------------------------------
  home(): void {
    this.over?.remove(); this.over = null; this.menu?.remove(); this.menu = null; this.sheetFor = ''; this.hud?.el.remove(); this.hud = null; this.run = null; this.state = 'home'; this.paused = false; this.sound.muffle(0); const g = this.stage.garden; g.levels = this.store.s.garden; this.restock(); const d = new Date(); g.setHour(d.getHours() + d.getMinutes() / 60); this.stage.goHome(); this.drawTitle();
  }
  private restock(): void { const l = this.store.pond(); this.stage.garden.stock(l, Math.max(6, 14 - l.length)); }
  private placed(id: PieceId | null, bought: boolean): void { const g = this.stage.garden; if (bought) { g.levels = this.store.s.garden; g.build(g.levels, id ?? undefined); this.restock(); buzz(this.store.s.settings.haptic, [14, 30, 34]); } this.stage.focus = id ? g.spot(id) : null; this.stage.low = this.pages?.open ? 1 : 0; if (id === null && !bought) queueMicrotask(() => { this.stage.low = this.ui.querySelector('.page.low:not(.out)') ? 1 : 0; }); }
  private drawTitle(): void {
    const s = this.store.s, old = this.title, found = this.store.found(), step = (d: number): void => { s.gate = Math.max(1, Math.min(s.gateMax, s.gate + d)); this.store.write(); this.sound.play('tap'); this.drawTitle(); }, tab = (id: PageId, dot = false): HTMLElement => button(`tab${dot ? '.dot' : ''}`, [icon(id), t(id as 'garden')], () => this.pages.show(id)), take = (x2: boolean): void => { const c = this.store.gather(Date.now(), x2); this.sound.play('coins'); this.toast(`+${n(c)}`); this.drawTitle(); };
    const el = h('div.title', null, h('div.top', null, money('coin', n(s.coins)), money('pearl', n(s.pearls)), h('span.sp'), button('g', icon('gear'), () => this.pages.show('settings'), { 'aria-label': t('settings') })), h('div.name', { html: LOGO(!ko()) }), h('div.low', null,
      found >= 20 ? h('div.found', null, t('found'), money('coin', n(found)), this.canBonus() ? button('buy.gold', [icon(s.noAds ? 'check' : 'ad'), t('twice')], async () => { if (await this.bonus()) take(true); }) : null, button('buy', t('gather'), () => take(false))) : null,
      s.runs > 0 ? h('div.gate', null, button('g', icon('left'), () => step(-1), { disabled: s.gate <= 1, 'aria-label': 'gate -' }), h('div.mid', null, h('b', null, t('gate', s.gate)), h('small', null, s.gate > 1 ? t('gateDo', Math.round((s.gate - 1) * GATE_NEED * 100), Math.round((s.gate - 1) * GATE_PAY * 100)) : t('gate1')), s.gate === s.gateMax && s.gate < GATES && s.gate > 1 ? h('small', { style: 'display:block' }, t('gateNext', s.gate + 1)) : null), button('g', icon(s.gate < s.gateMax || s.gate >= GATES ? 'right' : 'lock'), () => step(1), { disabled: s.gate >= s.gateMax, 'aria-label': 'gate +' })) : null,
      button('cta', t('go'), () => this.go()), h('div.tabs', null, tab('garden', s.runs > 0 && this.store.canBuild()), tab('koi', this.store.canFeed()), tab('jobs'), earns ? tab('shop') : null)));
    if (old) { el.style.animation = 'none'; const ring = el.querySelector('.ring path') as SVGElement | null; if (ring) ring.style.cssText = 'animation:none;stroke-dashoffset:0'; old.replaceWith(el); } else this.ui.append(el); this.title = el;
  }

  // ---- a run ----------------------------------------------------------------------------------
  go(): void {
    if (this.state === 'fly' || this.state === 'play') return; const s = this.store.s, from = this.state; this.over?.remove(); this.over = null; const old = this.title; this.title = null; old?.classList.add('gone'); setTimeout(() => old?.remove(), 330); this.hud?.el.remove(); this.hud = null; this.lesson = !s.taught; this.told.clear(); this.queue.length = 0;
    this.run = new Run((Math.random() * 2 ** 31) | 0, s.gate, perks(s.garden, this.store.grown()), this.lesson); this.run.events.length = 0; this.state = 'fly'; this.paused = false; this.acc = this.hold = this.slow = 0; this.slowTo = 1; this.endIn = 0; this.note = 0; this.stage.low = 0; this.stage.focus = null; if (from === 'home') this.stage.depart(this.run, 2.1); else this.stage.cut(); this.sound.play('go'); buzz(s.settings.haptic, 20);
  }
  private begin(): void { this.state = 'play'; this.hud = new Hud(this.stage, { pause: () => this.pause() }); this.ui.append(this.hud.el); this.hud.reach(0); this.drag.on = false; this.last = performance.now(); }
  private pause(): void {
    if (this.state !== 'play' || this.paused || this.watching || !this.run || this.run.phase === 'won' || this.sheetFor === 'lost') return; this.paused = true; this.sound.play('back'); this.sound.muffle(0.8); this.keys.clear(); this.drag.on = false; const go = (label: string, sub: string | null, f: () => void): HTMLElement => h('div.row', null, button('tx', [h('b', null, label), sub ? h('small', null, sub) : null], f), icon('right'));
    this.menu = h('div.page', { role: 'dialog' }, h('div.col', null, h('header', null, h('h2', null, t('pause')), button('g', icon('x'), () => this.resume(), { 'aria-label': t('resume') })), h('div.body', null, go(t('how'), null, () => this.pages.show('how')), go(t('settings'), null, () => this.pages.show('settings')), go(t('quit'), t('quitDo'), () => { this.menu?.remove(); this.menu = null; this.paused = false; this.closeSheet(); void this.finish(this.run!); })), button('cta', t('resume'), () => this.resume()))); this.ui.append(this.menu);
  }
  private resume(): void { if (!this.paused) return; this.menu?.remove(); this.menu = null; this.paused = false; this.sound.muffle(this.sheetFor ? 0.6 : 0); this.last = performance.now(); }
  private later(sec: number, f: () => void): void { this.queue.push({ at: this.clock + sec, f }); }
  private drain(): void { const r = this.run; if (!r) return; for (const e of r.events.splice(0)) { this.stage.event(e, r); this.react(r, e); } }

  private react(r: Run, e: Ev): void {
    const s = this.sound, hud = this.hud, hap = this.store.s.settings.haptic, pan = (x: number): number => x / 6; if (!hud) return;
    switch (e.t) {
      case 'join': { if (this.clock - this.noteT > 1.6) this.note = 0; this.noteT = this.clock; const k = Math.min(e.ring ? 5 : 1, e.n); for (let i = 0; i < k; i++) { const at = this.note + i; this.later(i * 0.055, () => s.play('join', { rate: up(at % 11), gain: e.ring ? 0.62 : 0.32, pan: pan(e.x) })); } this.note = (this.note + Math.min(2, k)) % 9; if (e.named >= 0) { s.play('named'); hud.call(name(KOI[e.named]), 'big.gold', e.x, e.z + 1.2, 1.8); buzz(hap, [20, 40, 60]); } else if (!e.ring) hud.call(`+${n(e.n)}`, 's', e.x, e.z, 0.7); break; }
      case 'ring': {
        const good = e.got + e.buds + e.foes > 0; s.play(good ? 'ring' : 'swish', { gain: good ? 0.8 : 0.45, rate: good ? Math.max(0.8, 1.25 - e.r * 0.09) : 1.1 }); if (e.got) hud.call(`+${n(e.got)}`, e.got >= 12 ? 'big.gold' : 'big', e.x, e.z, 1.1); if (good) { hud.chain(e.chain); if (e.chain > 1) s.play('chime', { rate: up(Math.min(8, e.chain - 1)), gain: 0.55 }); buzz(hap, e.got >= 12 || e.chain > 2 ? [16, 24, 40] : 18); }
        if (e.got >= 12 || e.foes) { this.hold = 0.05; this.slowTo = 0.45; this.slow = 0.2; } if (this.lesson) this.told.add(e.buds ? 'bud' : 'ring'); break;
      }
      case 'bloom': s.play('bloom', { rate: up(e.i * 2), gain: 0.5, pan: pan(e.x) }); break;
      case 'coin': if (e.n >= 3) hud.call(`+${n(e.n)}`, 'coin', e.x + 0.8, e.z - 0.7, 0.9); s.play('coin', { gain: 0.35, gap: 0.06 }); break;
      case 'lose': if (e.by === 'fall') break; s.play('hurt', { gain: Math.min(1, 0.55 + e.ids.length * 0.03) }); s.dip(0.35, 0.3); hud.call(`-${n(e.ids.length)}`, 'big.red', e.x, e.z, 1); this.hold = 0.06; buzz(hap, [40, 30, 50]); break;
      case 'ward': s.play('ward'); hud.call(t('ward'), 'teal', e.x, e.z, 0.9); buzz(hap, 24); break;
      case 'aim': s.play(e.k === 'heron' ? 'warn' : e.k === 'cat' ? 'growl' : e.k === 'bear' ? 'bear' : 'chatter', { gain: 0.6, pan: pan(e.x), gap: 0.2 }); break;
      case 'strike': if (e.k === 'heron') s.play('stab', { pan: pan(e.tx) }); else if (e.k === 'cat') s.play('lunge', { pan: pan(e.x) }); else if (e.k === 'bear') s.play('swipe'); else if (e.k === 'log') s.play('knock', { gap: 0.2 }); break;
      case 'beaten': s.play('beaten'); hud.call(t('beat'), 'gold', e.x, e.z + 0.9, 1); break;
      case 'scatter': s.play('swish', { gain: 0.3, rate: 1.3 }); break;
      case 'pool': s.play('gong', { gain: 0.6 }); if (this.lesson) this.tip('pool', t('l_pool'), 6); break;
      case 'charge': s.play('charge', { rate: up(e.n * 2 - 2) }); buzz(hap, 16 + e.n * 12); if (e.n >= CHARGES) { hud.call(t('full'), 'gold', e.x, e.z + 1, 1.2); if (this.lesson) this.tip('leap', t('l_leap'), 6); } break;
      case 'leap': s.play('leap'); s.dip(0.25, 1.4); hud.say(''); buzz(hap, [60, 30, 100]); this.slowTo = 0.55; this.slow = 0.9; this.note = 0; break;
      case 'over': if (e.ok) { s.play('over', { rate: up(Math.floor(e.i / Math.max(1, r.leaps().length / 11))), gain: 0.5, gap: 0.045 }); if (e.i % 4 === 0) buzz(hap, 8); } else s.play('splash', { gain: 0.25, gap: 0.09, rate: 0.9 + Math.random() * 0.3 }); break;
      case 'top': s.play(e.made >= e.of ? 'allclear' : 'chime', { gain: 0.8 }); hud.call(e.made >= e.of ? t('all') : t('lead1', n(e.made)), e.made >= e.of ? 'big.gold' : 'big', 0, fallZ(e.stage) + 3.5, 1.7); break;
      case 'cards': this.later(0.75, () => { if (this.run === r && r.phase === 'card') { this.cards(); requestAnimationFrame(() => requestAnimationFrame(() => { if (this.run === r && r.phase === 'card') this.stage.ready(r.stage + 2); })); } }); if (this.sheetFor === 'card') this.cards(); break;
      case 'stage': if (e.stage > 0) hud.reach(e.stage); break;
      case 'dragon': s.play('dragon'); s.dip(0.1, 1.2); hud.reachText(t('dragon')); buzz(hap, [120, 40, 200]); break;
      case 'star': s.play('join', { rate: up((e.i - 1) % 12) * 1.0, gain: 0.55, gap: 0.03 }); s.play('coin', { gain: 0.25, gap: 0.08 }); buzz(hap, 7); break;
      case 'won': s.play('allclear'); this.endIn = 1.3; break;
      case 'lost': s.play('lost'); s.dip(0.15, 1.4); this.endIn = 0.95; break;
    }
  }

  // ---- the first run: one line at a time, each shown only while it is the thing to do ------------
  private tip(k: string, text: string, sec: number): void { this.hud?.say(k, text); this.tipT = this.clock + sec; }
  private teach(r: Run): void {
    const hud = this.hud!, d = this.told, mouse = this.drag.mouse || (!this.drag.on && matchMedia('(pointer:fine)').matches); if (this.clock < this.tipT) return; if (r.phase === 'pool') { hud.say(r.charge >= CHARGES ? 'leap' : 'pool', t(r.charge >= CHARGES ? 'l_leap' : 'l_pool')); return; } if (r.phase !== 'swim') { hud.say(''); return; }
    const z = r.cam - r.stage * SPAN; if (r.stage === 0 && z < 4 && !d.has('ring')) hud.say('move', t(mouse ? 'l_moveM' : 'l_move')); else if (!d.has('ring')) hud.say(r.rings ? 'ring2' : 'ring', t(r.rings || z > 9 ? 'l_ring2' : 'l_ring')); else if (!d.has('bud') && r.buds.some((b) => !b.open && b.z > r.cam && b.z < r.cam + 11)) hud.say('bud', t('l_bud')); else if (!d.has('heron') && r.foes.some((f) => f.k === 'heron' && f.st === 'aim')) { d.add('heron'); this.tip('heron', t('l_heron'), 4.5); } else if (!d.has('need') && r.n >= 11 && r.n < r.need()) { d.add('need'); this.tip('need', t('l_need'), 4.5); } else hud.say('');
  }

  // ---- choices in the middle of a run ---------------------------------------------------------
  private canBonus(): boolean { return (this.store.s.noAds || adverts.can) && this.store.bonusLeft() > 0; }
  /** An advert, or nothing at all for people who bought adverts out. True only when it was earned. */
  private async bonus(): Promise<boolean> { if (this.watching) return false; if (this.store.bonusLeft() <= 0) { this.toast(t('capped')); return false; } if (!this.store.s.noAds) { this.watching = true; this.sound.sleep(true); const ok = await adverts.watch(); this.watching = false; this.sound.sleep(false); this.last = performance.now(); if (!ok) { this.toast(t('adFail')); return false; } } this.store.useBonus(); return true; }
  private closeSheet(): void { this.over?.remove(); this.over = null; this.sheetFor = ''; this.sound.muffle(0); }
  private cards(): void {
    const r = this.run!; this.over?.remove(); this.sheetFor = 'card'; this.sound.play('card'); this.sound.muffle(0.45); const ready = performance.now() + 300, pick = (c: CardId): void => { if (performance.now() < ready || r.phase !== 'card' || this.paused) return; r.choose(c); this.closeSheet(); this.sound.play('choose'); buzz(this.store.s.settings.haptic, 20); this.drag.on = false; this.drain(); };
    this.over = h('div.sheet', { role: 'dialog' }, h('h3', null, t('pick'), h('small', null, `${nth(r.stage + 1)} · ${name(STAGE[r.stage + 1])}`)), h('div.cards', null, r.offer.map((id) => { const c = CARD_BY.get(id)!, lv = r.lv(id); return button('pickc', [icon(id), h('b', null, name(c)), h('small', null, name(c.what(lv + 1))), h('span.lv', null, Array.from({ length: c.max }, (_, i) => h(`i${i <= lv ? '.on' : ''}`)))], () => pick(id)); })), h('div.alt', null, this.canBonus() ? button('buy.ghost', [icon(this.store.s.noAds ? 'check' : 'ad'), t('reroll')], async () => { if (await this.bonus()) { r.reroll(); this.drain(); } }) : null, button('buy.ghost', [t('reroll'), money('pearl', REROLL_PEARLS)], () => { if (this.store.spendPearls(REROLL_PEARLS)) { r.reroll(); this.drain(); } else { this.sound.play('deny'); this.toast(t('noPearl')); } }))); this.ui.append(this.over);
  }
  private gone(r: Run): void {
    if (r.revived) { void this.finish(r); return; } this.over?.remove(); this.sheetFor = 'lost'; this.sound.muffle(0.7); const back = Math.max(8, Math.round(r.most * 0.4)), again = (): void => { this.closeSheet(); r.revive(); this.stage.school.clear(); this.sound.play('named'); this.endIn = 0; this.drain(); };
    this.over = h('div.sheet', { role: 'dialog' }, h('h3', null, t(r.cause === 'fall' ? 'lostFall' : 'lost')), !earns ? button('cta', t('revive', n(back)), again) : this.canBonus() ? button('cta', [t('revive', n(back)), h('small', null, this.store.s.noAds ? t('free') : t('viaAd'))], async () => { if (await this.bonus()) again(); }) : null, h('div.alt', null, !earns ? null : button('buy.ghost', [t('revive', n(back)), money('pearl', REVIVE_PEARLS)], () => { if (this.store.spendPearls(REVIVE_PEARLS)) again(); else { this.sound.play('deny'); this.toast(t('noPearl')); } })), button('buy.flat', [`${t('giveUp')} `, money('coin', n(r.payout().total))], () => { this.closeSheet(); void this.finish(r); })); this.ui.append(this.over);
  }

  // ---- the end of a run -----------------------------------------------------------------------
  private async finish(r: Run): Promise<void> {
    if (this.state !== 'play') return; this.state = 'result'; this.queue.length = 0; const p = r.payout(), got: Settled = this.store.settle(r), s = this.sound, won = r.phase === 'won'; if (!this.store.s.noAds) adverts.start(); this.hud?.el.remove(); this.hud = null; s.muffle(0);
    const sum = h('div.sum'), notes = h('div.notes'), total = h('b', null, '0'), ids = [...new Set(r.kept)].sort((a, b) => Number(got.fresh.includes(KOI[b].id)) - Number(got.fresh.includes(KOI[a].id)) || KOI[b].rank - KOI[a].rank).slice(0, 3); const wait = (ms: number): Promise<void> => new Promise((x) => setTimeout(x, ms));
    const dbl = this.canBonus() && p.total > 0 ? button('buy.gold', [icon(this.store.s.noAds ? 'check' : 'ad'), t('double')], async () => { if (dbl!.hasAttribute('disabled')) return; dbl!.setAttribute('disabled', ''); if (await this.bonus()) { this.store.double(p.total); s.play('coins'); void count(total, p.total * 2, 700, n); dbl!.replaceWith(h('span.buy.no', null, t('doubled'))); } else dbl!.removeAttribute('disabled'); }) : null;
    const el = h('div.result', { role: 'dialog' }, h('div.col', null, h('div', null, h('h2', null, won ? t('won') : t('ended', name(STAGE[r.stage])), h('small', null, won ? t('dragon') : `${nth(r.stage)} · ${t('gate', r.gate)}`)), ids.length ? h('div.home1', { style: 'margin-top:12px' }, ids.map((i) => h(`div.plate1.r${KOI[i].rank}`, null, koiImg(KOI[i].id), h('b', null, name(KOI[i])), got.fresh.includes(KOI[i].id) ? h('small', null, t('pearlsGot', KOI[i].rank)) : null))) : null), h('div.end', null, sum, notes, h('div.alt', null, dbl, button(`buy.ghost${this.store.canBuild() ? '.dot' : ''}`, [icon('garden'), t('back')], () => this.home())), button('cta', t('again'), () => this.go())))); this.over = el; this.ui.append(el);
    const rows: [string, string][] = [[t('r_most'), t('fishN', n(r.most))], [t('r_falls'), n(r.falls)], [t('r_ring'), t('fishN', n(r.bestRing))]]; if (r.starsGot) rows.push([t('r_star'), n(r.starsGot)]); if (p.bonus > 1.001) rows.push([t('r_bonus'), `×${p.bonus.toFixed(2)}`]); const note = (ic: string, text: string, pay = 0): void => { if (notes.childElementCount < (innerHeight < 700 ? 2 : 4)) notes.append(h('p', null, icon(ic), text, pay ? money('pearl', `+${pay}`) : null)); };
    await wait(260); for (const [a, b] of rows) { if (!el.isConnected) return; sum.append(h('div', null, h('span', null, a), h('b', null, b))); s.play('tap', { gain: 0.4 }); await wait(90); } if (!el.isConnected) return; sum.append(h('div.tot', null, h('span', null, t('total')), total)); let k = 0; await count(total, p.total, Math.min(1000, 350 + p.total * 0.3), n, (q) => { if (q * 11 > k) { k++; s.play('coin', { gain: 0.3, rate: 1 + q * 0.4, gap: 0.03 }); } }); if (!el.isConnected) return; s.play('coins', { gain: 0.7 });
    if (got.gateUp) note('fall', t('opened', got.gateUp)); if (got.record) note('up', t('record')); if (got.fresh.length) note('koi', t('newKoi')); for (const j of got.jobs) note('jobs', jobText(j), j.pay); if (notes.childElementCount) s.play('chime', { gain: 0.6 }); void KOI_BY;
  }

  // ---- store ----------------------------------------------------------------------------------
  private async buy(id: string): Promise<void> { try { const r = await shop.buy(id); if (r.state === 'done') await this.grant(r.id, r.token); else if (r.state === 'pending') this.toast(t('pending')); } catch (e) { console.warn('buy', e); this.sound.play('deny'); this.toast(t('buyFail')); } }
  private async grant(id: string, token: string): Promise<void> { if (id === PRODUCTS.noAds) { if (this.store.s.noAds) return; this.store.s.noAds = true; } else { const v = PEARLS[id]; if (!v) return; const given = this.store.addPack(token, v); await shop.consume(token).catch((e: unknown) => console.warn('consume, tried again next start', e)); if (!given) return; } this.store.write(); this.sound.play('named'); this.toast(t('thanks')); if (this.state === 'home') this.drawTitle(); }
  private async restore(): Promise<void> { const r = await shop.load(); if (!r) { this.toast(t('shopOff')); return; } this.store.s.noAds = r.noAds; this.store.write(); this.toast(t('restored')); }
  private toast(text: string): void { this.ui.querySelector('.toast')?.remove(); const e = h('div.toast', { role: 'status' }, h('span', null, text)); this.ui.append(e); setTimeout(() => e.remove(), 2200); }

  // ---- the clock ------------------------------------------------------------------------------
  private mood(): void {
    const r = this.run, s = this.sound; if (this.state === 'home' || this.state === 'fly' || !r) { s.mix({ m_garden: 0.9, a_fall: 0.35, a_river: 0.4 }); return; } if (this.state === 'result') { s.mix({ m_garden: 0.7, a_river: 0.35 }); return; } if (r.phase === 'dragon' || r.phase === 'won') { s.mix({ m_sky: 1 }); return; }
    const near = Math.max(0, 1 - Math.max(0, fallZ(r.stage) - r.cam - 12) / 16), pool = r.phase === 'pool' || r.phase === 'leap'; s.mix({ m_river: r.phase === 'leap' ? 0.3 : 0.85, m_drums: pool ? 1 : r.stage >= 3 ? 0.75 : r.stage >= 1 ? 0.5 : 0.25, a_river: 0.5, a_fall: near * 0.9, a_rain: r.stage === 2 ? 0.8 : 0, a_night: r.stage === 4 ? 0.7 : 0 });
  }
  /** Sixty pictures a second are enough: a 120 Hz screen gets every other one, and the phone stays cool. A picture that stands still is drawn ten times a second. */
  private frame(now: number): void {
    requestAnimationFrame((x) => this.frame(x)); const d = now - this.beat; this.beat = now; this.quick += ((d < 12 ? 1 : 0) - this.quick) * 0.02; if (now - this.last < (this.sparing ? 20.5 : 10.5)) return; const raw = (now - this.last) / 1000, dt = Math.max(0.001, Math.min(0.05, raw)); this.last = now; if (document.hidden) return; const r = this.run, stop = this.paused || this.sheetFor === 'lost'; if (!stop) this.clock += dt; this.pace(raw); if (!stop && now - this.felt > 12000) { this.felt = now; void this.feel(); } let sim = dt;
    if (this.queue.length && !stop) { const due = this.queue.filter((q) => q.at <= this.clock); if (due.length) { this.queue = this.queue.filter((q) => q.at > this.clock); for (const q of due) q.f(); } }
    if (this.state === 'fly' && !this.stage.aloft) this.begin();
    if (r && this.state === 'play' && !stop) {
      this.steer(r, dt); if (this.hold > 0) { this.hold -= dt; sim = dt * 0.05; } else if (this.slow > 0) { this.slow -= dt; sim = dt * this.slowTo; } this.acc += sim; let k = 0; while (this.acc >= DT && k++ < 6) { this.pilot?.(r); r.step(); this.acc -= DT; this.drain(); if (this.run !== r) return; } if (this.acc > DT) this.acc = 0;
      if (this.lesson) this.teach(r); this.hud?.update(r, dt); if (this.endIn > 0 && (this.endIn -= dt) <= 0) { if (r.phase === 'won') void this.finish(r); else if (r.phase === 'lost') this.gone(r); }
    }
    this.mood(); if (stop && now - this.drawn < 100) return; this.drawn = now; this.stage.render(this.state === 'home' ? null : r, stop ? 0.0001 : sim);
  }
  private steer(r: Run, dt: number): void {
    const k = this.keys, vx = (k.has('arrowright') || k.has('d') ? 1 : 0) - (k.has('arrowleft') || k.has('a') ? 1 : 0), vz = (k.has('arrowup') || k.has('w') ? 1 : 0) - (k.has('arrowdown') || k.has('s') ? 1 : 0); if (vx || vz) { this.drag.mouse = false; const v = (11 * dt) / Math.hypot(vx, vz); r.aim.x = Math.max(-4.6, Math.min(4.6, r.aim.x + vx * v)); r.aim.z = Math.max(1.2, Math.min(14.2, r.aim.z + vz * v)); return; }
    if (this.drag.mouse && r.phase !== 'leap' && r.phase !== 'card') { const sky = r.phase === 'dragon', p = sky ? this.stage.pickSky(this.drag.mx, this.drag.my) : this.stage.pick(this.drag.mx, this.drag.my); if (p) { r.aim.x = Math.max(-4.6, Math.min(4.6, p.x)); r.aim.z = Math.max(1.2, Math.min(14.2, sky ? p.z : p.z - r.cam)); } } void FALL_AT;
  }
  /** Fewer pictures a second at the last step, and only on a fast screen, which can show them evenly: every third tick at 120 Hz, every second at 90. */
  private get sparing(): boolean { return this.held === LAST && this.quick > 0.5; }
  /** Holds back a little when the phone grows warm, before the phone does it for us, and lets go again when it cools. */
  private async feel(): Promise<void> { if (this.store.s.settings.quality >= 0) { if (this.held) { this.held = 0; this.fit(); } return; } const h = await heat(); if (!h) return; const n = hold(this.held, h); if (n === this.held) return; this.held = n; this.frames.length = 0; this.fit(); }
  /** Drops the picture's size when the phone cannot keep up, and never puts it back up in the same sitting. */
  private pace(raw: number): void { if (this.paused || raw > 0.25 || this.store.s.settings.quality >= 0) return; const f = this.frames; f.push(raw); if (f.length < 90) return; f.sort((a, b) => a - b); const med = f[45]; f.length = 0; if (med > (this.sparing ? 0.032 : 0.0215) && this.squeeze > 0.5) { this.squeeze = Math.max(0.5, this.squeeze * (med > (this.sparing ? 0.045 : 0.03) ? 0.72 : 0.85)); this.fit(); } }
}
