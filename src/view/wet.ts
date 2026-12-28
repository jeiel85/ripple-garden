import * as THREE from 'three';
import { SPAN } from '../sim/river.ts';

/** Height of every fall. The river is a staircase: its level depends only on how far up you are. */
export const FALL_H = 6;
export const levelAt = (simZ: number): number => FALL_H * Math.floor(simZ / SPAN + 1e-6);
export const LAMPS = 6;
const v3 = (x = 0, y = 0, z = 0): { value: THREE.Vector3 } => ({ value: new THREE.Vector3(x, y, z) });
/** Shared by every material: one change here is seen by the water, the bed, the fish and the trees alike. */
export const U = {
  uTime: { value: 0 }, uSun: v3(-0.45, 0.8, 0.35), uSunCol: v3(3, 2.7, 2.2), uSky: v3(0.5, 0.6, 0.7), uGround: v3(0.15, 0.16, 0.1), uDeep: v3(0.03, 0.14, 0.13), uAbs: v3(0.75, 0.24, 0.27), uGlint: { value: 1 }, uCau: { value: 1 }, uMist: v3(0.6, 0.7, 0.75), uMistK: { value: 0 }, uMistY: { value: 1e4 },
  tRip: { value: null as THREE.Texture | null }, uRip: { value: new THREE.Vector4(0, 0, 1, 1) }, uRipPx: { value: new THREE.Vector2() }, tNoise: { value: null as THREE.Texture | null },
  tShade: { value: null as THREE.Texture | null }, uShadeM: { value: new THREE.Matrix4() }, uShadeOn: { value: 0 }, uLamp: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, 0, 0, 0)) }, uLampCol: v3(1, 0.5, 0.16), uFlash: { value: 0 },
};
export const HEAD = /* glsl */ `
precision highp float; precision highp sampler2D;
uniform float uTime, uGlint, uCau, uMistK, uMistY, uShadeOn, uFlash; uniform vec3 uSun, uSunCol, uSky, uGround, uDeep, uAbs, uMist, uLampCol; uniform sampler2D tRip, tNoise, tShade; uniform vec4 uRip; uniform vec2 uRipPx; uniform mat4 uShadeM; uniform vec4 uLamp[${LAMPS}];
#define SPAN ${SPAN.toFixed(1)}
#define FALLH ${FALL_H.toFixed(2)}
float level(float wz){ return FALLH*floor(-wz/SPAN + 1e-5); }
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
vec2 ripUv(vec2 xz){ return (xz - uRip.xy)/uRip.zw; }
float inRip(vec2 uv){ vec2 e = smoothstep(vec2(0.), vec2(.04), uv)*smoothstep(vec2(1.), vec2(.96), uv); return e.x*e.y; }
/** Ripple height, and how strongly it bends light onto the bed. */
vec4 rip(vec2 xz){ vec2 uv = ripUv(xz); return texture2D(tRip, uv)*inRip(uv); }
vec2 ripSlope(vec2 xz){ vec2 uv = ripUv(xz); float k = inRip(uv); return vec2(texture2D(tRip, uv + vec2(uRipPx.x, 0.)).r - texture2D(tRip, uv - vec2(uRipPx.x, 0.)).r, texture2D(tRip, uv + vec2(0., uRipPx.y)).r - texture2D(tRip, uv - vec2(0., uRipPx.y)).r)*k; }
float focus(vec2 xz){ vec2 uv = ripUv(xz); vec2 d = uRipPx*1.6; float c = texture2D(tRip, uv).r; float s = texture2D(tRip, uv + vec2(d.x, 0.)).r + texture2D(tRip, uv - vec2(d.x, 0.)).r + texture2D(tRip, uv + vec2(0., d.y)).r + texture2D(tRip, uv - vec2(0., d.y)).r; return (c*4. - s)*inRip(uv); }
/** The moving net of light under shallow water. */
float caustic(vec2 p, float depth){
  vec2 q = p + vec2(0., uTime*.32); float a = texture2D(tNoise, q*.085 + vec2(uTime*.011, 0.)).r, b = texture2D(tNoise, q*.071 - vec2(uTime*.013, uTime*.004) + .37).r, c = texture2D(tNoise, q*.19 + vec2(-uTime*.021, .11)).g, d = texture2D(tNoise, q*.17 + vec2(uTime*.018, .61)).g;
  float s = mix(17., 8., clamp(depth*.4, 0., 1.)), l = exp(-abs(a - b)*s*1.7)*.9 + exp(-abs(c - d)*s)*.55; return l*l*1.55*uCau + clamp(focus(p)*15., -.5, 2.6);
}
float shade(vec3 w){
  float big = texture2D(tNoise, w.xz*.021 + vec2(uTime*.0016, 0.)).r, s = mix(.62, 1., smoothstep(.40, .58, big)); if(uShadeOn < .5) return s;
  vec4 q = uShadeM*vec4(w, 1.); vec3 c = q.xyz*.5 + .5; if(any(lessThan(c, vec3(.01))) || any(greaterThan(c, vec3(.99)))) return s; float o = 0.; for(int i = 0; i < 4; i++){ vec2 j = vec2(float(i & 1) - .5, float(i >> 1) - .5)*.0022; o += step(c.z - .004, textureLod(tShade, c.xy + j, 0.).r); } return s*mix(.2, 1., o*.25);
}
vec3 lamps(vec3 w, vec3 n){ vec3 c = vec3(0.); for(int i = 0; i < ${LAMPS}; i++){ vec4 l = uLamp[i]; if(l.w <= 0.) continue; vec3 d = l.xyz - w; float r = length(d); c += uLampCol*l.w*(.35 + .65*max(dot(n, d/max(r, .01)), 0.))/(1. + r*r*1.5); } return c; }
/** Light dims and turns to the colour of the water on its way down and back. */
vec3 submerge(vec3 c, float depth){ vec3 T = exp(-uAbs*max(depth, 0.)*1.25); return c*T + uDeep*(1. - T); }
vec3 misty(vec3 c, vec3 w){ float k = uMistK*smoothstep(uMistY + 9., uMistY - 3., w.y)*.9; return mix(c, uMist, clamp(k, 0., .92)); }
`;
/** Anything solid: lit by sun, sky and lamps, wet and sunken below the river, dry above it. */
export const SOLID = /* glsl */ `
vec3 solid(vec3 alb, vec3 n, vec3 w, float gloss, float ao, float thin){
  float d = level(w.z) - w.y, wet = smoothstep(-.12, .02, d), sh = shade(w); vec3 V = normalize(cameraPosition - w); alb = mix(alb, alb*alb*.7 + alb*.36, wet*.75); gloss = max(gloss, wet*.6*smoothstep(.03, -.06, d));
  float nl = max(dot(n, uSun), 0.), wrap = max((dot(n, uSun) + thin)/(1. + thin), 0.); float cau = 1.;
#ifndef DRY
  if(d > .02) cau = .62 + caustic(w.xz, d);
#endif
  vec3 sun = uSunCol*sh*cau;
  vec3 c = alb*(sun*mix(nl, wrap, thin) + mix(uGround, uSky, n.y*.5 + .5)*ao + lamps(w, n)); vec3 H = normalize(uSun + V); c += uSunCol*sh*gloss*pow(max(dot(n, H), 0.), 48.)*.7 + uSky*gloss*pow(1. - max(dot(n, V), 0.), 4.)*.5;
  return d > .03 ? submerge(c, d) : misty(c, w);
}
`;
export const mat = (vertex: string, fragment: string, uniforms: Record<string, THREE.IUniform> = {}, o: Partial<THREE.ShaderMaterialParameters> = {}): THREE.ShaderMaterial => new THREE.ShaderMaterial({ vertexShader: HEAD + vertex, fragmentShader: HEAD + SOLID + fragment, uniforms: { ...U, ...uniforms }, ...o });

/** Loads the painted surfaces once. */
export class Paints {
  private l = new THREE.TextureLoader(); private all = new Map<string, THREE.Texture>(); private jobs: Promise<unknown>[] = []; private aniso: number;
  constructor(aniso: number) { this.aniso = aniso; }
  get(n: string, o: { repeat?: boolean; srgb?: boolean; mip?: boolean } = {}): THREE.Texture {
    let t = this.all.get(n); if (t) return t; let done!: (v: unknown) => void, fail!: (e: unknown) => void; this.jobs.push(new Promise((a, b) => { done = a; fail = b; })); t = this.l.load(`tex/${n}.webp`, done, undefined, fail);
    if (o.repeat !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = o.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = this.aniso; if (o.mip === false) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } this.all.set(n, t); return t;
  }
  ready(): Promise<unknown> { return Promise.all(this.jobs); }
}
