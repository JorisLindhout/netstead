import assert from 'node:assert/strict';
import { World } from '../src/sim/world';
import { townDemo } from '../src/dev/town';
import { trackReliability } from '../src/sim/achievements';
import { damage, startWeather } from '../src/sim/incidents';
import { encode, restore, History } from '../src/session';
import { protectionCost } from '../src/sim/living';

let w = new World(7);
function record(seconds: number, offline = 0) {
  const l = w.living;
  l.online = l.population - offline;
  l.uptime = l.online / l.population;
  for (let i = 0; i < seconds; i++) {
    w.time++;
    trackReliability(w);
  }
}
w.living.population = 50;
const balance = w.living.balance;
record(119);
record(1, 3);
record(119);
assert(!('reliable' in w.living.achievements));
record(1);
assert.equal(w.living.achievements.reliable, 240);
const save = encode(w);
w = new World(7);
restore(w, save);
record(479);
assert(!('nines' in w.living.achievements));
record(1);
assert.equal(w.living.achievements.nines, 720);
record(600);
assert.equal(w.living.balance, balance + 300);

w = new World(7);
townDemo(w, 'redundancy');
const [fault] = w.living.faults.values();
w.living.faults.clear();
function storm(drop: number) {
  startWeather(w, 'storm', 0);
  damage(w, fault.segment, 'Storm damage');
  record(1, drop);
  w.living.weather = null;
  record(1);
  w.living.faults.clear();
}
const initial = w.living.balance;
storm(1);
assert(!('stormproof' in w.living.achievements));
storm(0);
assert('stormproof' in w.living.achievements);
storm(0);
assert.equal(w.living.balance, initial + 180);
assert.equal(protectionCost(w.living), 120);
w.living.population = 200;
assert.equal(protectionCost(w.living), 300);
const history = new History(w);
assert.equal(history.execute({ type: 'preventive' }), null);
assert.equal(w.living.balance, initial - 120);
assert(history.rewind());
assert.equal(w.living.balance, initial + 180);
console.log('Reliability checks passed: one-second interruptions, rolling uptime, rewards, contracts and restore.');
