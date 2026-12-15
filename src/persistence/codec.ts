import { newLiving } from '../sim/living';
import type { World } from '../sim/world';
import { validate } from './validate';

const SCHEMA_VERSION = 1;
const transient = new Set(['events', 'patchTiles', 'comp', 'compDirty']);

// An older build must never silently replace a newer settlement with a backup.
export class UnsupportedSchema extends Error {}

// Map insertion order breaks ties. Cached distances depend on load when sampled
// and must survive until their original expiry, even across a rewind.
export function encode(world: World) {
  return JSON.stringify({ schemaVersion: SCHEMA_VERSION, ...world }, (key, value) => {
    if (transient.has(key)) return undefined;
    if (value instanceof Map) return { entriesMap: [...value] };
    if (value instanceof Set) return { entriesSet: [...value] };
    if (value === Infinity) return { infinity: true };
    return value;
  });
}

function revive(key: string, value: unknown) {
  if (key === '__proto__' || key === 'prototype' || key === 'constructor') throw Error('Invalid settlement key');
  if (!value || typeof value !== 'object') return value;
  if ('entriesMap' in value) {
    const pairs = value.entriesMap;
    if (
      !Array.isArray(pairs) ||
      !pairs.every((pair) => Array.isArray(pair) && pair.length === 2 && Number.isSafeInteger(pair[0]))
    )
      throw Error('Invalid map');
    const map = new Map(pairs);
    if (map.size !== pairs.length) throw Error('Duplicate map key');
    return map;
  }
  if ('entriesSet' in value) {
    if (!Array.isArray(value.entriesSet) || !value.entriesSet.every(Number.isSafeInteger)) throw Error('Invalid set');
    return new Set(value.entriesSet);
  }
  if ('infinity' in value && value.infinity === true) return Infinity;
  return value;
}

// Unversioned settlements may predate individual expansion fields or the entire
// town. An absent town is also valid in snapshots of a pre-expansion island.
function migrate(state: Record<string, unknown>) {
  const version = Object.hasOwn(state, 'schemaVersion') ? state.schemaVersion : 0;
  if (version !== 0 && version !== SCHEMA_VERSION) throw new UnsupportedSchema('Unsupported settlement schema');
  if (typeof state.time !== 'number') throw Error('Invalid simulation time');
  if (!Object.hasOwn(state, 'living')) {
    const living = newLiving();
    living.nextGrowth += state.time;
    living.nextWeather += state.time;
    living.nextFault += state.time;
    living.nextReport += state.time;
    state.living = living;
  } else if (version === 0) {
    if (!state.living || Object.getPrototypeOf(state.living) !== Object.prototype) throw Error('Invalid settlement');
    state.living = { ...newLiving(), ...state.living };
  }
  if (version === 0) {
    state.mode ??= 'standard';
    state.recoveryCooldown ??= 0;
    state.distCache ??= new Map();
  }
}

export function restore(world: World, data: string) {
  const state: Record<string, unknown> = JSON.parse(data, revive);
  if (!state || Object.getPrototypeOf(state) !== Object.prototype) throw Error('Invalid settlement');
  migrate(state);
  // Only fields owned by a World can reach the destination. Reject malformed
  // input before touching any part of the running simulation.
  const fields = Object.fromEntries(
    Object.keys(world)
      .filter((key) => !transient.has(key))
      .map((key) => [key, state[key]]),
  );
  validate(fields, world.seed);
  const version = Math.max(world.version, fields.version) + 1;
  Object.assign(world, fields, {
    comp: new Map(),
    compDirty: true,
    events: [],
    patchTiles: [...fields.tiles.values()].filter((t) => t.patch),
    version,
    routedVersion: fields.routedVersion === fields.version ? version : -1,
  });
}
