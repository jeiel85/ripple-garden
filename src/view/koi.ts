import * as THREE from 'three';
import { KOI } from '../sim/koi.ts';
import { mat } from './wet.ts';

/** A koi from nose (+x .5) to tail (-x .5): a lofted body and seven soft fins. aK: 0 body, 1 fin, 2 eye. aF: distance along a fin, which side it beats on. */
export function koiGeometry(rings = 16, around = 10): THREE.BufferGeometry {
  const P: number[] = [], N: number[] = [], K: number[] = [], F: number[] = [], S: number[] = [], I: number[] = [];
  const AT = [0, 0.03, 0.08, 0.16, 0.28, 0.42, 0.6, 0.78, 0.92, 1], WIDE = [0.004, 0.037, 0.06, 0.086, 0.105, 0.105, 0.083, 0.049, 0.023, 0.014], TALL = [0.004, 0.029, 0.05, 0.078, 0.104, 0.108, 0.089, 0.057, 0.034, 0.03];
  const along = (v: number[], s: number): number => { let k = 0; while (k < AT.length - 2 && s > AT[k + 1]) k++; const t = Math.min(1, (s - AT[k]) / (AT[k + 1] - AT[k])), m = (j: number): number => (j <= 0 ? (v[1] - v[0]) / (AT[1] - AT[0]) : j >= AT.length - 1 ? 0 : (v[j + 1] - v[j - 1]) / (AT[j + 1] - AT[j - 1])), h = AT[k + 1] - AT[k]; return (2 * t ** 3 - 3 * t * t + 1) * v[k] + (t ** 3 - 2 * t * t + t) * h * m(k) + (3 * t * t - 2 * t ** 3) * v[k + 1] + (t ** 3 - t * t) * h * m(k + 1); };
  const half = (s: number): [number, number, number] => [along(WIDE, s), along(TALL, s), 0.006 * Math.sin(s * 3.1)]; // width, height and centre height at s (0 nose .. 1 root of the tail)
  for (let i = 0; i <= rings; i++) { const s = (i / rings) ** 1.42, [w, h, c] = half(s), x = 0.5 - s * 0.74; for (let j = 0; j < around; j++) { const a = (j / around) * Math.PI * 2, y = Math.cos(a), z = Math.sin(a); P.push(x, c + y * h, z * w); N.push(s < 0.11 ? 0.13 * (1 - s / 0.11) + 0.02 : s < 0.3 ? 0.02 : -0.012, y * Math.max(w, 0.02), z * Math.max(h, 0.02)); K.push(0); F.push(0, 0); S.push(s, a); } }
  for (let i = 0; i < rings; i++) for (let j = 0; j < around; j++) { const a = i * around + j, b = i * around + ((j + 1) % around), c = a + around, d = b + around; I.push(a, b, c, b, d, c); }
  const fin = (pts: number[][], n: number[], side: number): void => { const b = P.length / 3; for (const p of pts) { P.push(p[0], p[1], p[2]); N.push(n[0], n[1], n[2]); K.push(1); F.push(p[3], side); S.push(0.5 - p[0], p[4] ?? 0); } const m = pts.length / 2; for (let i = 0; i < m - 1; i++) { const q = b + i * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } };
  // pectorals: wide paddles, what you see most from above
  for (const s of [1, -1]) { const l: number[][] = []; for (let i = 0; i <= 5; i++) { const t = i / 5, a = -0.25 + t * 1.5, r = 0.2 * Math.sin(0.5 + t * 2.1) + 0.02; l.push([0.345 - t * 0.05, -0.03, s * (0.078 + t * 0.006), 0, t], [0.345 - t * 0.05 - Math.sin(a) * r * 0.86, -0.045, s * (0.082 + Math.cos(a) * r), 1, t]); } fin(l, [0, 1, 0], s); }
  for (const s of [1, -1]) { const l: number[][] = []; for (let i = 0; i <= 3; i++) { const t = i / 3; l.push([-0.02 - t * 0.04, -0.07, s * 0.06, 0, t], [-0.05 - t * 0.1, -0.09, s * (0.15 - t * 0.05), 1, t]); } fin(l, [0, 1, 0], s); }
  { const l: number[][] = []; for (let i = 0; i <= 7; i++) { const t = i / 7, x = 0.16 - t * 0.36, h = 0.105 * Math.sin(0.55 + t * 2.2) * (1 - t * 0.25); l.push([x, 0.085 - t * 0.03, 0, 0, t], [x - 0.05, 0.085 - t * 0.03 + h, 0.012 * Math.sin(t * 9), 1, t]); } fin(l, [0, 0.4, 1], 0); }
  { const l: number[][] = []; for (let i = 0; i <= 8; i++) { const t = i / 8 * 2 - 1, r = 0.2 + 0.07 * Math.abs(t) ** 1.4; l.push([-0.225 - 0.02 * Math.abs(t), t * 0.026, 0, 0, t * 0.5 + 0.5], [-0.245 - r, t * 0.135, t * 0.03, 1, t * 0.5 + 0.5]); } fin(l, [0, 0.35, 1], 2); }
  for (const s of [1, -1]) fin([[0.474, -0.012, s * 0.03, 0, 0], [0.478, -0.014, s * 0.034, 0, 0], [0.478, -0.02, s * 0.066, 1, 1], [0.474, -0.022, s * 0.068, 1, 1]], [0, 1, 0], 0);
  for (const s of [1, -1]) { const b = P.length / 3; for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI * 2, r = i === 6 ? 0 : 0.0135; P.push(0.436 + Math.cos(a) * r, 0.024 + Math.sin(a) * r * 0.8 + (i === 6 ? 0.007 : 0), s * (0.055 + (i === 6 ? 0.009 : Math.sin(a) * -0.007))); N.push(0.2, 0.5, s); K.push(2); F.push(i === 6 ? 0 : 1, 0); S.push(0.1, 0); } for (let i = 0; i < 6; i++) I.push(b + 6, b + i, b + ((i + 1) % 6)); }
  const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', P, 3], ['normal', N, 3], ['aK', K, 1], ['aF', F, 2], ['aS', S, 2]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(I); return g;
}
/** Swimming, turning and leaping, for one instance. iA: place and heading; iB: length, beat, bend, pitch; iC: coat, seed, glow, strength of the beat. */
export const SWIM = /* glsl */ `
attribute float aK; attribute vec2 aF, aS; attribute vec4 iA, iB, iC;
vec3 koi(out vec3 n){
  vec3 p = position; n = normalize(normal); float s = .5 - p.x, w = iC.w; if(aK > .5 && aK < 1.5 && abs(aF.y) == 1.){ float f = sin(iB.y*.55 + aF.y*.6)*.5 + .5; p.x -= aF.x*f*.06; p.y += aF.x*(f - .3)*.05; p.z *= 1. - aF.x*f*.12; }
  float air = smoothstep(.25, .9, abs(iB.w)); if(aK > .5 && aK < 1.5 && abs(aF.y) == 1.){ p.z *= mix(1., .42, air); p.x -= aF.x*air*.09; } if(aF.y == 2.) p.y *= mix(1., 1.35, air);
  float a = (.012 + .125*pow(s, 1.7))*w, ph = iB.y - s*5.4, off = a*sin(ph) + iB.z*(s - .32)*(s - .32)*sign(s - .32)*.9 - iB.z*.03, sl = (.2*pow(s, .7))*w*sin(ph) - a*5.4*cos(ph)*.55 + iB.z*abs(s - .32)*1.5; p.z += off; float c0 = cos(sl), s0 = sin(sl); n.xz = vec2(n.x*c0 - n.z*s0*0.6, n.z*c0 + n.x*s0*.6);
  float ro = (iC.x - floor(iC.x + .5))/.25, cr = cos(ro), sr = sin(ro); p.yz = vec2(p.y*cr - p.z*sr, p.y*sr + p.z*cr); n.yz = vec2(n.y*cr - n.z*sr, n.y*sr + n.z*cr); p *= iB.x; float cp = cos(iB.w), sp = sin(iB.w); p.xy = vec2(p.x*cp - p.y*sp, p.x*sp + p.y*cp); n.xy = vec2(n.x*cp - n.y*sp, n.x*sp + n.y*cp); float c = cos(iA.w), q = sin(iA.w); p = vec3(p.x*c + p.z*q, p.y, -p.x*q + p.z*c); n = vec3(n.x*c + n.z*q, n.y, -n.x*q + n.z*c); return p + iA.xyz; }
`;
const flat = <T>(f: (k: (typeof KOI)[number]) => T): T[] => KOI.map(f), V3 = (a: [number, number, number]): THREE.Vector3 => new THREE.Vector3(...a);
export const COATS = { uBase: { value: flat((k) => V3(k.base)) }, uPatch: { value: flat((k) => V3(k.patch)) }, uInk: { value: flat((k) => V3(k.ink)) }, uCoat: { value: flat((k) => new THREE.Vector4(k.cover, k.dark, k.blot, k.metal)) }, uRule: { value: flat((k) => new THREE.Vector2(k.net, k.rule)) } };
const COAT = /* glsl */ `
uniform vec3 uBase[${KOI.length}], uPatch[${KOI.length}], uInk[${KOI.length}]; uniform vec4 uCoat[${KOI.length}]; uniform vec2 uRule[${KOI.length}];
varying vec3 vW, vN; varying vec4 vS; varying vec4 vC;
/** Paints one fish: no two share a seed, so no two are alike. */
vec4 coat(out float metal, out float gloss){
  int k = int(vC.x + .5); vec4 q = uCoat[k]; vec2 ru = uRule[k]; float s = vS.x, a = vS.y, kind = vS.z, sd = vC.y; vec3 base = uBase[k], pat = uPatch[k], ink = uInk[k]; float top = smoothstep(-.55, .25, cos(a)); metal = q.w; gloss = .8;
  if(kind > 1.5){ gloss = 1.6; metal = 0.; return vec4(mix(vec3(.004), vec3(.55,.42,.16), smoothstep(.55, .8, vS.w)*step(vS.w, .97)), 1.); }
  vec2 u = vec2(s*.42/q.z + sd*7.31, sin(a)*.13/q.z + sd*3.7); float n1 = texture2D(tNoise, u).r + (texture2D(tNoise, u*3.1).g - .5)*.10, n2 = texture2D(tNoise, u*1.35 + .43).r + (texture2D(tNoise, u*4.3 + .2).b - .5)*.14; float th = .5 + (.5 - q.x)*.42;
  float P = smoothstep(th - .008, th + .012, n1)*smoothstep(.0, .5, top), D = q.y > .001 ? smoothstep(.0, .02, n2 - (.53 + (.5 - q.y)*.26))*smoothstep(.1, .6, top) : 0.; if(ru.y > 2.5) P = smoothstep(th - .004, th + .006, n1 + (abs(sin(a))*.05 - .02));
  if(ru.y > .5 && ru.y < 1.5){ vec2 e = vec2((s - .125)*8.5, sin(a)*1.55); P = smoothstep(1.02, .95, length(e) + (n2 - .5)*.35)*step(0., cos(a)); D = 0.; } if(ru.y > 1.5 && ru.y < 2.5) D = smoothstep(.34, .22, abs(sin(a)) + (n2 - .5)*.5)*step(0., cos(a))*smoothstep(.1, .2, s);
  vec3 c = mix(base, pat*(.82 + .5*n2), P); c = mix(c, ink, D);
  if(kind > .5){ float ray = .5 + .5*sin(vS.y*58.); vec3 f = mix(mix(base, vec3(.7,.67,.6), .3), c, .6*(1. - vS.w)); f *= .82 + .28*ray; gloss = .3; metal *= .5; return vec4(f, mix(.72, .16, vS.w)*(.75 + .25*ray)); }
  vec2 g = vec2(s*30., a*3.35); g.x += .5*mod(floor(g.y), 2.); vec2 f = fract(g) - vec2(.5, .5); float cell = length(f*vec2(1., .92) + vec2(-.12, 0.)), sc = smoothstep(.30, .52, cell)*smoothstep(.17, .25, s)*top; c *= 1. - sc*mix(.16, .8, ru.x)*(1. - D*.8); c += pat*(1. - smoothstep(.05, .34, cell))*ru.x*.10*smoothstep(.2, .3, s);
  float side = abs(sin(a)); c *= 1. - .42*smoothstep(.011, .002, abs(s - .178 - .035*side*side))*smoothstep(.25, .6, side); c *= 1. - .6*smoothstep(.17, .10, length(vec2((s - .052)*9., side - .42)))*step(0., cos(a));
  c = mix(c, mix(base, vec3(.88,.84,.76), .6), 1. - smoothstep(-.7, .1, cos(a))); c *= mix(.8, 1., smoothstep(.0, .09, s)); return vec4(c, 1.);
}
`;
export const CAP = 760;
/** Every koi on screen, drawn in one go; and their shadows on the bed in another. */
export class Shoalmesh {
  readonly body: THREE.Mesh; readonly dark: THREE.Mesh; readonly air: THREE.Mesh; private g: THREE.InstancedBufferGeometry; private a = new Float32Array(CAP * 4); private b = new Float32Array(CAP * 4); private c = new Float32Array(CAP * 4); private at: THREE.InstancedBufferAttribute[]; n = 0;
  constructor(fine = false) {
    const src = fine ? koiGeometry(56, 32) : koiGeometry(), g = (this.g = new THREE.InstancedBufferGeometry()); g.index = src.index; for (const k of ['position', 'normal', 'aK', 'aF', 'aS']) g.setAttribute(k, src.getAttribute(k)); this.at = [this.a, this.b, this.c].map((x, i) => { const t = new THREE.InstancedBufferAttribute(x, 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(['iA', 'iB', 'iC'][i], t); return t; });
    const vs = `${SWIM} varying vec3 vW, vN; varying vec4 vS, vC; void main(){ vec3 n; vec3 w = koi(n); vW = w; vN = n; vS = vec4(aS, aK, aF.x); vC = iC; gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.); }`;
    const body = (air: boolean): THREE.ShaderMaterial => mat(vs, `${COAT} void main(){ float d = level(vW.z) - vW.y; ${air ? 'if(d > .03) discard;' : 'if(d < -.04) discard;'} float metal, gloss; vec4 c = coat(metal, gloss); vec3 n = normalize(vN); vec3 V = normalize(cameraPosition - vW); if(vS.z > .5 && dot(n, V) < 0.) n = -n;
      float sh = shade(vW), cau = d > 0. ? .74 + caustic(vW.xz, d)*.8 : 1.25; c.rgb *= .46; vec3 sun = uSunCol*sh*cau; float nl = max(dot(n, uSun)*.75 + .25, 0.); vec3 o = c.rgb*(sun*nl + mix(uGround, uSky, n.y*.5 + .5)*1.25 + lamps(vW, n)*1.6);
      vec3 R = reflect(-V, n), H = normalize(uSun + V); vec3 env = mix(uGround*1.2, uSky*1.6 + uSunCol*.18, smoothstep(-.1, .9, R.y)); o = mix(o, c.rgb*env*1.9 + c.rgb*sun*pow(max(dot(n, H), 0.), 12.)*1.5, metal*.55); o += uSunCol*sh*gloss*(pow(max(dot(n, H), 0.), 90.)*(d > 0. ? .07 : .3)*cau) + env*gloss*.07*pow(1. - max(dot(n, V), 0.), 3.);
      if(d < 0.) o += c.rgb*(uSunCol*.22 + uSky*.7) + uSunCol*.10*pow(1. - max(dot(n, V), 0.), 2.5)*sh; o += c.rgb*vC.z*1.1 + vec3(1., .62, .2)*vC.z*pow(1. - max(dot(n, V), 0.), 1.6)*.75; gl_FragColor = vec4(d > 0. ? submerge(o, d*.72) : misty(o, vW), c.a); }`, COATS, { side: THREE.DoubleSide, transparent: true });
    const dark = mat(`${SWIM} varying float vA; varying vec3 vW; uniform float uFloor; void main(){ vec3 n; vec3 w = koi(n); float drop = 1.05; w.xz -= uSun.xz/max(uSun.y, .25)*(drop + (w.y - level(w.z) + .4)*.6); vA = aK > .5 ? .45 : 1.; w.y = level(iA.z) - 1.1; vW = w; gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.); gl_Position.z -= .002*gl_Position.w; }`, 'varying float vA; varying vec3 vW; void main(){ gl_FragColor = vec4(uDeep*.12, .5*vA*clamp(dot(uSunCol, vec3(.3))*.7, .1, 1.)); }', { uFloor: { value: 0 } }, { transparent: true, depthWrite: false, depthTest: false });
    this.body = new THREE.Mesh(g, body(false)); this.air = new THREE.Mesh(g, body(true)); this.dark = new THREE.Mesh(g, dark); for (const m of [this.body, this.air, this.dark]) m.frustumCulled = false; this.dark.renderOrder = 2; this.body.renderOrder = 3; this.air.renderOrder = 6;
  }
  begin(): void { this.n = 0; }
  add(x: number, y: number, z: number, yaw: number, len: number, beat: number, bend: number, pitch: number, look: number, seed: number, glow: number, amp: number): void { if (this.n >= CAP) return; const i = this.n++ * 4; this.a[i] = x; this.a[i + 1] = y; this.a[i + 2] = z; this.a[i + 3] = yaw; this.b[i] = len; this.b[i + 1] = beat; this.b[i + 2] = bend; this.b[i + 3] = pitch; this.c[i] = look; this.c[i + 1] = seed; this.c[i + 2] = glow; this.c[i + 3] = amp; }
  end(): void { this.g.instanceCount = this.n; for (const m of [this.body, this.dark, this.air]) m.visible = this.n > 0; for (const t of this.at) { t.clearUpdateRanges(); t.addUpdateRange(0, this.n * 4); t.needsUpdate = true; } }
}
