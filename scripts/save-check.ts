import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { openIsland } from '../src/persistence';
import { encode, restore } from '../src/session';
import { World } from '../src/sim/world';

const legacy = gunzipSync(readFileSync(new URL('./fixtures/outage-68dbffa.json.gz', import.meta.url))).toString();
const original = JSON.parse(legacy);
const world = new World(original.seed);
restore(world, legacy);
assert.ok(world.living.faults.size);
const saved = encode(world);
const state = JSON.parse(saved);
assert.equal(state.schemaVersion, 2);
assert.deepEqual(state.distCache, original.distCache);
assert.deepEqual(state.living, original.living);
for (const k of ['events', 'patchTiles', 'comp', 'compDirty']) assert.ok(!(k in state));
assert.deepEqual(
  world.patchTiles,
  [...world.tiles.values()].filter((t) => t.patch),
);
for (const t of world.tiles.values()) assert.equal(t.height, 0);

// Schema 1 → 2 fills missing height without rewriting land under occupancy.
const schema1Legacy = gunzipSync(readFileSync(new URL('./fixtures/schema1-seed7.json.gz', import.meta.url))).toString();
const fromSchema1 = new World(7);
restore(fromSchema1, schema1Legacy);
assert.equal(JSON.parse(encode(fromSchema1)).schemaVersion, 2);
for (const t of fromSchema1.tiles.values()) assert.equal(t.height, 0);

const second = new World(world.seed);
restore(second, saved);
for (let i = 0; i < 180; i++) {
  world.tick(1 / 30);
  second.tick(1 / 30);
}
function comparable(w: World) {
  const s = JSON.parse(encode(w));
  delete s.version;
  delete s.routedVersion;
  return s;
}
assert.deepEqual(comparable(second), comparable(world));

// A failed restore must not partially replace the current world.
const before = encode(world);
const future = JSON.stringify({ ...state, schemaVersion: 3 });
for (const data of [
  '{',
  future,
  JSON.stringify({ ...state, living: undefined }),
  JSON.stringify({ ...state, seed: 1 + world.seed }),
  JSON.stringify({ ...state, buildings: { entriesMap: [] } }),
  JSON.stringify({
    ...state,
    junctions: {
      entriesMap: [
        [1, {}],
        [1, {}],
      ],
    },
  }),
  JSON.stringify({ ...state, living: { ...state.living, clients: null } }),
  JSON.stringify({ ...state, time: '12' }),
  JSON.stringify({ ...state, ['__proto__']: { lost: true } }),
]) {
  assert.throws(() => restore(world, data));
  assert.equal(encode(world), before);
}
const incremental = JSON.parse(legacy);
delete incremental.living.weatherResearch;
restore(second, JSON.stringify(incremental));
assert.equal(second.living.weatherResearch, false);

let block = '';
let quota = false;
const storage: Record<string, string> = {};
Object.defineProperties(storage, {
  getItem: { value: (k: string) => storage[k] ?? null },
  setItem: {
    value: (k: string, v: string) => {
      if (quota && k === key && storage[backup]) throw new DOMException('Full', 'QuotaExceededError');
      if (k === block) throw Error('Quota exceeded');
      storage[k] = v;
    },
  },
  removeItem: { value: (k: string) => delete storage[k] },
});
Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
const seed = world.seed;
const key = 'netstead.v2.' + seed,
  backup = key + '.backup';
const open = () => openIsland(new URLSearchParams({ seed: String(seed) }));
storage[key] = legacy;
const session = open();
assert.equal(session.failed, false);
session.world.tick(1 / 30);
assert.ok(session.save());
assert.equal(storage[backup], legacy);
assert.deepEqual(session.list(), [seed]);
assert.ok(session.save());
assert.equal(storage[backup], legacy);
storage[key] = JSON.stringify({ ...state, living: undefined });
const recovered = open();
assert.ok(recovered.recovered && !recovered.failed);
assert.equal(recovered.world.time, original.time);
assert.ok(recovered.save());
assert.equal(storage[backup], legacy);
assert.equal(open().recovered, false);
delete storage[key];
assert.ok(open().recovered);
storage[key] = future;
assert.ok(open().failed);
assert.ok(!open().save());
assert.equal(storage[key], future);
storage[key] = storage[backup] = '{';
assert.ok(open().failed);
assert.ok(!open().save());
assert.equal(storage[key], '{');
delete storage[key];
delete storage[backup];
block = backup;
const fresh = open();
assert.ok(fresh.save());
assert.equal(storage[key], encode(fresh.world));
block = key;
fresh.world.tick(1 / 30);
assert.ok(!fresh.save());
assert.equal(open().world.time, 0);
block = '';
storage[backup] = legacy;
quota = true;
assert.ok(fresh.save());
assert.equal(open().world.time, fresh.world.time);
quota = false;
fresh.world.lost = true;
assert.ok(!fresh.save());
Object.assign(globalThis, { confirm: () => true, location: { pathname: '/' } });
storage[backup] = legacy;
fresh.restart(true);
assert.ok(!(key in storage || backup in storage));
assert.ok(!fresh.save());
console.log(
  'Save checks passed: legacy migration, deterministic replay, atomic validation, recovery, quota and restart.',
);
