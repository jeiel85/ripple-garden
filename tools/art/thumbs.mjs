// Portraits of the named koi for the album, drawn by the game's own renderer: node tools/art/thumbs.mjs  (needs `npm run dev`)
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage(); await p.goto('http://localhost:3188/'); await p.waitForFunction(() => window.game?.title, null, { timeout: 20000 });
const all = await p.evaluate(async () => {
  const THREE = await import('/node_modules/.vite/deps/three.js').catch(() => import('three')), { Shoalmesh } = await import('/src/view/koi.ts'), { U } = await import('/src/view/wet.ts'), { KOI } = await import('/src/sim/koi.ts');
  const S = 384, keep = Object.fromEntries(['uSun', 'uSunCol', 'uSky', 'uGround'].map((k) => [k, U[k].value.clone()])), on = U.uShadeOn.value, mk = U.uMistK.value; game.stage.render = () => {}; U.uShadeOn.value = 0; U.uMistK.value = 0; U.uLamp.value.forEach((l) => l.set(0, 0, 0, 0)); U.uSun.value.set(-0.5, 0.78, 0.36).normalize(); U.uSunCol.value.set(3.1, 2.8, 2.35); U.uSky.value.set(0.62, 0.72, 0.8); U.uGround.value.set(0.2, 0.2, 0.17);
  const gl = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true, premultipliedAlpha: false }); gl.setSize(S * 2, S * 2, false); gl.setClearColor(0, 0); const sc = new THREE.Scene(), m = new Shoalmesh(true); sc.add(m.air); const f = m.air.material; f.fragmentShader = f.fragmentShader.replace(/\}\s*$/, ' if(vS.z > .5 && vS.z < 1.5) gl_FragColor.a = min(1., gl_FragColor.a*1.35 + .12); vec3 x = gl_FragColor.rgb*.8; gl_FragColor.rgb = pow(clamp((x*(2.51*x + .03))/(x*(2.43*x + .59) + .14), 0., 1.), vec3(1./2.2)); }'); const cam = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.1, 20); cam.position.set(0, 6, 2.6); cam.lookAt(0, 0.3, 0);
  const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; const out = [];
  const T = document.createElement('canvas'); T.width = T.height = 64; const y = T.getContext('2d', { willReadFrequently: true });
  for (let i = 0; i < KOI.length; i++) {
    const draw = (seed) => { m.begin(); m.add(0.03, 0.3, 0.0, 0.76, 1.26, 2.2 + (i % 3) * 0.5, 0.6, 0, i - (KOI[i].rule === 1 ? 0.15 : 0.4) * 0.25, seed, 0, 0.9); m.end(); gl.render(sc, cam); };
    let best = 0, top = -1; for (let k = 0; k < 24; k++) { draw(k * 0.0413 + 0.01); y.clearRect(0, 0, 64, 64); y.drawImage(gl.domElement, 0, 0, 64, 64); const d = y.getImageData(0, 0, 64, 64).data; let v = 0; for (let c = 0; c < 3; c++) { let n = 0, a = 0, q = 0; for (let j = 0; j < d.length; j += 4) if (d[j + 3] > 240) { n++; a += d[j + c]; q += d[j + c] ** 2; } a /= n; v += Math.sqrt(q / n - a * a); } if (v > top) { top = v; best = k * 0.0413 + 0.01; } }
    draw(best); x.clearRect(0, 0, S, S); x.drawImage(gl.domElement, 0, 0, S, S); out.push([KOI[i].id, c.toDataURL('image/webp', 0.86)]);
  }
  void keep; void on; void mk; return out;
});
mkdirSync('public/thumb', { recursive: true }); for (const [id, d] of all) writeFileSync(`public/thumb/${id}.webp`, Buffer.from(d.split(',')[1], 'base64')); console.log(all.length, 'portraits'); await b.close();
