import * as THREE from 'three';

const QUAD_V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
/** Bright colour in half the memory, where the GPU can draw into it. It has no alpha, and nothing here reads any. */
export const light = (gl: THREE.WebGLRenderer): { type: THREE.TextureDataType; format: THREE.PixelFormat } => gl.extensions.has('EXT_color_buffer_float') ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } : { type: THREE.HalfFloatType, format: THREE.RGBAFormat };
const quadGeo = new THREE.PlaneGeometry(2, 2);

export interface Shock { x: number; y: number; t: number; dur: number; power: number }

/** Renders the scene in high range, then bloom, lens and film. */
export class Post {
  readonly u = {
    tScene: { value: null as THREE.Texture | null }, tBloom: { value: null as THREE.Texture | null }, uRes: { value: new THREE.Vector2() }, uTime: { value: 0 }, uAspect: { value: 1 },
    uBloom: { value: 0.5 }, uVig: { value: 0.55 }, uGrain: { value: 0.02 }, uWobble: { value: 0.0012 }, uAberr: { value: 0 }, uSpeed: { value: 0 }, uFlash: { value: 0 }, uRed: { value: 0 }, uFocus: { value: new THREE.Vector2(0.5, 0.5) },
    uShock: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uRays: { value: 0 }, uRayCol: { value: new THREE.Color() }, uRayTop: { value: 9 }, uSat: { value: 1 }, uFrenzy: { value: 0 }, uDim: { value: 0 }, uScroll: { value: 0 },
  };
  private gl: THREE.WebGLRenderer; private rt!: THREE.WebGLRenderTarget; private down: THREE.WebGLRenderTarget[] = []; private up: THREE.WebGLRenderTarget[] = [];
  private scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private quad: THREE.Mesh;
  private mDown: THREE.ShaderMaterial; private mUp: THREE.ShaderMaterial; private mOut: THREE.ShaderMaterial; shocks: Shock[] = []; samples = 4;
  constructor(gl: THREE.WebGLRenderer) {
    this.gl = gl;
    this.mDown = new THREE.ShaderMaterial({ vertexShader: QUAD_V, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } }, depthTest: false, depthWrite: false, fragmentShader: `
      varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float first;
      vec3 s(vec2 o){ vec3 c = min(texture2D(t, vUv + o*px).rgb, vec3(40.)); if(first > .5){ float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.75, 1.9, l); c /= 1. + l*.12; } return c; }
      void main(){ vec3 c = s(vec2(0.))*.25; c += (s(vec2(-1.,-1.)) + s(vec2(1.,-1.)) + s(vec2(-1.,1.)) + s(vec2(1.,1.)))*.125; c += (s(vec2(-2.,0.)) + s(vec2(2.,0.)) + s(vec2(0.,-2.)) + s(vec2(0.,2.)))*.0625; gl_FragColor = vec4(c, 1.); }` });
    this.mUp = new THREE.ShaderMaterial({ vertexShader: QUAD_V, uniforms: { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, depthTest: false, depthWrite: false, fragmentShader: `
      varying vec2 vUv; uniform sampler2D t, b; uniform vec2 px; uniform float k;
      void main(){ vec3 c = texture2D(t, vUv).rgb*4.; c += (texture2D(t, vUv+vec2(px.x,0.)).rgb + texture2D(t, vUv-vec2(px.x,0.)).rgb + texture2D(t, vUv+vec2(0.,px.y)).rgb + texture2D(t, vUv-vec2(0.,px.y)).rgb)*2.;
      c += texture2D(t, vUv+px).rgb + texture2D(t, vUv-px).rgb + texture2D(t, vUv+vec2(px.x,-px.y)).rgb + texture2D(t, vUv+vec2(-px.x,px.y)).rgb; gl_FragColor = vec4(texture2D(b, vUv).rgb + c/16.*k, 1.); }` });
    this.mOut = new THREE.ShaderMaterial({ vertexShader: QUAD_V, uniforms: this.u, depthTest: false, depthWrite: false, fragmentShader: `
      varying vec2 vUv; uniform sampler2D tScene, tBloom; uniform vec2 uRes, uFocus; uniform float uTime, uAspect, uBloom, uVig, uGrain, uWobble, uAberr, uSpeed, uFlash, uRed, uRays, uRayTop, uSat, uFrenzy, uDim, uScroll; uniform vec4 uShock[4]; uniform vec3 uRayCol;
      float h(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
      float n(float x){ float i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(h(vec2(i,3.)), h(vec2(i+1.,3.)), f); }
      vec3 film(vec3 x){ x *= .92; vec3 a = x*(2.51*x + .03), b = x*(2.43*x + .59) + .14; return clamp(a/b, 0., 1.); }
      void main(){
        vec2 uv = vUv, asp = vec2(uAspect, 1.); vec2 off = vec2(sin(uv.y*21. + uTime*1.7), cos(uv.x*17. + uTime*1.3))*uWobble; float ring = 0.;
        for(int i=0;i<4;i++){ vec4 s = uShock[i]; if(s.w <= 0.) continue; vec2 d = (uv - s.xy)*asp; float r = length(d), w = exp(-pow((r - s.z)/.05, 2.)); off -= d/max(r,.001)*w*s.w/asp; ring += w*s.w; }
        uv += off; vec2 c0 = uv - uFocus; vec3 c; float ab = uAberr + ring*.25;
        if(uSpeed > .01){ c = vec3(0.); float j = h(gl_FragCoord.xy*.37 + fract(uTime)); for(int i=0;i<6;i++){ float k = (float(i) + j)/6.*uSpeed*.045*smoothstep(.06,.75,length(c0*asp)); c += texture2D(tScene, uv - c0*k).rgb; } c /= 6.; } else c = texture2D(tScene, uv).rgb;
        if(ab > .0005){ c.r = texture2D(tScene, uv - c0*ab).r; c.b = texture2D(tScene, uv + c0*ab).b; }
        c += texture2D(tBloom, uv).rgb*uBloom;
        if(uRays > .004){ vec2 q = (vUv - .5)*asp; q.y = vUv.y - 1.; float a = q.x + q.y*.36 + .06*sin(uTime*.07); float r = n(a*9. + uTime*.09)*n(a*23. - uTime*.13 + 7.) + .5*n(a*47. + uTime*.2)*n(a*13. + 3.); r = smoothstep(.22, .95, r); c += uRayCol*r*uRays*smoothstep(uRayTop + .01, uRayTop - .03, vUv.y)*exp(q.y*1.55)*(.75 + .25*sin(uTime*.6 + a*8.)); }
        float g = dot(c, vec3(.25,.62,.13)); c = mix(vec3(g), c, uSat); c = mix(c, c*vec3(1.3,1.02,.72) + vec3(.02,.006,0.), uFrenzy*.55);
        vec2 v = (vUv - .5)*vec2(min(uAspect,1.)*1.25 + .1, 1.); float vig = smoothstep(.25, .95, length(v)); c *= 1. - uVig*vig; c += vec3(1.,.05,.02)*uRed*(.06 + vig*.75); c = mix(c, vec3(1.,.97,.9)*2.2, uFlash); c *= 1. - uDim;
        c = film(c); c = pow(c, vec3(1./2.2)); c = mix(c, c*c*(3.-2.*c), .22); c += (h(gl_FragCoord.xy + fract(uTime*7.)*91.) - .5)*uGrain; gl_FragColor = vec4(c, 1.);
      }` });
    this.quad = new THREE.Mesh(quadGeo, this.mOut); this.quad.frustumCulled = false; this.scene.add(this.quad);
  }
  resize(w: number, h: number): void {
    const o = { ...light(this.gl), minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false } as const;
    this.rt?.dispose(); for (const r of [...this.down, ...this.up]) r.dispose();
    this.rt = new THREE.WebGLRenderTarget(w, h, { ...o, depthBuffer: true, samples: this.samples }); this.down = []; this.up = [];
    let a = Math.max(2, w >> 1), b = Math.max(2, h >> 1);
    for (let i = 0; i < 5; i++) { this.down.push(new THREE.WebGLRenderTarget(a, b, o)); if (i < 4) this.up.push(new THREE.WebGLRenderTarget(a, b, o)); a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); }
    this.u.uRes.value.set(w, h); this.u.uAspect.value = w / h;
  }
  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void { this.quad.material = m; this.gl.setRenderTarget(to); this.gl.render(this.scene, this.cam); }
  render(scene: THREE.Scene, cam: THREE.Camera): void {
    const gl = this.gl; gl.setRenderTarget(this.rt); gl.clear(); gl.render(scene, cam);
    let src: THREE.Texture = this.rt.texture;
    for (let i = 0; i < 5; i++) { const d = this.down[i], u = this.mDown.uniforms; u.t.value = src; u.first.value = i === 0 ? 1 : 0; u.px.value.set(0.5 / d.width, 0.5 / d.height); this.pass(this.mDown, d); src = d.texture; }
    for (let i = 3; i >= 0; i--) { const d = this.up[i], u = this.mUp.uniforms; u.t.value = src; u.b.value = this.down[i].texture; u.px.value.set(1 / d.width * 1.2, 1 / d.height * 1.2); u.k.value = 0.95; this.pass(this.mUp, d); src = d.texture; }
    this.u.tScene.value = this.rt.texture; this.u.tBloom.value = src;
    for (let i = 0; i < 4; i++) { const s = this.shocks[i], v = this.u.uShock.value[i]; if (s) { const p = s.t / s.dur; v.set(s.x, s.y, p * 0.75 * (0.6 + s.power * 0.5), 0.045 * s.power * (1 - p) ** 1.6); } else v.set(0, 0, 0, 0); }
    this.pass(this.mOut, null);
  }
  step(dt: number): void { for (const s of this.shocks) s.t += dt; this.shocks = this.shocks.filter((s) => s.t < s.dur); if (this.shocks.length > 4) this.shocks.splice(0, this.shocks.length - 4); }
}
