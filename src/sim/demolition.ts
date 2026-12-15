import type { World, Segment, Junction, Building } from './world';
import type { Hex } from '../hex';
import { BUILDINGS, TUNING } from '../defs';
import { copy } from '../copy';
import { messages } from '../content/en/simulation';
import { reclaim } from './growth';
import { arrive, vanish, nearestStore, storeSpace, spawnItem } from './logistics';
import { sendHome, rehome } from './workforce';

export function clearLink(world: World, id: number): string | null {
  const link = world.segments.get(id);
  if (!link || link.span) return copy.place.nothingToClear;
  removeSegment(world, link);
  return null;
}

export function demolishAt(world: World, h: Hex): string | null {
  const t = world.tile(h);
  if (!t?.occ) return copy.place.nothingToClear;
  if (t.occ.kind === 'client') return reclaim(world, t);
  if (t.occ.kind === 'building') {
    const b = world.buildings.get(t.occ.id)!;
    if (b.kind === 'hub') return copy.place.hubStays(BUILDINGS[b.kind].name);
    removeBuilding(world, b);
    return null;
  }
  if (t.occ.kind === 'road') {
    removeSegment(world, world.segments.get(t.occ.id)!);
    return null;
  }
  const j = world.junctions.get(t.occ.id)!;
  if (j.door != null) {
    const b = world.buildings.get(j.door);
    if (b && b.kind === 'hub') return copy.place.hubDoor(BUILDINGS[b.kind].name);
  }
  if (world.project?.from === j.id) world.project = null;
  removeJunction(world, j);
  return null;
}

export function removeSegment(world: World, s: Segment): void {
  const a = world.junctions.get(s.a);
  const b = world.junctions.get(s.b);
  if (a) a.segs = a.segs.filter((id) => id !== s.id);
  if (b) b.segs = b.segs.filter((id) => id !== s.id);
  if (!s.span)
    for (let i = 1; i < s.path.length - 1; i++) {
      const t = world.tile(s.path[i]);
      if (t?.occ?.kind === 'road' && t.occ.id === s.id) t.occ = null;
    }
  world.segments.delete(s.id);
  const dropAt = s.carrier.pos < 0.5 ? a : b;
  for (const item of s.carrier.load) {
    if (dropAt) arrive(world, item, dropAt);
    else vanish(world, item);
  }
  s.carrier.load = [];
  world.markDirty();
}

function removeJunction(world: World, j: Junction): void {
  for (const sid of [...j.segs]) {
    const s = world.segments.get(sid);
    if (!s) continue;
    const load = s.carrier.load;
    s.carrier.load = [];
    removeSegment(world, s);
    const other = world.junctions.get(s.a === j.id ? s.b : s.a);
    for (const item of load) {
      if (other) arrive(world, item, other);
      else vanish(world, item);
    }
  }
  for (const item of j.items) vanish(world, item);
  j.items = [];
  if (j.door != null) {
    const b = world.buildings.get(j.door);
    if (b) removeBuilding(world, b);
  }
  const t = world.tile(j);
  if (t?.occ?.kind === 'junction' && t.occ.id === j.id) t.occ = null;
  world.junctions.delete(j.id);
  world.markDirty();
}

function removeBuilding(world: World, b: Building): void {
  const recycler = world.support('recycler', b.door);
  if (recycler && recycler !== b) {
    const cache = nearestStore(world, b.door);
    const refund = Math.floor((b.state === 'site' ? b.got : BUILDINGS[b.kind].cost) * TUNING.recyclerRefund);
    if (cache && refund) {
      const n = Math.min(refund, storeSpace(cache));
      for (let i = 0; i < n; ++i) spawnItem(world, recycler, 'hardware', cache);
      world.events.push({ type: 'toast', text: messages.recycled(n) });
    }
  }
  world.buildings.delete(b.id);
  for (const w of world.workers.values()) {
    if (w.job === b.id) sendHome(world, w);
    if (w.home === b.id) {
      const job = w.job && world.buildings.get(w.job);
      if (job && job.state === 'active') job.state = 'empty';
      rehome(world, w);
    }
  }
  const t = world.tile(b);
  if (t?.occ?.kind === 'building' && t.occ.id === b.id) t.occ = null;
  const door = world.junctions.get(b.door);
  if (door && door.door === b.id) door.door = null;
  world.markDirty();
}
