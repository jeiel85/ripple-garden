import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fallZ } from '../src/sim/river.ts';
import type { Run } from '../src/sim/run.ts';
import { School } from '../src/view/school.ts';

/** Three fish at the foot of the first fall; the last one is still in the middle of a playful hop when its turn comes. */
function climb(seconds: number): { splashes: number; drops: number; school: School } {
  const seen = { splashes: 0, drops: 0 }, mesh = { n: 0, add: () => {} }, fx = { splash: () => { seen.splashes++; }, add: () => {} }, rip = { drop: () => { seen.drops++; } };
  const school = new School(mesh as never, rip as never, fx as never), F = fallZ(0), fish = [0, 1, 2].map((id) => ({ id, look: 0, seed: 0.3 * id, named: false }));
  const run = { phase: 'leap', stage: 0, pt: -1, n: 3, cam: F - 10, fish, shoals: [], lead: { x: 0, z: F - 2, vx: 0, vz: 0 }, slot: (i: number) => ({ x: i - 1, z: F - 3, dx: 0, dz: 1 }), leaps: () => fish.map((f) => ({ id: f.id, at: 0.05 * f.id, ok: true })) };
  const dt = 1 / 60; school.update(run as unknown as Run, 0, 0, { x: 0, z: 0 }); const hop = school.bodies.get(2)!; hop.air = true; hop.up = false; hop.vy = 4; run.pt = 0; seen.splashes = seen.drops = 0;
  for (let t = 0; t < seconds; t += dt) { run.pt += dt; school.update(run as unknown as Run, dt, t, { x: 0, z: 0 }); } return { ...seen, school };
}
test('a fish that has cleared the fall lands once and swims on', () => {
  const short = climb(1.6), long = climb(4), F = fallZ(0); assert.equal(short.splashes, 6, 'one splash up and one down for each of three fish'); assert.equal(long.splashes, short.splashes, 'nothing more after landing');
  for (const b of long.school.bodies.values()) { assert.ok(b.z > F, 'it is above the fall'); assert.equal(b.air, false); }
});
