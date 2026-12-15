// Run with node --import tsx scripts/weather-check.ts
import assert from 'node:assert/strict';
import { toWorld } from '../src/hex';
import { World } from '../src/sim/world';
import { encode, restore } from '../src/session';
import { DAMAGE } from '../src/sim/events';
import { damage, tickIncidents } from '../src/sim/incidents';
import {
  forecastLead,
  productionRate,
  repairRate,
  researchWeather,
  seaSpeed,
  weatherStation,
  WEATHER_COST,
} from '../src/sim/weather';

const w = new World(7);
const l = w.living;
const hub = [...w.buildings.values()].find((b) => b.kind === 'hub')!;
const node = w.junctions.get(hub.door)!;
assert.equal(w.buildPath([node, { q: 1, r: 1 }]), null);
const link = [...w.segments.values()][0];
const depot = { ...hub, kind: 'depot' as const, id: 9999, working: true, door: link.b };
l.balance = WEATHER_COST;
assert(researchWeather(w));
w.buildings.set(depot.id, depot);
assert.equal(weatherStation(w), depot);
assert.equal(forecastLead(w), 45);
l.balance--;
assert(researchWeather(w));
l.balance++;
assert.equal(researchWeather(w), null);
assert.equal(l.balance, 0);
assert.equal(forecastLead(w), 100);
l.balance = WEATHER_COST;
assert(researchWeather(w));
assert.equal(l.balance, WEATHER_COST);
depot.working = false;
assert.equal(forecastLead(w), 45);
depot.working = true;
const copy = new World(w.seed);
restore(copy, encode(w));
assert.equal(forecastLead(copy), 100);
copy.living.weatherResearch = false;
w.time = l.nextWeather - 100;
tickIncidents(w);
assert(l.warning);
copy.time = w.time;
tickIncidents(copy);
assert(!copy.living.warning);
copy.time += 55;
tickIncidents(copy);
assert.deepEqual(l.warning, copy.living.warning);

const solar = { ...hub, kind: 'solarPanel' as const };
const server = { ...hub, kind: 'datacenter' as const };
const front = {
  kind: 'rain' as 'rain' | 'heat' | 'storm' | 'fog',
  land: 0,
  ...toWorld(hub),
  radius: 2,
  duration: 50,
  remaining: 40,
};
l.weather = front;
assert.equal(productionRate(w, solar), 0.75);
assert.equal(productionRate(w, { ...solar, q: 10 }), 1);
front.kind = 'storm';
assert.equal(productionRate(w, solar), 0.55);
front.kind = 'heat';
assert.equal(productionRate(w, server), 0.75);
const cooler = { ...hub, id: 9998, kind: 'cooler' as const, working: true };
w.buildings.set(cooler.id, cooler);
assert.equal(productionRate(w, server), 1);
cooler.q += 4;
assert.equal(productionRate(w, server), 0.75);

front.kind = 'fog';
const crossing = {
  ...link,
  span: true,
  path: [
    { q: -5, r: 0 },
    { q: 0, r: 0 },
    { q: 5, r: 0 },
  ],
};
w.segments.set(link.id, crossing);
damage(w, link.id, DAMAGE.fiber);
const fault = l.faults.get(link.id)!;
assert.equal(seaSpeed(w, crossing, 0), 1);
assert.equal(seaSpeed(w, crossing, 0.5), 0.65);
assert.equal(seaSpeed(w, link, 0.5), 1);
assert.equal(repairRate(w, fault), 0.65);
fault.depot = depot.id;
assert.equal(repairRate(w, fault), 2.6);
l.weather = null;
assert.equal(repairRate(w, fault), 4);
console.log('Weather checks passed: local solar, cooling, fog, marine repairs, research, forecast and restore.');
