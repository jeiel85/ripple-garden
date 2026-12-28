import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HAND, VIEW_W } from '../src/hand.ts';
import { Run } from '../src/sim/run.ts';
/** Rings closed in six seconds by a finger going round at a steady pace on a 412 px wide phone. */
function rings(rad: number, period: number): number { const u = (VIEW_W / 412) * HAND, r = new Run(3); r.aim = { x: 0, z: 6 }; const step = (): void => { r.foes.length = 0; r.step(); }; for (let i = 0; i < 60; i++) step(); r.events.length = 0; let n = 0, px = rad, py = 0; for (let i = 1; i <= 360; i++) { const a = (i / 60 / period) * Math.PI * 2, x = Math.cos(a) * rad, y = Math.sin(a) * rad; r.aim.x = Math.max(-4.6, Math.min(4.6, r.aim.x + (x - px) * u)); r.aim.z = Math.max(1.2, Math.min(14.2, r.aim.z + (y - py) * u * 1.12)); px = x; py = y; step(); n += r.events.filter((e) => e.t === 'ring').length; r.events.length = 0; } return n; }
test('circles of any comfortable size and pace close a ring almost every time round', () => { for (const rad of [30, 40, 50, 65]) for (const t of [0.5, 0.7, 1, 1.4]) assert.ok(rings(rad, t) >= Math.floor(6 / t) - 2, `${rad}px ${t}s: ${rings(rad, t)}`); });
