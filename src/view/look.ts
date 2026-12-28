import * as THREE from 'three';
import { U } from './wet.ts';
type C = [number, number, number];
/** The season and hour of each reach. `leaf`: which clump the trees wear; `fall`: what drifts on the water. */
export interface Mood { sun: C; dir: C; sky: C; ground: C; deep: C; abs: C; glint: number; cau: number; mist: C; mistK: number; top: C; low: C; grass: C; bed: C; leaf: number[]; tint: C; drift: 'petal' | 'leaf' | 'maple' | 'none'; rain: number; lamps: number; bloom: number; pads: number; sat: number }
const base = { mistK: 0, rain: 0, lamps: 0, bloom: 0.5, pads: 0.3, sat: 1.06 };
export const MOODS: Mood[] = [
  { ...base, sun: [3.5, 3.0, 2.35], dir: [-0.5, 0.78, 0.3], sky: [0.42, 0.53, 0.62], ground: [0.13, 0.15, 0.09], deep: [0.018, 0.125, 0.115], abs: [0.8, 0.22, 0.27], glint: 1, cau: 1, mist: [0.8, 0.8, 0.8], top: [0.34, 0.55, 0.78], low: [0.95, 0.8, 0.78], grass: [0.7, 0.72, 0.6], bed: [1, 0.98, 0.92], leaf: [0, 0, 0, 1], tint: [0.52, 0.47, 0.48], drift: 'petal' },
  { ...base, sun: [3.9, 3.5, 2.5], dir: [-0.25, 0.92, 0.2], sky: [0.36, 0.5, 0.5], ground: [0.12, 0.17, 0.07], deep: [0.012, 0.11, 0.07], abs: [0.95, 0.27, 0.42], glint: 0.9, cau: 1.1, mist: [0.7, 0.8, 0.6], top: [0.25, 0.5, 0.68], low: [0.75, 0.9, 0.62], grass: [0.56, 0.7, 0.46], bed: [0.72, 0.82, 0.58], leaf: [1], tint: [0.46, 0.58, 0.42], drift: 'leaf', pads: 1 },
  { ...base, sun: [0.75, 0.85, 1.0], dir: [-0.3, 0.9, 0.1], sky: [0.42, 0.5, 0.58], ground: [0.1, 0.13, 0.12], deep: [0.02, 0.075, 0.095], abs: [0.8, 0.32, 0.28], glint: 0.3, cau: 0.12, mist: [0.42, 0.5, 0.56], mistK: 0.1, top: [0.38, 0.45, 0.52], low: [0.62, 0.68, 0.72], grass: [0.55, 0.72, 0.55], bed: [0.75, 0.82, 0.86], leaf: [1, 3], tint: [0.5, 0.66, 0.58], drift: 'leaf', rain: 1, bloom: 0.42, sat: 0.94 },
  { ...base, sun: [4.0, 2.35, 1.05], dir: [-0.72, 0.5, -0.25], sky: [0.42, 0.38, 0.42], ground: [0.17, 0.11, 0.06], deep: [0.03, 0.088, 0.075], abs: [0.62, 0.27, 0.36], glint: 0.85, cau: 0.9, mist: [0.9, 0.6, 0.35], mistK: 0.03, top: [0.42, 0.42, 0.55], low: [1.25, 0.72, 0.34], grass: [1.15, 0.85, 0.45], bed: [1.05, 0.9, 0.74], leaf: [2, 2, 2, 3], tint: [0.72, 0.7, 0.66], drift: 'maple', bloom: 0.55 },
  { ...base, sun: [0.55, 0.75, 1.2], dir: [0.35, 0.8, -0.35], sky: [0.055, 0.085, 0.17], ground: [0.03, 0.035, 0.05], deep: [0.004, 0.018, 0.045], abs: [0.7, 0.35, 0.22], glint: 0.45, cau: 0.45, mist: [0.05, 0.08, 0.15], mistK: 0.05, top: [0.012, 0.025, 0.075], low: [0.07, 0.09, 0.17], grass: [0.6, 0.75, 0.9], bed: [0.7, 0.8, 1], leaf: [3, 1], tint: [0.6, 0.75, 0.95], drift: 'petal', lamps: 1, bloom: 0.8, sat: 1.1 },
  { ...base, sun: [3.7, 2.1, 0.95], dir: [0.3, 0.55, -0.6], sky: [0.3, 0.27, 0.42], ground: [0.1, 0.075, 0.09], deep: [0.014, 0.055, 0.085], abs: [0.6, 0.3, 0.26], glint: 0.8, cau: 0.7, mist: [0.72, 0.5, 0.48], mistK: 0.1, top: [0.2, 0.17, 0.4], low: [1.5, 0.75, 0.35], grass: [0.75, 0.75, 0.6], bed: [0.82, 0.8, 0.86], leaf: [3], tint: [0.8, 0.88, 0.8], drift: 'none', bloom: 0.7 },
];
export const live = { top: new THREE.Vector3(), low: new THREE.Vector3(), grass: new THREE.Vector3(1, 1, 1), bed: new THREE.Vector3(1, 1, 1), rain: 0, lamps: 0, bloom: 0.5, sat: 1 };
/** Moves the light of the whole world towards a mood; k = 1 jumps there. */
export function moodTo(m: Mood, k: number): void {
  const t = new THREE.Vector3(), go = (v: THREE.Vector3, c: C): void => { v.lerp(t.set(...c), k); };
  go(U.uSunCol.value, m.sun); go(U.uSky.value, m.sky); go(U.uGround.value, m.ground); go(U.uDeep.value, m.deep); go(U.uAbs.value, m.abs); go(U.uMist.value, m.mist); go(live.top, m.top); go(live.low, m.low); go(live.grass, m.grass); go(live.bed, m.bed);
  U.uSun.value.lerp(t.set(...m.dir).normalize(), k).normalize(); U.uGlint.value += (m.glint - U.uGlint.value) * k; U.uCau.value += (m.cau - U.uCau.value) * k; U.uMistK.value += (m.mistK - U.uMistK.value) * k; live.rain += (m.rain - live.rain) * k; live.lamps += (m.lamps - live.lamps) * k; live.bloom += (m.bloom - live.bloom) * k; live.sat += (m.sat - live.sat) * k;
}
