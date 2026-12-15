// Run with node --import tsx scripts/town-check.ts. No browser or storage access.
import assert from 'node:assert/strict';
import { campaignReady } from '../src/ui/objectives';
import { townDemo } from '../src/dev/town';
import { distance } from '../src/hex';
import { encode, History, restore } from '../src/session';
import { acquisition, settlePlot } from '../src/sim/growth';
import { World } from '../src/sim/world';

function advance(w: World, seconds: number) {
  for (let i = 0; i < seconds * 30; i++) w.tick(1 / 30);
  assert(!w.lost);
}

function opening(seed: number) {
  const w = new World(seed);
  assert.equal(
    w.buildPath([
      { q: 0, r: 1 },
      { q: 1, r: 1 },
    ]),
    null,
  );
  return w;
}

// Recreate a pre-expansion save without taking a dependency on generated map geometry.
const original = opening(7);
advance(original, 8);
const legacy = JSON.parse(encode(original));
delete legacy.schemaVersion;
delete legacy.living;
const migrated = new World(original.seed);
restore(migrated, JSON.stringify(legacy));
assert.deepEqual(migrated.tiles, original.tiles);
assert.deepEqual(migrated.segments, original.segments);
assert.equal(migrated.living.clients.size, 0);
assert(migrated.living.nextGrowth > migrated.time);
advance(migrated, 48);
assert(migrated.living.online > 0);

// The very first connected street can grow without a demo or explicit client placement.
for (const seed of [7, 42, 99, 1234]) {
  const w = opening(seed);
  advance(w, 30);
  const [survey] = w.living.clients.values();
  assert(survey && survey.age < 16);
  assert.equal(w.living.population, 0);
  advance(w, 39);
  assert(w.living.online > 0 && w.living.income > 0);
  for (const client of w.living.clients.values()) {
    const t = w.tile(client)!;
    assert.deepEqual(t.occ, { kind: 'client', id: client.id });
    assert.equal(t.patch, null);
    assert.equal(t.land, client.land);
    assert([...w.junctions.values()].some((j) => distance(j, client) <= 2));
    assert(w.canPlace('cache', client));
    assert(w.placeJunction(client));
    assert.equal(w.pathStep(client), 'blocked');
    assert.throws(() => settlePlot(w, t, 'shop'));
  }
}

// Reject unaffordable relocation without changing land or the undo stack.
const w = opening(7);
advance(w, 69);
const [first, neighbor] = w.living.clients.values();
assert(distance(first, neighbor) <= 2);
const history = new History(w);
const clear = { type: 'clear', at: { q: first.q, r: first.r } } as const;
const price = acquisition(first);
assert(price > 0);
w.living.balance = 0;
assert(history.execute(clear));
assert(!history.rewind());
assert(w.living.clients.has(first.id));
w.living.balance = price;
const before = encode(w);
const satisfaction = neighbor.satisfaction;
assert.equal(history.execute(clear), null);
assert.equal(w.living.balance, 0);
assert(neighbor.satisfaction < satisfaction);
assert.equal(w.tile(first)?.occ, null);
assert(!w.living.clients.has(first.id));
assert(history.rewind());
const restored = new World(w.seed);
restore(restored, before);
assert.deepEqual(w.living, restored.living);
assert.deepEqual(w.tiles, restored.tiles);
assert(history.rewind(true));
assert.equal(w.placeJunction(first), null);

// Fill all remaining space, then trigger growth while the first plots are still under survey.
const full = opening(7);
for (const t of full.tiles.values()) {
  if (!t.occ && !t.patch && t.land === 0) settlePlot(full, t, 'house');
}
const next = full.living.nextId;
full.living.nextGrowth = 1;
advance(full, 2);
assert.equal(full.living.nextId, next);
assert(full.living.nextGrowth > full.time);

const outage = new World(7);
const loop = new World(7);
townDemo(outage, 'outage');
townDemo(loop, 'redundancy');
assert.equal(outage.living.faults.size, 1);
assert.equal(loop.living.faults.size, 1);
assert(outage.living.online < outage.living.population);
assert.equal(loop.living.online, loop.living.population);
assert.equal(loop.living.population, outage.living.population);
const offline = [...outage.living.clients.values()].filter((c) => !c.served);
assert(offline.length > 0);

// Restoring a cut halfway through a simulation second must not reschedule repairs.
advance(outage, 1.5);
const saved = new World(7);
restore(saved, encode(outage));
advance(outage, 85);
advance(saved, 85);
assert.deepEqual(saved.living, outage.living);
assert.deepEqual(saved.tiles, outage.tiles);
assert.equal(saved.living.faults.size, 0);
assert.equal(saved.living.repairs, 1);
for (const c of offline) assert(saved.living.clients.get(c.id)!.served > 0);

// A healthy but empty archipelago cannot complete the campaign.
const campaign = new World(7);
for (const land of campaign.lands) land.reached = true;
assert(!campaignReady(campaign));
campaign.living.online = campaign.living.population = 50;
assert(!campaignReady(campaign));
campaign.living.achievements = { loop: 10, regional: 20 };
assert(campaignReady(campaign));
campaign.living.uptime = 0.89;
assert(!campaignReady(campaign));

const repair = new World(7);
townDemo(repair, 'repair');
const [job] = repair.living.faults.values();
assert(job?.depot != null && repair.buildings.get(job.depot)?.kind === 'depot');
advance(repair, Math.ceil(job.remaining / 4) + 1);
assert.equal(repair.living.repairs, 1);
assert.equal(repair.living.faults.size, 0);
console.log(
  'Town checks passed: migration, growth, occupancy, relocation, undo, failover, repairs and deterministic replay.',
);
