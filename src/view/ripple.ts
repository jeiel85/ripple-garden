import * as THREE from 'three';
import { U } from './wet.ts';
const MAX = 28, HZ = 60;
/** Real ripples: a height field that follows the camera and is stirred by whatever touches the water. r height, g speed, b foam. */
export class Ripples {
  readonly w: number; readonly h: number; readonly W = 14.4; readonly H: number; private a: THREE.WebGLRenderTarget; private b: THREE.WebGLRenderTarget; private m: THREE.ShaderMaterial; private s = new THREE.Scene(); private c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private at = { x: 1e9, z: 1e9 }; private queue: number[][] = []; private acc = 0; flow = 0.4;
  constructor(w = 192, rows = 2.1) {
    this.w = w; this.h = Math.round(w * rows); this.H = (this.W * this.h) / w; const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping } as const; this.a = new THREE.WebGLRenderTarget(this.w, this.h, o); this.b = new THREE.WebGLRenderTarget(this.w, this.h, o);
    this.m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, px: { value: new THREE.Vector2(1 / this.w, 1 / this.h) }, shift: { value: new THREE.Vector2() }, drops: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) }, foam: { value: new Float32Array(MAX) }, n: { value: 0 }, size: { value: new THREE.Vector2(this.W, this.H) }, flow: { value: 0 } },
      vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `precision highp float; varying vec2 v; uniform sampler2D t; uniform vec2 px, shift, size; uniform vec4 drops[${MAX}]; uniform float foam[${MAX}]; uniform int n; uniform float flow;
      void main(){ vec2 u = v + shift; vec4 c = texture2D(t, u); bool out_ = u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.; float l = texture2D(t, u - vec2(px.x, 0.)).r, r = texture2D(t, u + vec2(px.x, 0.)).r, d = texture2D(t, u - vec2(0., px.y)).r, e = texture2D(t, u + vec2(0., px.y)).r, dg = texture2D(t, u + px).r + texture2D(t, u - px).r + texture2D(t, u + vec2(px.x, -px.y)).r + texture2D(t, u + vec2(-px.x, px.y)).r;
        float avg = (l + r + d + e)*.2 + dg*.05; float g = (c.g + (avg - c.r)*.62)*.986, h = (c.r + g)*.997; float f = texture2D(t, u - vec2(0., flow*px.y)).b; f = max(0., f*.978 - .0012);
        for(int i = 0; i < ${MAX}; i++){ if(i >= n) break; vec4 q = drops[i]; vec2 k = (v - q.xy)*size; float w = exp(-dot(k, k)/(q.z*q.z)); h += q.w*w; f += foam[i]*w; }
        if(out_) { h = 0.; g = 0.; f = 0.; } vec2 ed = smoothstep(vec2(0.), px*6., v)*smoothstep(vec2(1.), 1. - px*6., v); float k = mix(.86, 1., ed.x*ed.y); gl_FragColor = vec4(clamp(h, -1.2, 1.2)*k, g*k, min(f, 1.6), 1.); }` });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.m); q.frustumCulled = false; this.s.add(q); U.uRipPx.value.set(1 / this.w, 1 / this.h);
  }
  /** Touches the water at a river position. */
  drop(x: number, simZ: number, r: number, power: number, foam = 0): void { if (this.queue.length < 400) this.queue.push([x, -simZ, r, power, foam]); }
  clear(): void { this.at.x = 1e9; this.queue.length = 0; }
  step(gl: THREE.WebGLRenderer, dt: number, cx: number, simZ: number): void {
    const cell = this.W / this.w, gx = Math.round((cx - this.W / 2) / cell), gz = Math.round((-simZ - this.H / 2) / cell); this.acc = Math.min(3 / HZ, this.acc + dt); const u = this.m.uniforms, old = gl.getRenderTarget(); let first = true; if (this.acc < 1 / HZ && this.at.x < 1e8) return;
    while (this.acc >= 1 / HZ || first) {
      this.acc = Math.max(0, this.acc - 1 / HZ); const far = this.at.x > 1e8, sx = far ? 9 : (gx - this.at.x) / this.w, sz = far ? 9 : (gz - this.at.z) / this.h; u.shift.value.set(first ? sx : 0, first ? sz : 0); this.at.x = gx; this.at.z = gz; const ox = gx * cell, oz = gz * cell, l = this.queue.splice(0, MAX); let n = 0;
      for (const q of l) { const x = (q[0] - ox) / this.W, z = (q[1] - oz) / this.H; if (x < -0.1 || x > 1.1 || z < -0.1 || z > 1.1) continue; (u.drops.value as THREE.Vector4[])[n].set(x, z, q[2], q[3]); (u.foam.value as Float32Array)[n] = q[4]; n++; }
      u.n.value = n; u.t.value = this.a.texture; u.flow.value = this.flow; gl.setRenderTarget(this.b); gl.render(this.s, this.c); [this.a, this.b] = [this.b, this.a]; first = false; if (this.acc < 1 / HZ) break;
    }
    gl.setRenderTarget(old); U.tRip.value = this.a.texture; U.uRip.value.set(gx * cell, gz * cell, this.W, this.H);
  }
}
