import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { World } from '../src/sim/world';
import { encode } from '../src/session';
import { autobuild } from '../src/dev/autobuild';
import { townDemo } from '../src/dev/town';

const output: Record<string, string> = {};
const fixture = (name: string) => new URL('./fixtures/' + name, import.meta.url);
const capture = process.argv.includes('--capture');
// Only discard reconstructible caches. Preserve insertion order, every clock,
// pending worker, shipment, money amount and all seeded land and service data.
function digest(w: World, key: string) {
  const state = JSON.parse(encode(w));
  for (const name of ['schemaVersion', 'comp', 'compDirty', 'distCache']) delete state[name];
  output[key] = createHash('sha256')
    .update(
      JSON.stringify(state, (_, value) => {
        if (value && typeof value === 'object' && !Array.isArray(value))
          return Object.fromEntries(
            Object.keys(value)
              .sort()
              .map((k) => [k, value[k]]),
          );
        return value;
      }),
    )
    .digest('hex');
}
for (const [seed, name] of [
  [7, 'outage'],
  [42, 'storm'],
  [99, 'village'],
  [7, 'metropolis'],
  [7, 'campaign'],
] as const) {
  const w = new World(seed);
  if (name === 'campaign') autobuild(w, name);
  else townDemo(w, name);
  digest(w, name);
  if (capture && name === 'outage') writeFileSync(fixture('outage-68dbffa.json.gz'), gzipSync(encode(w)));
  for (let i = 0; i < 30 * 90; i++) w.tick(1 / 30);
  digest(w, name + '+90s');
}
if (capture) writeFileSync(fixture('state.json'), JSON.stringify(output, null, 2) + '\n');
else assert.deepEqual(output, JSON.parse(readFileSync(fixture('state.json'), 'utf8')));
console.log('Simulation parity checked across', Object.keys(output).length, 'snapshots.');
