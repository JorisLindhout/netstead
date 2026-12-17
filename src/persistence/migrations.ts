import { newLiving } from '../sim/living';
export const SCHEMA_VERSION = 2;
export class UnsupportedSchema extends Error {}

function normalizeWear(state: Record<string, unknown>) {
  const segments = state.segments;
  if (!(segments instanceof Map)) return;
  for (const link of segments.values()) {
    if (!link || typeof link !== 'object') continue;
    const seg = link as Record<string, unknown>;
    if (typeof seg.digitalWear !== 'number') seg.digitalWear = 0;
    if (typeof seg.roadWear !== 'number') seg.roadWear = 0;
  }
}

function normalizeHeights(state: Record<string, unknown>) {
  const tiles = state.tiles;
  if (!(tiles instanceof Map)) return;
  for (const tile of tiles.values()) {
    if (!tile || typeof tile !== 'object') continue;
    const t = tile as Record<string, unknown>;
    if (typeof t.height !== 'number' || !Number.isInteger(t.height) || t.height < 0 || t.height > 3) t.height = 0;
  }
}

// Unversioned settlements may predate individual expansion fields or the entire
// town. An absent town is also valid in snapshots of a pre-expansion island.
export function migrate(state: Record<string, unknown>) {
  const version = Object.hasOwn(state, 'schemaVersion') ? state.schemaVersion : 0;
  if (typeof version !== 'number' || version < 0 || version > SCHEMA_VERSION) {
    throw new UnsupportedSchema('Unsupported settlement schema');
  }
  if (typeof state.time !== 'number') throw Error('Invalid simulation time');
  if (version === SCHEMA_VERSION) {
    normalizeWear(state);
    normalizeHeights(state);
    if (typeof state.wearVersion !== 'number') state.wearVersion = 0;
    return;
  }
  if (version < 1) {
    if (!Object.hasOwn(state, 'living')) {
      const living = newLiving();
      living.nextGrowth += state.time;
      living.nextWeather += state.time;
      living.nextFault += state.time;
      living.nextReport += state.time;
      state.living = living;
    } else {
      if (!state.living || Object.getPrototypeOf(state.living) !== Object.prototype) throw Error('Invalid settlement');
      state.living = { ...newLiving(), ...state.living };
    }
    state.mode ??= 'standard';
    state.recoveryCooldown ??= 0;
    state.distCache ??= new Map();
  }
  if (version < 2) normalizeHeights(state);
  state.wearVersion ??= 0;
  state.schemaVersion = SCHEMA_VERSION;
  normalizeWear(state);
}
