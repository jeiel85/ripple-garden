import { ko, n, name, nth, t } from '../i18n.ts';
import { STAGE, STAGES, fallZ } from '../sim/river.ts';
import { CHARGES, FALL_AT, type Run } from '../sim/run.ts';
import { SPAN } from '../sim/river.ts';
import type { Stage } from '../view/stage.ts';
import { button, h, icon } from './kit.ts';

interface Call { el: HTMLElement; x: number; z: number; t: number; dur: number; rise: number; sky: boolean }
/** What the player must know while the school swims: how many there are, how many the fall asks for, and what just happened. */
export class Hud {
  readonly el: HTMLElement; private big = h('b.n', null, '0'); private need = h('span.need'); private bar = h('i'); private coins = h('b', null, '0'); private road: HTMLElement[]; private tip = h('div.tip'); private pool = h('div.pool'); private pips: HTMLElement[]; private would = h('small'); private calls: Call[] = []; private layer = h('div.calls'); private stage: Stage; private shown = { n: -1, need: -1, coins: -1, over: '', stage: -1, tip: '' }; private title = h('div.stage'); private dragon = h('div.fly'); private bump = 0; private chainEl = h('div.chain'); private danger = h('div.danger', null, icon('up'));
  constructor(stage: Stage, on: { pause: () => void }) {
    this.stage = stage; this.road = Array.from({ length: STAGES }, () => h('i')); this.pips = Array.from({ length: CHARGES }, () => h('i')); this.pool.append(h('div.pips', null, this.pips), this.would);
    this.el = h('div.hud', null, h('div.top', null, h('div.count', null, icon('fish'), h('div', null, h('div.line', null, this.big, this.need), h('div.meter', null, this.bar))), h('div.road', null, this.road), h('div.right', null, h('span.money.coin', null, icon('coin'), this.coins), button('g', icon('pause'), on.pause, { 'aria-label': t('pause') }))), this.title, this.chainEl, this.tip, this.pool, this.dragon, this.danger, this.layer);
  }
  /** Words over a spot on the river; they rise and go. */
  call(text: string, cls: string, x: number, z: number, dur = 0.9, sky = false): void { if (this.calls.length > 14) { const o = this.calls.shift()!; o.el.remove(); } const el = h(`span.call.${cls}`, null, text); this.layer.append(el); this.calls.push({ el, x, z, t: 0, dur, rise: 46, sky }); }
  say(key: string, text = ''): void { if (this.shown.tip === key) return; this.shown.tip = key; this.tip.textContent = text; this.tip.classList.toggle('on', !!text); }
  reach(i: number): void { this.title.replaceChildren(h('small', null, nth(i)), h('b', null, name(STAGE[i]))); this.title.classList.remove('on'); void this.title.offsetWidth; this.title.classList.add('on'); }
  reachText(s: string): void { this.title.replaceChildren(h('b', null, s)); this.title.classList.remove('on'); void this.title.offsetWidth; this.title.classList.add('on'); }
  chain(c: number): void { this.chainEl.textContent = t('chain', c); this.chainEl.classList.remove('on'); if (c < 2) return; void this.chainEl.offsetWidth; this.chainEl.style.fontSize = `${Math.min(44, 26 + c * 2.4)}px`; this.chainEl.classList.add('on'); }
  update(r: Run, dt: number): void {
    const s = this.shown, need = r.need(), sky = r.phase === 'dragon' || r.phase === 'won'; if (s.n !== r.n) { if (r.n > s.n && s.n >= 0) this.bump = 1; s.n = r.n; this.big.textContent = n(r.n); } if (s.need !== need) { s.need = need; this.need.textContent = `/ ${n(need)}`; }
    this.bump = Math.max(0, this.bump - dt * 5); this.big.style.transform = `scale(${1 + this.bump * 0.22})`; const enough = r.n >= need; this.el.classList.toggle('enough', enough); this.bar.style.width = `${Math.min(100, (r.n / need) * 100)}%`; const c = Math.round(r.coins); if (s.coins !== c) { s.coins = c; this.coins.textContent = n(c); }
    const p = Math.max(0, Math.min(1, (r.cam - r.stage * SPAN) / (SPAN - FALL_AT))); this.road.forEach((e, i) => { e.className = i < r.stage || sky ? 'done' : i === r.stage ? 'now' : ''; e.style.setProperty('--p', `${i === r.stage ? p * 100 : i < r.stage || sky ? 100 : 0}%`); });
    const pool = r.phase === 'pool' || (r.phase === 'swim' && r.cam > fallZ(r.stage) - FALL_AT - 3); this.pool.classList.toggle('on', pool); if (pool) { this.pips.forEach((e, i) => e.classList.toggle('on', i < r.charge)); const over = Math.min(r.n, Math.round(r.n * r.lift())), key = `${over}|${r.n}`; if (s.over !== key) { s.over = key; this.would.textContent = over >= r.n ? t('all') : t('over', n(over)); this.would.classList.toggle('good', over >= r.n); } }
    this.dragon.classList.toggle('on', sky); if (sky) this.dragon.textContent = r.dragonLeft.toFixed(1); this.el.classList.toggle('sky', sky); this.el.classList.toggle('leap', r.phase === 'leap');
    const o = r.foes.find((f) => f.k === 'otter' && f.st !== 'gone' && f.st !== 'wait' && f.z < r.cam + 1.4); this.danger.classList.toggle('on', !!o && r.phase === 'swim'); if (o) this.danger.style.left = `${Math.max(24, Math.min(this.stage.w - 24, this.stage.screen(o.x, r.cam + 1).x))}px`;
    this.calls = this.calls.filter((q) => { q.t += dt; const k = q.t / q.dur; if (k >= 1) { q.el.remove(); return false; } const at = q.sky ? this.stage.screenSky(q.x, q.z - r.cam) : this.stage.screen(q.x, q.z, 0.5), e = 1 - (1 - Math.min(1, k * 1.6)) ** 3; q.el.style.transform = `translate(${Math.max(46, Math.min(this.stage.w - 46, at.x)).toFixed(1)}px,${(at.y - q.rise * e).toFixed(1)}px) translate(-50%,-50%) scale(${(k < 0.12 ? 0.6 + (k / 0.12) * 0.5 : 1.1 - Math.min(0.1, (k - 0.12) * 0.6)).toFixed(3)})`; q.el.style.opacity = String(Math.min(1, (1 - k) * 3)); return true; }); void ko;
  }
}
