// What each part of a frame costs: draws the same scene over and over and waits for the GPU, so the screen's own rhythm does not hide anything.
//   node tools/cost.mjs SERIAL|URL [milliseconds per measurement]      on a device the app must already be in front
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
const [where, ms = '260'] = process.argv.slice(2), PKG = 'com.jeiel85.ripplegarden', web = where.startsWith('http'), adb = (...a) => execFileSync('adb', ['-s', where, ...a]).toString().trim();
let b, p, port;
if (web) { b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }); p = await (await b.newContext({ viewport: { width: 640, height: 1024 }, deviceScaleFactor: 2 })).newPage(); await p.goto(`${where}?probe`); }
else { if (!adb('shell', 'dumpsys activity activities | grep -m1 topResumedActivity').includes(PKG)) throw new Error('the app is not in front: nothing touched'); port = adb('forward', 'tcp:0', `localabstract:webview_devtools_remote_${adb('shell', `pidof ${PKG}`)}`); b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`); p = b.contexts()[0].pages().find((x) => x.url().startsWith('https://localhost')); await p.goto('https://localhost/?probe'); }
try {
  await p.waitForFunction(() => window.game?.title && !document.querySelector('.splash') && innerWidth > 0, null, { timeout: 25000 }); await p.waitForTimeout(1200);
  const all = await p.evaluate(async (ms) => {
    const G = game, S = G.stage, gl = S.gl, c = gl.getContext(), px = new Uint8Array(4), wait = (t) => new Promise((r) => setTimeout(r, t)), out = {};
    const time = (ms) => { const one = () => { S.draw(0.016); c.bindFramebuffer(c.FRAMEBUFFER, null); }, sync = () => c.readPixels(0, 0, 1, 1, c.RGBA, c.UNSIGNED_BYTE, px); one(); one(); sync(); let n = 0; const t = performance.now(); while (performance.now() - t < ms) { S.frame++; one(); one(); sync(); n += 2; } return (performance.now() - t) / n; };
    const size = (q, k) => { S.quality = q; S.resize(innerWidth, innerHeight, devicePixelRatio, k); }, was = S.quality, hide = (o) => { const v = o.visible; o.visible = false; return () => { o.visible = v; }; }, L = S.land;
    const cases = {
      full: () => () => {}, 'no shadow map': () => { const r = L.casters.children.map(hide); return () => r.forEach((f) => f()); }, 'no banks': () => hide(L.group), 'no water': () => hide(S.water.group), 'no trees': () => { if (!L.air) return () => {}; const a = L.air.bind(L); L.air = () => a(false); a(false); return () => { L.air = a; a(true); }; },
      'no bed picture': () => { const r = S.gl.render.bind(S.gl); S.gl.render = (s, cam) => { if (s !== S.under) r(s, cam); }; return () => { S.gl.render = r; }; }, 'no bloom': () => { const P = S.post, f = P.pass.bind(P); P.pass = (m, t) => { if (m === P.mOut) f(m, t); }; return () => { P.pass = f; }; },
      'no smoothing': () => { const P = S.post, v = P.samples; const W = S.rt.width, H = S.rt.height; P.samples = 0; P.resize(W, H); return () => { P.samples = v; P.resize(W, H); }; }, '2x smoothing': () => { const P = S.post, v = P.samples; const W = S.rt.width, H = S.rt.height; P.samples = 2; P.resize(W, H); return () => { P.samples = v; P.resize(W, H); }; },
      '3/4 size': () => { size(was, 0.75); return () => size(was, 1); }, 'half size': () => { size(was, 0.5); return () => size(was, 1); },
    };
    const go = async (tag) => { const o = (out[tag] = { drawn: `${S.rt.width}x${S.rt.height}` }); size(was, 1); for (let pass = 0; pass < 2; pass++) for (const [k, on] of Object.entries(cases)) { const off = on(); const t = time(ms); off(); (o[k] ??= []).push(+t.toFixed(2)); await wait(30); } };
    await go('garden'); G.go(); for (let i = 0; i < 80 && G.state !== 'play'; i++) await wait(100); await wait(2500); G.paused = true; await go('river'); return out;
  }, +ms);
  for (const [k, o] of Object.entries(all)) { console.log(k, o.drawn); const f = Math.min(...o.full); for (const [n, a] of Object.entries(o)) if (Array.isArray(a)) console.log('  ' + n.padEnd(16), a.join(' / ').padEnd(16), n === 'full' ? 'ms a frame' : `saves ${(f - Math.min(...a)).toFixed(1)}`); }
} finally { if (port) adb('forward', '--remove', `tcp:${port}`); await b.close().catch(() => {}); }
