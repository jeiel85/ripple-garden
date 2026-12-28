// Plays the installed app on a connected Android device and reports smoothness, touch, sound, vibration, Back and Home.
//   node tools/device.mjs SERIAL outPrefix [seconds]        the device must be free: this brings the app to the front
//   node tools/device.mjs http://localhost:3188/ outPrefix  the same walk in a desktop browser, to try the script itself
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { build } from 'vite';
const [where, out, sec = '100'] = process.argv.slice(2), PKG = 'com.jeiel85.ripplegarden', web = where.startsWith('http'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (...a) => execFileSync('adb', ['-s', where, ...a], { maxBuffer: 64e6 }), sh = (c) => adb('shell', c).toString().trim(), front = () => sh('dumpsys activity activities | grep -m1 topResumedActivity').includes(PKG);
const mine = () => { if (!web && !front()) throw new Error('another app is in front: stopped without touching it'); };
const heat = () => web ? {} : { battery: +sh('dumpsys battery | grep temperature').match(/\d+/)[0] / 10, status: sh('dumpsys thermalservice | grep -m1 "Thermal Status"') };
const bundle = (await build({ configFile: false, logLevel: 'error', build: { write: false, minify: false, lib: { entry: 'tools/bots.ts', formats: ['iife'], name: 'BOTS_LIB', fileName: 'b' } } }))[0].output[0].code;
let b, p, port, cdp;
if (web) { b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }); p = await (await b.newContext({ viewport: { width: 500, height: 800 }, hasTouch: true, isMobile: true, locale: 'ko-KR' })).newPage(); cdp = await p.context().newCDPSession(p); await p.goto(`${where}?probe`); }
else { mine(); const pid = sh(`pidof ${PKG}`);
  // Home silences the game. Asked of the device before anything is attached: an attached page always believes it is in view.
  const heard = () => sh(`dumpsys audio | grep AudioPlaybackConfiguration | grep -oE '/${pid} state:[a-z]+' | sort -u; true`).replace(/\s+/g, ' ') || 'no player'; const before = heard(); sh('input keyevent 3'); await wait(2000); console.log('home key ', `sound in front: ${before}, away: ${heard()}`); sh(`am start -n ${PKG}/.MainActivity`); await wait(1200);
  port = adb('forward', 'tcp:0', `localabstract:webview_devtools_remote_${pid}`).toString().trim(); b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`); p = b.contexts()[0].pages().find((x) => x.url().startsWith('https://localhost')); await p.goto('https://localhost/?probe'); }
const g = (f, a) => p.evaluate(f, a), bad = []; p.on('console', (m) => { if (m.type() === 'error') bad.push(m.text().slice(0, 300)); }); p.on('pageerror', (e) => bad.push(e.message)); // the web view's own capture leaves the 3D canvas out, so the device takes the picture
const shot = async (n) => { await g(() => { if (window.perf) perf.skip = true; }); if (web) await p.screenshot({ path: `${out}-${n}.png` }); else { mine(); sh('screencap -p /data/local/tmp/rg.png'); adb('pull', '/data/local/tmp/rg.png', `${out}-${n}.png`); sh('rm /data/local/tmp/rg.png'); } await wait(150); await g(() => { if (window.perf) perf.skip = false; }); }; // taking a picture makes a hitch of its own, so those frames are not counted
const say = (k, v) => console.log(k.padEnd(9), typeof v === 'string' ? v : JSON.stringify(v));
try {
  await p.waitForFunction(() => window.game?.title && !document.querySelector('.splash') && innerWidth > 0, null, { timeout: 25000 }); await p.evaluate(`${bundle}; window.BOTS_LIB = BOTS_LIB`);
  say('device', await g(() => { const c = document.createElement('canvas').getContext('webgl2'), x = c.getExtension('WEBGL_debug_renderer_info'); return { chrome: navigator.userAgent.match(/Chrome\/([\d.]+)/)?.[1], gpu: x && c.getParameter(x.UNMASKED_RENDERER_WEBGL), w: innerWidth, h: innerHeight, dpr: devicePixelRatio, mem: navigator.deviceMemory }; })); say('heat', heat());
  await g(() => { const G = window.game; window.perf = { t: [], tag: [] }; window.buzzed = []; const v = navigator.vibrate?.bind(navigator); if (v) navigator.vibrate = (q) => { const ok = v(q); buzzed.push([JSON.stringify(q), ok]); return ok; }; let l = performance.now(); const S = G.stage, draw = S.render.bind(S); S.render = (...a) => { const n = performance.now(); if (!perf.skip && !G.paused) { perf.t.push(n - l); perf.tag.push(G.state === 'play' ? `${G.run.stage}-${G.run.phase}` : G.state); } l = n; draw(...a); }; }); // pictures drawn, not ticks of the screen
  await wait(2500); await shot('home');
  // a finger draws circles
  const box = await p.getByRole('button', { name: '강으로' }).boundingBox(), dpr = await g(() => devicePixelRatio), cx = await g(() => innerWidth / 2), cy = await g(() => innerHeight * 0.66), arc = (i, r = 58) => [cx + Math.cos(i * 0.42) * r, cy + Math.sin(i * 0.42) * r], px = (q) => q.map((v) => Math.round(v * dpr)).join(' ');
  if (web) await p.getByRole('button', { name: '강으로' }).tap(); else { mine(); sh(`input tap ${px([box.x + box.width / 2, box.y + box.height / 2])}`); }
  await p.waitForFunction(() => window.game.state === 'play', null, { timeout: 8000 });
  if (web) { for (let i = 0; i < 48; i++) { const [x, y] = arc(i); await cdp.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', touchPoints: [{ x, y }] }); await wait(28); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
  else { mine(); sh([`input motionevent DOWN ${px(arc(0))}`, ...Array.from({ length: 46 }, (_, i) => `input motionevent MOVE ${px(arc(i + 1))}`), `input motionevent UP ${px(arc(47))}`].join('; ')); }
  say('touch', `${await g(() => game.run.rings)} rings closed by a finger`); await shot('rings');
  // Back pauses and resumes
  const now = () => g(() => ({ paused: game.paused, sound: game.sound.ac?.state ?? 'none' }));
  if (!web) { mine(); sh('input keyevent 4'); await wait(500); const a = await now(); await shot('pause'); sh('input keyevent 4'); await wait(400); say('back', { first: a, second: await now() }); }
  if (await g(() => game.paused)) await g(() => game.back());
  // a bot plays on, at real speed, from a school big enough to see every reach
  await g(() => { const r = game.run, f = BOTS_LIB.pilot(BOTS_LIB.BOTS.skilled, 5), step = r.step.bind(r); perf.t.length = perf.tag.length = 0; r.step = () => { if (r.phase !== 'card') f(r); step(); }; window.picker = setInterval(() => { const c = document.querySelectorAll('.pickc'); if (c.length) c[1]?.click(); }, 1500); });
  const end = Date.now() + +sec * 1000; let seen = '', sounded = false; while (Date.now() < end) { const s = await g(() => game.state === 'play' ? `${game.run.stage}-${game.run.phase}` : game.state); if (s !== seen) { seen = s; if (/swim|leap|dragon|result/.test(s)) { await wait(s.endsWith('leap') ? 900 : 1600); await shot(s); } } if (!sounded && !web) { sounded = true; say('sound', sh(`dumpsys audio | grep -E "u/pid:[0-9]+/${sh(`pidof ${PKG}`)} " | tail -3`) || 'no player listed'); } if (s === 'result') break; await wait(400); }
  say('reached', await g(() => ({ stage: game.run?.stage, phase: game.run?.phase, n: game.run?.n, state: game.state, sound: game.sound.ac?.state }))); say('buzz', await g(() => ({ asked: buzzed.length, accepted: buzzed.filter((x) => x[1]).length }))); if (!web) say('vibrator', sh(`dumpsys vibrator_manager | grep -c ${PKG}; true`) + ' lines name the app');
  say('frames', ''); const f = await g(() => { clearInterval(picker); const by = {}; perf.t.forEach((t, i) => (by[perf.tag[i]] ??= []).push(t)); const o = {}; for (const [k, a] of Object.entries(by)) { const s = [...a].sort((x, y) => x - y), sum = a.reduce((x, y) => x + y, 0); o[k] = { n: a.length, fps: Math.round(a.length / sum * 1000), mid: +s[s.length >> 1].toFixed(1), p95: +s[Math.floor(s.length * 0.95)].toFixed(1), worst: Math.round(s[s.length - 1]), over50: a.filter((x) => x > 50).length }; } return { by: o, quality: game.stage.quality, squeeze: +game.squeeze.toFixed(2), size: `${game.stage.gl.domElement.width}x${game.stage.gl.domElement.height}` }; });
  for (const [k, v] of Object.entries(f.by)) say(`  ${k}`, v); say('drawn at', { quality: f.quality, squeeze: f.squeeze, size: f.size }); say('heat', heat()); say('errors', bad.length ? bad : 'none');
} finally { if (port) adb('forward', '--remove', `tcp:${port}`); await b.close().catch(() => {}); if (!web && front()) sh('input keyevent 3'); } // left running in front it would only heat the device
