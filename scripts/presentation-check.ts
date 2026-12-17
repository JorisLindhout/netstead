import assert from 'node:assert/strict';
import { presentEvents, dispatchEvents } from '../src/app/events';
import { World } from '../src/sim/world';
import { DAMAGE, OUTAGE, type Incident } from '../src/sim/events';
import { sceneFrame, advancePreview, smoothStepWeight } from '../src/design/animation';
import { walkPhase } from '../src/design/scene';

const w = new World(7);
const incidents: Incident[] = [
  { kind: 'linkDamaged', segment: 4, span: true, backup: true, cause: DAMAGE.cable },
  { kind: 'linkRestored', segment: 4 },
  { kind: 'nodeOffline', node: 5, remaining: 30 },
  { kind: 'providerOffline', building: 3, land: 0, remaining: 20, cause: OUTAGE.power },
  { kind: 'frontForecast', land: 0, weather: 'storm', seconds: 12 },
  { kind: 'frontArrived', land: 0, weather: 'storm' },
  { kind: 'eveningRush' },
];
const sounds: string[] = [],
  messages: string[] = [];
let updates = 0;
const observed: Incident[] = [];
const present = presentEvents(
  w,
  (s) => sounds.push(s),
  (t) => messages.push(t),
  () => updates++,
  (event) => observed.push(event),
);
w.events.push({ type: 'built' });
for (const incident of incidents) w.events.push({ type: 'incident', incident });
present();
present();
assert.deepEqual(sounds, ['built']);
assert.equal(updates, incidents.length);
assert.deepEqual(observed, incidents);
assert.equal(messages.length, updates);
assert.equal(messages[0], 'Sea Cable down. Backup route available.');
assert(messages.every((text) => !text.includes('#')));
assert(messages[3].includes(w.lands[0].name));
assert(messages[4].includes('12s'));
assert(messages.every((text) => text.length > 0 && !text.includes('undefined')));
w.events.push({ type: 'built' });
const order: string[] = [];
const drain = dispatchEvents(
  w,
  (e) => {
    order.push(e.type);
    if (e.type === 'built') w.events.push({ type: 'riot' });
  },
  (e) => order.push(e.type),
);
drain();
assert.deepEqual(order, ['built', 'built']);
drain();
assert.deepEqual(order, ['built', 'built', 'riot', 'riot']);
const paused = advancePreview(3, 1, false, 2);
assert.equal(paused, 3);
assert.equal(advancePreview(paused, 0.25, true, 2), 3.5);
const reduced = sceneFrame(2, 0, 0.01, 0.1, true);
assert.equal(reduced.actors, sceneFrame(2, 0, 0.01, 0.1, false).actors);
assert.equal(reduced.decorationDelta, 0);
assert.notEqual(walkPhase(2, 3), walkPhase(2, 4));
assert.equal(smoothStepWeight(0, 4), 0);
assert(smoothStepWeight(1, 4) < 1);
console.log('Presentation checks passed for incident delivery, event order and animation timing.');
