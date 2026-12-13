import { World } from './sim/world';
import type { BuildingKind } from './defs';
import type { Hex } from './hex';

export type Command =
  | { type: 'place'; kind: BuildingKind; at: Hex }
  | { type: 'node' | 'clear'; at: Hex }
  | { type: 'link'; path: Hex[] }
  | { type: 'span'; from: Hex; to: Hex }
  | { type: 'unlink' | 'upgrade' | 'priority' | 'cache' | 'express' | 'cargo'; id: number }
  | { type: 'recover' };

function apply(w: World, c: Command): string | null {
  switch (c.type) {
    case 'place':
      return w.placeBuilding(c.kind, c.at);
    case 'node':
      return w.placeJunction(c.at);
    case 'unlink':
      return w.clearLink(c.id);
    case 'clear':
      return w.demolishAt(c.at);
    case 'link':
      return w.buildPath(c.path);
    case 'span':
      return w.commissionSpan(c.from, c.to);
    case 'recover':
      return w.recover() ? null : 'Emergency supplies are recharging.';
    case 'cargo':
    case 'express': {
      const s = w.segments.get(c.id);
      if (!s) return 'Link unavailable';
      if (c.type === 'express') return w.upgradeLink(s);
      w.cycleCargo(s);
      return null;
    }
    case 'cache':
    case 'upgrade':
    case 'priority': {
      const b = w.buildings.get(c.id);
      if (!b) return 'Building unavailable';
      if (c.type === 'upgrade') return w.upgrade(b);
      if (c.type === 'cache') w.cycleCache(b);
      else w.prioritize(b);
      return null;
    }
  }
}

// Store maps in insertion order so tie-breaking stays deterministic after reload.
export function encode(world: World) {
  return JSON.stringify(world, (k, v) => {
    if (k === 'patchTiles' || k === 'events') return undefined;
    if (v instanceof Map) return { entriesMap: [...v] };
    if (v instanceof Set) return { entriesSet: [...v] };
    if (v === Infinity) return { infinity: true };
    return v;
  });
}

export function restore(world: World, data: string) {
  const state = JSON.parse(data, (_, v) =>
    v?.entriesMap ? new Map(v.entriesMap) : v?.entriesSet ? new Set(v.entriesSet) : v?.infinity ? Infinity : v,
  );
  if (!(state.tiles instanceof Map && state.buildings instanceof Map && state.seed === world.seed))
    throw Error('Invalid settlement');
  const version = Math.max(world.version, state.version) + 1;
  Object.assign(world, state, {
    events: [],
    patchTiles: [...state.tiles.values()].filter((t) => t.patch),
    version,
    routedVersion: state.routedVersion === state.version ? version : -1,
  });
}

// Rewind the entire economy with the order, including already dispatched items.
export class History {
  private past: string[] = [];
  private future: string[] = [];
  constructor(private world: World) {}
  execute(command: Command) {
    const before = encode(this.world);
    const error = apply(this.world, command);
    if (!error) {
      this.past.push(before);
      if (this.past.length > 12) this.past.shift();
      this.future = [];
    }
    return error;
  }
  rewind(redo = false) {
    const data = (redo ? this.future : this.past).pop();
    if (!data) return false;
    (redo ? this.past : this.future).push(encode(this.world));
    restore(this.world, data);
    return true;
  }
}
