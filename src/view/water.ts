import * as THREE from 'three';
import { SPAN, fallZ } from '../sim/river.ts';
import { live } from './look.ts';
import { FALL_H, levelAt, mat } from './wet.ts';

/** River shape again, for shaders: must match river.ts. */
const SHAPE = /* glsl */ `
float pinch_(float z){ float m = mod(z, SPAN), d = min(m, SPAN - m); return smoothstep(0., 1., clamp((d - 3.)/12., 0., 1.)); }
float mid_(float z){ return (sin(z*.061)*.75 + sin(z*.023 + 1.3)*.6)*pinch_(z); }
float half_(float z){ return 4.35 + sin(z*.047 + .6)*.35*pinch_(z); }
vec3 sky(vec3 r){ return mix(uLow, uTop, smoothstep(.0, .75, r.y)); }
`;
/** The face of the water: bends what is below, mirrors what is above, and carries foam. */
export class Water {
  readonly group = new THREE.Group(); readonly u = { tUnder: { value: null as THREE.Texture | null }, tDepth: { value: null as THREE.Texture | null }, uPx: { value: new THREE.Vector2() }, uTop: { value: live.top }, uLow: { value: live.low }, uNF: { value: new THREE.Vector2(0.1, 100) }, uSwirl: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uRise: { value: 1 } };
  private m: THREE.ShaderMaterial; private f: THREE.ShaderMaterial; private sheets = new Map<number, THREE.Mesh>(); private falls = new Map<number, THREE.Mesh>(); private fg: THREE.BufferGeometry;
  constructor() {
    this.m = mat('varying vec3 vW; void main(){ vW = (modelMatrix*vec4(position, 1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.); }', `uniform sampler2D tUnder, tDepth; uniform vec2 uPx, uNF; uniform vec3 uTop, uLow; uniform vec4 uSwirl[4]; varying vec3 vW; ${SHAPE}
      float lin(float d){ return uNF.x*uNF.y/(uNF.y - d*(uNF.y - uNF.x)); }
      void main(){
        vec2 q = vW.xz; float sz = -vW.z, bank = abs(vW.x - mid_(sz))/half_(sz), lip = smoothstep(3.6, .2, mod(sz, SPAN)); vec4 r = rip(q); vec2 g = ripSlope(q)*6.4; vec2 fl = vec2(0., -uTime*(.045 + lip*.05));
        vec2 sw = vec2(0.); float swf = 0.; for(int i = 0; i < 4; i++){ vec4 s = uSwirl[i]; if(s.w <= 0.) continue; vec2 d = q - s.xy; float l = length(d), e = smoothstep(s.z*1.25, s.z*.2, l)*s.w; float a = atan(d.y, d.x), sp = sin(a*3. + log(max(l, .05))*7. + uTime*11.); sw += (d/max(l, .05))*(e*.62 + e*sp*.38); swf += e*smoothstep(.72, 1., sp)*.62*smoothstep(.1, .5, l/s.z); }
        vec2 w1 = texture2D(tNoise, q*vec2(.17, .115) + fl).rg - .5, w2 = texture2D(tNoise, q*vec2(.39, .27) + fl*1.9 + .3).gb - .5, w3 = texture2D(tNoise, q*.9 + fl*3.1).ba - .5; float churn = smoothstep(4.5, .5, SPAN - mod(sz, SPAN)); vec2 w = w1*.62 + w2*.42 + w3*(.10 + lip*.3 + churn*.9);
        vec3 n = normalize(vec3(-g.x - w.x*.30 - sw.x, 1., -g.y - w.y*.30 - sw.y)); vec3 V = normalize(cameraPosition - vW); vec2 uv = gl_FragCoord.xy*uPx;
        float dz = lin(gl_FragCoord.z), th0 = lin(texture2D(tDepth, uv).r) - dz; vec2 off = vec2(n.x, -n.z)*.075*smoothstep(0., .8, th0); float th = lin(texture2D(tDepth, uv + off).r) - dz; if(th < 0.) { off = vec2(0.); th = th0; }
        vec3 c = texture2D(tUnder, uv + off).rgb; float nv = max(dot(n, V), 0.); vec3 R = reflect(-V, n); float F = clamp(.035 + .85*pow(1. - nv, 3.2), 0., 1.);
        float tree = smoothstep(.62, 1.02, bank + (texture2D(tNoise, q*.11 + n.xz*.18).r - .5)*.75); vec3 refl = mix(sky(R), uGround*1.1 + uSunCol*vec3(.012,.02,.006), tree*.8); float cloud = smoothstep(.46, .66, texture2D(tNoise, q*.035 + n.xz*.22 + uTime*.002).r); refl *= .8 + cloud*.75; c = mix(c, refl, F*(.85 + .5*cloud));
        vec3 H = normalize(uSun + V); float nh = max(dot(n, H), 0.), sh = shade(vW); c += uSunCol*uGlint*sh*min(pow(nh, 420.)*2.2 + pow(nh, 90.)*.08, .55); for(int i = 0; i < ${6}; i++){ vec4 l = uLamp[i]; if(l.w <= 0.) continue; vec3 d = l.xyz - vW; float dl = length(d); vec3 hh = normalize(d/dl + V); c += uLampCol*l.w*(pow(max(dot(n, hh), 0.), 60.)*1.3 + .02)/(1. + dl*dl*.35); }
        c += max(r.r, 0.)*uSky*.35 - max(-r.r, 0.)*c*.35; // the crest catches the sky, the trough is dark
        float tex = texture2D(tNoise, q*.62 + fl*3. + n.xz*.12).g*.6 + texture2D(tNoise, q*1.7 + fl*5.).b*.4; float shore = smoothstep(.34, .02, th)*smoothstep(.0, .015, th); float ft = SPAN - mod(sz, SPAN), pour = smoothstep(2.6, .2, ft)*smoothstep(5.2, 4., abs(vW.x)); float foam = clamp(r.b*1.15 + shore*.5 + swf*.75 + lip*.45 + pour*1.15, 0., 1.5); foam = smoothstep(.0, .55, foam - (1. - tex)*.85)*min(1., foam*1.4);
        c = mix(c, (uSunCol*.24*sh + uSky*.75)*(.78 + tex*.45), foam*.82); gl_FragColor = vec4(misty(c, vW), 1.);
      }`, this.u);
    this.f = mat('uniform float uRise; varying vec2 vU; varying vec3 vW; void main(){ vU = uv; vec3 p = position; float k = texture2D(tNoise, vec2(p.x*.09, .3)).r - .5; p.z += k*1.1*smoothstep(0., .4, 1. - uv.y); p.z += .07*sin(p.x*5. + uv.y*3. - uTime*9.)*(1. - uv.y); vW = (modelMatrix*vec4(p, 1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.); }', `uniform vec3 uTop, uLow; varying vec2 vU; varying vec3 vW; void main(){
        float v = 1. - vU.y, x = vW.x, run = sqrt(v + .03)*1.35; vec2 q = vec2(x*.27, run*.34 - uTime*.62); float a = texture2D(tNoise, q).r, b = texture2D(tNoise, vec2(x*.71, run*.52 - uTime*.93)).g, c = texture2D(tNoise, vec2(x*1.9, run*.7 - uTime*1.35)).b; float s = a*.42 + b*.36 + c*.26; float dens = smoothstep(.40, .66, s + v*.12 - .01);
        float sh = .5 + .5*shade(vW); vec3 deep = uDeep*2.2 + uSky*mix(.12, .30, v), white = uSunCol*.17*sh + uSky*.62; vec3 o = mix(deep, white*.72, dens*.85); o += white*smoothstep(.60, .74, s + v*.06)*.75; float gr = texture2D(tNoise, vec2(x*.16 + 3., run*.05 - uTime*.05)).r; o *= mix(.62, 1.15, smoothstep(.38, .62, gr)); float edge = smoothstep(4.75, 4.2, abs(x) + (b - .5)*.8), foot = smoothstep(.80, 1., v + (b - .5)*.25); o = mix(o, white*1.35, foot*.75); gl_FragColor = vec4(misty(o, vW), edge*mix(.72, 1., dens)*smoothstep(0., .04, vU.y + .02)*smoothstep(.01, .15, v)); }`, this.u, { transparent: true, side: THREE.DoubleSide });
    { const P: number[] = [], T: number[] = [], I: number[] = [], nx = 28, ny = 18; for (let j = 0; j <= ny; j++) { const t = j / ny; for (let i = 0; i <= nx; i++) { const x = (i / nx - 0.5) * 9.8, over = Math.max(0, t - 0.14) / 0.86; P.push(x, FALL_H * (1 - over ** 1.7) + (t < 0.14 ? 0.015 : 0) - over * 0.12, t < 0.14 ? -0.5 + t * 4 : 0.06 + 0.75 * Math.sqrt(over)); T.push(i / nx, 1 - t); } } for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; I.push(a, b, a + 1, a + 1, b, b + 1); } const g = (this.fg = new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); }
  }
  build(stage: number, withFall = true): void {
    if (!this.sheets.has(stage)) { const g = new THREE.PlaneGeometry(26, SPAN - 0.08); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, this.m); m.position.set(0, levelAt(stage * SPAN + 1), -(stage + 0.5) * SPAN); m.renderOrder = 4; m.frustumCulled = false; this.group.add(m); this.sheets.set(stage, m); }
    if (withFall && !this.falls.has(stage)) { const m = new THREE.Mesh(this.fg, this.f); m.position.set(0, levelAt(stage * SPAN + 1), -fallZ(stage)); m.renderOrder = 7; m.frustumCulled = false; this.group.add(m); this.falls.set(stage, m); }
  }
  keep(from: number, to: number): void { for (const l of [this.sheets, this.falls]) for (const [k, m] of l) if (k < from || k > to) { this.group.remove(m); if (l === this.sheets) m.geometry.dispose(); l.delete(k); } }
}
