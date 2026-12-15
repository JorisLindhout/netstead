// Run with "npm run sim -- [seed ...]". A failed invariant exits non-zero.
import assert from 'node:assert/strict';
import { autobuild } from '../src/dev/autobuild';
import { BUILDINGS, GOODS } from '../src/defs';
import { World } from '../src/sim/world';
import { encode, restore, History } from '../src/session';

function advance(w: World, seconds: number) {
  for (let i = 0; i < seconds * 30 && !w.lost; ++i) w.tick(1 / 30);
}

function assertConnectedSupply(w: World) {
  for (const b of w.buildings.values()) {
    assert.equal(w.junctions.get(b.door)?.door, b.id);
    if (b.state === 'active' && BUILDINGS[b.kind].input) assert(w.crewAt(b), b.kind + ' needs a crew member');
    for (const g of GOODS) {
      assert(b.inv[g] >= 0, 'negative inventory');
      assert.equal(
        b.incoming[g],
        w.allItems().filter(({ item }) => item.dest === b.id && item.good === g).length,
        'untracked delivery to ' + b.kind,
      );
    }
  }
  for (const worker of w.workers.values()) {
    assert(w.buildings.has(worker.home));
    if (worker.job !== null) assert(w.buildings.has(worker.job));
  }
}

// Map coverage, deterministic generation, and progression gates.
for (let seed = 1; seed <= 100; seed++) {
  const w = new World(seed);
  for (const land of w.lands) {
    const flat = [...w.tiles.values()].filter((t) => t.land === land.id && t.height === 0).length;
    assert(flat >= 18, `seed ${seed} land ${land.id} has only ${flat} flat hexes`);
  }
  for (const k of ['solarPanel', 'sifter', 'recorder', 'diver'] as const)
    assert(
      [...w.tiles.values()].some((t) => !w.canPlace(k, t)),
      'no site for ' + k + ' in ' + seed,
    );
  assert(w.canPlace('lab', { q: 1, r: 0 }));
}
const a = new World(7);
const b = new World(7);
assert.deepEqual(a.patchTiles, b.patchTiles);
const history = new History(a);
const site = { q: 2, r: 0 };
const door = { q: 2, r: 1 };
const middle = { q: 1, r: 1 };
const path = [{ q: 0, r: 1 }, middle, door];
assert.equal(history.execute({ type: 'place', kind: 'hotspot', at: site }), null);
advance(a, 25);
assert.equal(a.buildingAt(site)?.got, 0);
assert.equal(history.execute({ type: 'link', path }), null);
assert(history.rewind());
assert.equal(a.segments.size, 0);
assert(history.rewind(true));
advance(a, 50);
assert.equal(a.buildingAt(site)?.state, 'active');
assert.equal(a.workers.size, 7);
assert.equal(a.demolishAt(middle), null);
assert.equal(a.segments.size, 0);
assert.equal(a.buildPath(path), null);
assert.equal(a.demolishAt(site), null);
assert.equal(a.workers.size, 4);
assertConnectedSupply(a);

// The upgraded route survives splitting, and a Warehouse refills via physical deliveries.
const link = a.segmentAt(middle)!;
const hub = [...a.buildings.values()][0];
const stock = hub.inv.hardware;
assert.equal(a.upgradeLink(link), null);
assert(a.upgradeLink(link));
assert.equal(hub.inv.hardware, stock - 2);
a.cycleCargo(link);
assert.equal(a.placeJunction(middle), null);
assert([...a.segments.values()].every((s) => s.express && s.priority === 'streams'));
assert.equal(a.placeBuilding('cache', site), null);
advance(a, 50);
const cache = a.buildingAt(site)!;
assert.equal(cache.state, 'active');
a.cycleCache(cache);
assert.equal(cache.cached, 'streams');
advance(a, 10);
assert(cache.inv.streams > 0);
assertConnectedSupply(a);

for (const mode of ['standard', 'cozy', 'challenge'] as const) {
  const world = new World(42);
  world.mode = mode;
  const hub = [...world.buildings.values()][0];
  hub.inv.streams = 0;
  for (const w of world.workers.values()) w.sat = 0;
  advance(world, 12);
  assert(!world.lost);
  assert(world.recover());
  assert(!world.recover());
  advance(world, 5);
  assert.equal(world.riotAge, 0);
  hub.inv.streams = 0;
  for (const w of world.workers.values()) w.sat = 0;
  advance(world, 110);
  assert.equal(world.lost, mode !== 'cozy');
  assert.equal(world.events.filter((e) => e.type === 'riot').length, mode === 'cozy' ? 0 : 1);
  const time = world.time;
  world.tick(1 / 30);
  if (world.lost) assert.equal(world.time, time);
}

const seeds = process.argv.slice(2).map(Number);
const summary = [];
for (const seed of seeds.length ? seeds : [7, 42, 1234, 99]) {
  assert(Number.isFinite(seed));
  const opening = new World(seed);
  opening.rushBuild = () => assert.fail('Opening cannot skip construction');
  opening.recover = () => assert.fail('Opening cannot use relief');
  autobuild(opening, 'opening', (msg) => assert.fail('opening seed ' + seed + ': ' + msg));
  assert(!opening.lost && opening.meters.joy > 0.5, 'opening failed on ' + seed);
  assert.equal(opening.stats.staffed, 9);
  assert.equal(opening.stats.neighbors, 10);
  for (const site of opening.buildings.values()) {
    assert.equal(site.state, 'active', site.kind + ' not online on ' + seed);
    assert.equal(site.got, BUILDINGS[site.kind].cost);
  }
  for (const kind of ['workshop', 'batteryWorks', 'streamer']) {
    const producer = [...opening.buildings.values()].find((b) => b.kind === kind);
    assert(producer && producer.out > 0, kind + ' has no spare output on ' + seed);
  }
  assertConnectedSupply(opening);

  const w = new World(seed);
  autobuild(w, 'wide', (msg) => assert.fail('seed ' + seed + ': ' + msg));
  assert(w.lands[1].reached, 'missing Sea Cable on ' + seed);
  assert(!w.lost, 'expansion failed on ' + seed);
  assertConnectedSupply(w);
  if (seed === 7) {
    // A warning must leave staffed workplaces available to restore Joy.
    const warning = new World(seed);
    restore(warning, encode(w));
    warning.meters.joy = 0;
    warning.riotAge = 1;
    warning.tick(1 / 30);
    assert([...warning.workers.values()].some((worker) => worker.state === 'job'));
    assert(!warning.lost);
  }
  const loaded = new World(seed);
  restore(loaded, encode(w));
  advance(w, 10);
  advance(loaded, 10);
  assert.deepEqual(loaded.meters, w.meters);
  assert.deepEqual(loaded.buildings, w.buildings);
  assert.deepEqual(loaded.workers, w.workers);
  assert.deepEqual(loaded.allItems(), w.allItems());
  if (seed === 7) advance(w, 1200); // long-running settlement, 30+ minutes in total
  assert(!w.lost && w.meters.joy > 0.5, 'unstable settlement on ' + seed);
  assertConnectedSupply(w);
  summary.push({
    seed,
    openingUptime: opening.meters.uptime,
    seconds: Math.round(w.time),
    uptime: w.meters.uptime,
    joy: Math.round(w.meters.joy * 100),
    power: Math.round(w.meters.power * 100),
    flow: Math.round(w.meters.flow * 100),
    jobs: w.stats.staffed + '/' + w.stats.jobs,
    deliveries: w.allItems().length,
    islands: w.lands.filter((l) => l.reached).length,
  });
}
console.table(summary);

const upgrades = new World(7);
autobuild(upgrades, 'wide');
for (const kind of ['workshop', 'powerStation']) {
  const station = [...upgrades.buildings.values()].find((b) => b.kind === kind)!;
  if (kind === 'workshop') {
    const test = new World(7);
    restore(test, encode(upgrades));
    const maker = test.buildings.get(station.id)!;
    for (const b of test.buildings.values()) b.inv.hardware = 0;
    maker.out = 0;
    assert(test.upgrade(maker));
    assert.equal(maker.state, 'active');
  }
  for (const tier of [2, 3]) {
    assert.equal(upgrades.upgrade(station), null);
    for (let i = 0; i < 300 && station.state !== 'active'; i++) advance(upgrades, 1);
    assert.equal(station.tier, tier);
    assert.equal(station.state, 'active');
    assert.equal(station.got, station.need);
  }
  assert(!upgrades.canUpgrade(station));
}
assertConnectedSupply(upgrades);

const full = new World(7);
autobuild(full, 'archipelago', (msg) => assert.fail(msg));
assert(!full.lost && full.lands.every((l) => l.reached) && full.meters.uptime >= 90);
assertConnectedSupply(full);
const short = new World(7);
assert.equal(
  short.buildPath([
    { q: 0, r: 1 },
    { q: 1, r: 1 },
  ]),
  null,
);
const [road] = short.segments.values();
assert.equal(short.clearLink(road.id), null);
assert(short.junctions.has(road.a) && short.junctions.has(road.b));

// Optional synthetic grid exercises mass staffing and routing without rendering.
// NETSTEAD_STRESS=1 npm run sim
if (process.env.NETSTEAD_STRESS) {
  const grid = new World(7);
  for (const t of grid.tiles.values()) {
    t.land = 0;
    t.height = 0;
    t.patch = null;
  }
  grid.patchTiles.length = 0;
  for (let r = 1; r <= 19; r += 2) {
    if (r > 1) assert.equal(grid.buildPath([r - 2, r - 1, r].map((r) => ({ q: 0, r }))), null);
    for (let q = 2; q <= 44; q += 2) {
      const h = { q, r: r - 1 };
      assert.equal(grid.placeBuilding(q % 6 === 2 ? 'hotspot' : 'batteryWorks', h), null);
      grid.rushBuild(grid.buildingAt(h)!);
      assert.equal(
        grid.buildPath([
          { q: q - 2, r },
          { q: q - 1, r },
          { q, r },
        ]),
        null,
      );
    }
  }
  // Longer roads require a warm-up for crew to walk from their homes.
  advance(grid, 60);
  const start = performance.now();
  advance(grid, 30);
  assert(!grid.lost && grid.stats.jobs === 140);
  const elapsed = performance.now() - start;
  assert(grid.workers.size >= 200 && grid.stats.staffed === grid.stats.jobs);
  console.table([
    {
      workers: grid.workers.size,
      links: grid.segments.size,
      staffed: grid.stats.staffed,
      'ms per tick': (elapsed / 900).toFixed(2),
      'simulation speed': (30000 / elapsed).toFixed(1) + '×',
    },
  ]);
}
