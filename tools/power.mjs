// What each part of the game takes from the battery: plays on, turns one part off at a time, and compares with the seconds before and after.
//   node tools/power.mjs SERIAL|URL [case,case...]     the cable must be out (use wireless adb: with it in, the battery gives nothing and nothing can be read)
// Leaves the game at once when somebody touches the screen, and goes to the home screen when it is done. With a URL it only tries the switches.
import { execFileSync, spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { build } from 'vite';
const [where, only] = process.argv.slice(2), PKG = 'com.jeiel85.ripplegarden', web = where.startsWith('http'), wait = (ms) => new Promise((r) => setTimeout(r, ms)), adb = (...a) => execFileSync('adb', ['-s', where, ...a], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(), sh = (c) => adb('shell', c), SETTLE = web ? 200 : 2500, HOLD = web ? 400 : 4500;
const look = () => { const s = sh('dumpsys activity activities | grep -m1 topResumedActivity; dumpsys power | grep -m1 lastUserActivityTime='); return { front: s, at: +s.match(/=(\d+) \(/)[1], idle: +s.match(/\((\d+) ms/)[1] }; };
const seen = []; let pipe = null, port = '', b, last = 0;
if (!web) {
  const l = look(); if (!/zui\.launcher|ripplegarden/.test(l.front) || l.idle < 20000) throw new Error('the device is in use: nothing touched'); if (/powered: true/.test(sh('dumpsys battery'))) throw new Error('the cable is in: the battery cannot be read');
  pipe = spawn('adb', ['-s', where, 'shell', 'while true; do echo "$(cat /sys/class/power_supply/battery/current_now) $(cat /sys/class/power_supply/battery/voltage_now)"; sleep 0.2; done']); pipe.stdout.on('data', (d) => { for (const x of d.toString().split('\n')) { const [i, v] = x.trim().split(' ').map(Number); if (v) seen.push([Date.now(), Math.abs(i) * v / 1e12]); } });
}
const watts = async () => { await wait(SETTLE); const t = Date.now(); await wait(HOLD); const a = seen.filter(([x]) => x >= t).map(([, w]) => w); if (!web && last && look().at !== last) throw new Error('somebody touched the screen'); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN; };
try {
  if (!web) { console.log('home screen'.padEnd(18), (await watts()).toFixed(2), 'W'); sh(`am start -n ${PKG}/.MainActivity`); await wait(2500); port = adb('forward', 'tcp:0', `localabstract:webview_devtools_remote_${sh(`pidof ${PKG}`)}`); }
  b = web ? await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }) : await chromium.connectOverCDP(`http://127.0.0.1:${port}`); const p = web ? await b.newPage({ viewport: { width: 320, height: 512 } }) : b.contexts()[0].pages().find((x) => x.url().startsWith('https://localhost')); p.on('pageerror', (e) => console.log('PAGE', e.message));
  const code = (await build({ configFile: false, logLevel: 'error', build: { write: false, minify: false, lib: { entry: 'tools/bots.ts', formats: ['iife'], name: 'BOTS_LIB', fileName: 'b' } } }))[0].output[0].code;
  await p.goto(`${web ? where : 'https://localhost/'}?probe`); await p.waitForFunction(() => window.game?.title && !document.querySelector('.splash'), null, { timeout: 25000 }); await p.evaluate(`${code}; window.BOTS_LIB = BOTS_LIB`);
  const names = await p.evaluate(() => {
    const G = game, S = G.stage, P = S.post, fake = (o, k, f) => { const own = Object.hasOwn(o, k), was = o[k]; o[k] = f; return () => { if (own) o[k] = was; else delete o[k]; }; }, hide = (o) => { const v = o.visible; o.visible = false; return () => { o.visible = v; }; }, again = () => P.resize(S.gl.domElement.width, S.gl.domElement.height), step = (n) => () => { G.held = n; G.fit(); return () => { G.held = 0; G.fit(); }; };
    G.pace = () => {}; G.felt = Infinity; // the game must not change its own size while it is measured
    window.cases = {
      'no picture': () => fake(S, 'render', () => {}), '30 a second': () => { Object.defineProperty(G, 'sparing', { value: true, configurable: true }); return () => { delete G.sparing; }; }, 'step 1 size': step(1), 'step 2 size': step(2),
      'no smoothing': () => { const v = P.samples; P.samples = 0; again(); return () => { P.samples = v; again(); }; }, 'no bloom': () => fake(P, 'pass', function (m, t) { if (m === P.mOut) Object.getPrototypeOf(P).pass.call(P, m, t); }), 'no shadow map': () => { const r = S.land.casters.children.map(hide); return () => r.forEach((f) => f()); }, 'no ripples': () => fake(S.rip, 'step', () => {}),
      'no bed picture': () => { const r = S.gl.render; S.gl.render = function (s, c) { if (s !== S.under) r.call(this, s, c); }; return () => { S.gl.render = r; }; }, 'no water': () => hide(S.water.group), 'no sound': () => { G.sound.sleep(true); return () => G.sound.sleep(false); }, 'no words': () => { const u = [...document.body.children].filter((x) => x.tagName !== 'CANVAS').map((x) => [x, x.style.display]); for (const [x] of u) x.style.display = 'none'; return () => { for (const [x, d] of u) x.style.display = d; }; },
    };
    let mine = null; setInterval(() => { if (G.state === 'home') { G.go(); return; } if (G.state === 'result') { document.querySelector('.result .cta')?.click(); return; } const c = document.querySelectorAll('.pickc'); if (c.length) { c[c.length >> 1].click(); return; } if (G.sheetFor === 'lost') { (document.querySelector('.sheet .cta') ?? document.querySelector('.sheet .flat'))?.click(); return; } const r = G.run; if (G.state === 'play' && r && r !== mine) { mine = r; const f = BOTS_LIB.pilot(BOTS_LIB.BOTS.skilled, 5), s = r.step.bind(r); r.step = () => { if (r.phase !== 'card') f(r); s(); }; } }, 700); return Object.keys(cases);
  });
  await p.waitForFunction(() => game.state === 'play', null, { timeout: 15000 }); await wait(1500); if (!web) last = look().at;
  let before = await watts(); console.log('playing'.padEnd(18), before.toFixed(2), 'W');
  for (const n of names.filter((x) => !only || only.split(',').includes(x))) { await p.evaluate((n) => { window.off = cases[n](); }, n); const w = await watts(); await p.evaluate(() => off()); const after = await watts(); console.log(n.padEnd(18), w.toFixed(2), `W   saves ${((before + after) / 2 - w).toFixed(2)}   (around it ${before.toFixed(2)} and ${after.toFixed(2)})`); before = after; }
} finally { pipe?.kill(); if (port) adb('forward', '--remove', `tcp:${port}`); await b?.close().catch(() => {}); if (!web && /ripplegarden/.test(look().front) && (!last || look().at === last)) sh('input keyevent 3'); }
