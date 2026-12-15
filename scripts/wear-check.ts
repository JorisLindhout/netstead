// Run with node --import tsx scripts/wear-check.ts
import assert from 'node:assert/strict';
import { WEAR } from '../src/config/wear';
import { encode, restore } from '../src/session';
import { digitalGrade, roadGrade, tickDigitalWear, tickRoadWear } from '../src/sim/wear';
import { World } from '../src/sim/world';
import { newLiving } from '../src/sim/living';

const w = new World(7);
w.living = newLiving();
const hub = [...w.buildings.values()].find((b) => b.kind === 'hub')!;
const start = w.junctions.get(hub.door)!;
const busyEnd = { q: 3, r: 1 };
const quietEnd = { q: 0, r: 3 };
for (const h of [start, { q: 1, r: 1 }, { q: 2, r: 1 }, busyEnd, { q: 0, r: 2 }, quietEnd]) {
  const tile = w.tile(h)!;
  tile.patch = null;
  tile.land = 0;
}
assert.equal(w.buildPath([start, { q: 1, r: 1 }, { q: 2, r: 1 }, busyEnd]), null);
assert.equal(w.buildPath([start, { q: 0, r: 2 }, quietEnd]), null);
const busy = [...w.segments.values()].find((s) => s.path.some((p) => p.q === 2 && p.r === 1))!;
const quiet = [...w.segments.values()].find((s) => s.path.some((p) => p.q === 0 && p.r === 2))!;

assert.equal(digitalGrade(0), 0);
assert.equal(digitalGrade(WEAR.digital.conditionedAt), 1);
assert.equal(digitalGrade(WEAR.digital.hardenedAt), 2);
assert.equal(roadGrade(0), 0);
assert.equal(roadGrade(WEAR.road.packedAt), 1);
assert.equal(roadGrade(WEAR.road.pavedAt), 2);

w.living.links.set(busy.id, { capacity: 16, load: 14, redundant: false });
w.living.links.set(quiet.id, { capacity: 16, load: 0, redundant: false });
for (let i = 0; i < WEAR.digital.hardenedAt + 20; i++) tickDigitalWear(w, 1);
assert.equal(digitalGrade(busy.digitalWear), 2, 'busy digital corridor should harden');
assert.equal(digitalGrade(quiet.digitalWear), 0, 'quiet spur stays basic fiber');

busy.carrier.moving = true;
busy.carrier.load = [{ id: 1, good: 'hardware', dest: hub.id, nextSeg: -1, waited: 0 }];
quiet.carrier.moving = false;
quiet.carrier.load = [];
quiet.carrier.state = 'idle';
for (let i = 0; i < WEAR.road.pavedAt + 20; i++) tickRoadWear(w, 1);
assert.equal(roadGrade(busy.roadWear), 2, 'freight corridor should pave');
assert.equal(roadGrade(quiet.roadWear), 0, 'cargo-quiet spur stays dirt');

const snapshot = encode(w);
const clone = new World(7);
restore(clone, snapshot);
const restored = clone.segments.get(busy.id)!;
assert.equal(digitalGrade(restored.digitalWear), 2);
assert.equal(roadGrade(restored.roadWear), 2);

const legacy = JSON.parse(snapshot) as {
  segments: { entriesMap: [number, Record<string, unknown>][] };
};
for (const [, link] of legacy.segments.entriesMap) {
  delete link.digitalWear;
  delete link.roadWear;
}
const migrated = new World(7);
restore(migrated, JSON.stringify(legacy));
for (const link of migrated.segments.values()) {
  assert.equal(link.digitalWear, 0);
  assert.equal(link.roadWear, 0);
}

console.log('wear-check ok');
