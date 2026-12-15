// Run with node --import tsx scripts/service-check.ts
import assert from 'node:assert/strict';
import { causeLabel } from '../src/content/feedback';
import { DAMAGE, OUTAGE } from '../src/sim/events';
import { damage, tickIncidents } from '../src/sim/incidents';
import { serve } from '../src/sim/service';
import { World } from '../src/sim/world';
import { newLiving, type Client, type ClientKind } from '../src/sim/living';
import { toWorld } from '../src/hex';

const w = new World(7);
w.living = newLiving();
const l = w.living;
const hub = [...w.buildings.values()].find((b) => b.kind === 'hub')!;
const start = w.junctions.get(hub.door)!;
const end = { q: 4, r: 1 };
const direct = [start, { q: 1, r: 1 }, { q: 2, r: 1 }, { q: 3, r: 1 }, end];
const bypass = [start, { q: 0, r: 2 }, { q: 1, r: 2 }, { q: 2, r: 2 }, { q: 3, r: 2 }, end];
// Clear a deterministic fixture for two routes sharing only their endpoints.
for (const h of [...direct, ...bypass, { q: 5, r: 1 }, { q: 5, r: 0 }]) {
  const tile = w.tile(h)!;
  tile.patch = null;
  tile.land = 0;
}
function client(kind: ClientKind, r = 1): Client {
  const c: Client = {
    id: l.nextId++,
    kind,
    q: 5,
    r,
    level: 1,
    land: 0,
    age: 16,
    population: 0,
    node: null,
    route: [],
    demand: 0,
    served: 0,
    satisfaction: 1,
    status: 'offline',
    income: 0,
    latency: 0,
    priority: false,
    badTime: 0,
  };
  l.clients.set(c.id, c);
  return c;
}
function cut(segment: number) {
  l.faults.set(segment, { segment, remaining: 20, duration: 20, cause: DAMAGE.fiber, depot: null, priority: false });
}
function tick(seconds = 1) {
  for (let n = 0; n < seconds; ++n) {
    w.time++;
    serve(w, 1);
    for (const s of l.links.values()) assert(s.load <= s.capacity && s.load >= 0);
    for (const c of l.clients.values()) assert(c.served <= c.demand + 1e-6);
    assert(l.balance >= 0 && l.uptime >= 0 && l.uptime <= 1 + 1e-6);
  }
}

const a = client('house');
a.age = 15;
tick();
assert.equal(l.population, 0);
a.age = 16;
tick();
assert.equal(a.status, 'offline'); // Hub more than two hexes away.
assert.equal(w.buildPath(direct), null);
const main = w.segmentAt(direct[1])!;
tick();
assert.deepEqual(a.route, [main.id]);
assert.equal(a.status, 'excellent');
assert(l.income > 0 && a.income > 0);
assert.equal(l.links.get(main.id)!.redundant, false);
cut(main.id);
tick();
assert.equal(l.online, 0);
assert.equal(l.links.get(main.id)!.load, 0);
assert(w.junctionPath(start.id, w.junctionAt(end)!.id), 'physical logistics must survive a fiber cut');
assert.equal(w.buildPath(bypass), null);
const backup = w.segmentAt(bypass[1])!;
tick();
assert.deepEqual(a.route, [backup.id]);
assert.equal(l.online, a.population);
assert.equal(l.residentSeconds, 4 * a.population);
assert.equal(l.onlineSeconds, 2 * a.population);
serve(w, 0);
assert.equal(l.onlineSeconds, 2 * a.population);
l.faults.clear();
tick();
assert.deepEqual(a.route, [main.id]);
assert([...l.links.values()].every((s) => s.redundant));

// Node faults, transmitter blackouts and provider failures must not cut
// physical roads. Restoring the affected equipment restores service.
l.nodeFault = { node: start.id, remaining: 1 };
tick();
assert.equal(a.status, 'offline');
assert.equal(l.links.get(main.id)!.capacity, 0);
assert(w.junctionPath(start.id, w.junctionAt(end)!.id));
tickIncidents(w);
tick();
assert.equal(a.status, 'excellent');
for (const cause of [OUTAGE.power, OUTAGE.server]) {
  l.blackout = { building: hub.id, remaining: 1, cause };
  tick();
  assert.equal(a.status, 'offline');
  tickIncidents(w);
  tick();
  assert.equal(a.status, 'excellent');
}
damage(w, main.id, DAMAGE.storm);
const alert = w.events.at(-1);
assert.ok(alert?.type === 'incident');
assert.deepEqual(alert.incident, {
  kind: 'linkDamaged',
  segment: main.id,
  cause: DAMAGE.storm,
  span: main.span,
  backup: l.links.get(main.id)?.redundant,
});
assert.equal(l.faults.get(main.id)!.cause, 'Storm damage'); // existing save ID
assert.equal(causeLabel('future fault'), 'future fault');
const normal = l.faults.get(main.id)!.duration;
l.faults.clear();
l.protectedUntil = w.time + 180;
damage(w, main.id, DAMAGE.storm);
assert.equal(l.faults.get(main.id)!.duration, Math.round(normal / 2));
l.faults.clear();
l.nextWeather = w.time + 1;
tickIncidents(w);
const forecast = l.warning!;
tick();
tickIncidents(w);
assert.equal(l.weather?.kind, forecast.kind);
assert.equal(l.weather?.land, forecast.land);
l.weather = null;

// Two large subscriptions exceed a single link and split across the bypass.
a.kind = 'studio';
const b = client('studio', 0);
tick();
assert(l.links.get(backup.id)!.load > 0 && a.served > 15 && b.served > 15);
cut(backup.id);
tick();
assert(Math.abs(a.served - b.served) < 1e-6);
assert.equal(l.links.get(main.id)!.redundant, false);
b.priority = true;
tick();
assert(Math.abs(b.served - 2 * a.served) < 1e-6);
b.priority = false;
a.kind = 'university';
l.priority = 'university';
tick();
assert(a.served / a.demand > b.served / b.demand);
const previous = b.demand;
l.surgeUntil = w.time + 5;
tick();
assert(b.demand > previous * 1.5);
const mid = toWorld(direct[2]);
l.weather = { kind: 'storm', land: 0, ...mid, radius: 2, remaining: 5, duration: 5 };
tick();
assert(l.links.get(main.id)!.capacity < 16);
l.weather = null;
l.surgeUntil = 0;
l.priority = null;
assert.equal(w.upgradeLink(main), null);
tick();
assert(l.links.get(main.id)!.capacity >= 32 && b.served > 15);

// Independent backhaul can keep a stranded district online. The same
// high-latency connection affects a gaming subscription more than a house.
cut(main.id);
a.kind = 'house';
b.kind = 'gaming';
const satellite = { ...hub, id: 10000, door: w.junctionAt(end)!.id, kind: 'satellite' as const, working: true };
w.buildings.set(satellite.id, satellite);
tick();
assert(a.latency > 120 && a.served > 0);
assert(a.income / 3 > b.income / 14);
assert(l.satelliteActive);
l.emergencyOnly = true;
tick();
assert(l.satelliteActive && a.served > 0);
l.faults.delete(main.id);
l.surgeUntil = w.time + 5;
b.kind = 'university';
b.level = 3;
tick();
assert(!l.satelliteActive && b.served < b.demand, 'standby must ignore congestion');
l.emergencyOnly = false;
tick();
assert(l.satelliteActive, 'normal mode should serve overflow');
b.level = 1;
b.kind = 'gaming';
cut(main.id);
satellite.working = false;
l.balance = 0;
tick(155);
assert.equal(a.status, 'abandoned');
assert.equal(l.population, 0);
assert.equal(l.balance, 0);
l.faults.clear();
tick(25);
assert.equal(a.status, 'excellent');
assert.equal(l.online, l.population);
assert(l.balance > 0 && l.history.length >= 15);
assert(l.achievements.loop !== undefined);
// A second wireless attachment can take over even when there is no loop
// between the two final nodes. An island across the water is out of range.
const alt = { q: 3, r: 2 };
assert.equal(w.placeJunction(alt), null);
const previousNode = a.node;
cut(main.id);
cut(w.junctionAt(end)!.segs.find((id) => id !== main.id)!);
tick();
assert.notEqual(a.node, previousNode);
assert.equal(a.node, w.junctionAt(alt)!.id);
assert.equal(a.status, 'excellent');
a.land = 1;
tick();
assert.equal(a.status, 'offline');
console.log(
  'Service checks passed: coverage, outages, bypass, capacity, priorities, weather, fallback, decline and return.',
);
