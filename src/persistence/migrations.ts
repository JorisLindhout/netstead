import { newLiving } from '../sim/living';
export const SCHEMA_VERSION = 1;
export class UnsupportedSchema extends Error {}
// Unversioned settlements may predate individual expansion fields or the entire
// town. An absent town is also valid in snapshots of a pre-expansion island.
export function migrate(state: Record<string, unknown>) {
  const version = Object.hasOwn(state, 'schemaVersion') ? state.schemaVersion : 0;
  if (version !== 0 && version !== SCHEMA_VERSION) throw new UnsupportedSchema('Unsupported settlement schema');
  if (typeof state.time !== 'number') throw Error('Invalid simulation time');
  if (version === SCHEMA_VERSION) return;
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
  state.schemaVersion = SCHEMA_VERSION;
}
