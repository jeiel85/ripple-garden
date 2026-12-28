import assert from 'node:assert/strict';
import test from 'node:test';
import { hold, LAST, SHARE } from '../src/meta/heat.ts';

const run = (from: number, room: number, status = 0, n = 9): number => { let s = from; for (let i = 0; i < n; i++) s = hold(s, { room, status }); return s; };
test('a cool phone is never held back', () => { for (const room of [0, 0.5, 0.85]) assert.equal(run(0, room), 0); });
test('holding back climbs one step at a time and stops where the heat says', () => { assert.equal(hold(0, { room: 0.99, status: 0 }), 1); assert.equal(run(0, 0.87), 1); assert.equal(run(0, 0.92), 2); assert.equal(run(0, 0.97), 3); assert.equal(run(0, 1.2), LAST); });
test('fewer pictures are kept for the moment before the phone slows itself down', () => { for (const room of [0.86, 0.93, 0.99]) assert.ok(run(0, room) < LAST); assert.equal(run(0, 1), LAST); assert.equal(run(LAST, 0.95), LAST); assert.equal(run(LAST, 0.91), LAST - 1); });
test('it does not flicker around a step', () => { let s = 0, moves = 0; for (let i = 0; i < 40; i++) { const n = hold(s, { room: i % 2 ? 0.87 : 0.84, status: 0 }); if (n !== s) moves++; s = n; } assert.equal(moves, 1); });
test('it lets go once the phone is clearly cooler', () => { assert.equal(run(LAST, 0.5), 0); assert.equal(run(1, 0.8), 1); });
test('a phone that only knows its status is still looked after', () => { assert.equal(run(0, NaN, 1), 0); assert.equal(run(0, NaN, 2), 2); assert.equal(run(0, NaN, 3), LAST); assert.equal(run(LAST, NaN, 1), LAST); assert.equal(run(LAST, NaN, 0), 0); });
test('every step has a size, and none grows', () => { assert.equal(SHARE.length, LAST + 1); SHARE.forEach((v, i) => assert.ok(v > 0.5 && v <= (SHARE[i - 1] ?? 1))); });
