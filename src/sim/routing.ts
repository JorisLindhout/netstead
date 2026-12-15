import { LOGISTICS } from '../config/logistics';
import type { World, Segment, Junction, Item } from './world';
import { roadEffects } from './wear';

export function components(world: World) {
  const parent = new Map<number, number>();
  const find = (x: number): number => {
    let p = parent.get(x) ?? x;
    while (p !== (parent.get(p) ?? p)) p = parent.get(p) ?? p;
    parent.set(x, p);
    return p;
  };
  for (const j of world.junctions.values()) parent.set(j.id, j.id);
  for (const s of world.segments.values()) {
    const ra = find(s.a);
    const rb = find(s.b);
    if (ra !== rb) parent.set(ra, rb);
  }
  const comp = new Map<number, number>();
  for (const j of world.junctions.values()) comp.set(j.id, find(j.id));
  return comp;
}

function segCost(s: Segment, toward: Junction | undefined): number {
  const base = s.len * (s.span ? LOGISTICS.seaCost : 1) * (s.express ? LOGISTICS.expressCost : 1) * roadEffects(s).cost;
  return (
    base +
    (toward ? toward.items.length * LOGISTICS.queueCost : 0) +
    (s.carrier.load.length > 0 ? LOGISTICS.loadCost : 0)
  );
}

// Reverse shortest paths share one search among all deliveries to the same destination.
export function distances(world: World, target: number) {
  const dist = new Map<number, number>([[target, 0]]);
  const done = new Set<number>();
  const open = [target];
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (dist.get(open[i])! < dist.get(open[bi])!) bi = i;
    const cur = open.splice(bi, 1)[0];
    if (done.has(cur)) continue;
    done.add(cur);
    const j = world.junctions.get(cur);
    if (!j) continue;
    const d = dist.get(cur)!;
    for (const sid of j.segs) {
      const s = world.segments.get(sid)!;
      const other = s.a === cur ? s.b : s.a;
      const nd = d + segCost(s, j);
      if (nd < (dist.get(other) ?? Infinity)) {
        dist.set(other, nd);
        open.push(other);
      }
    }
  }

  return dist;
}

export function route(world: World, item: Item, j: Junction): void {
  const b = world.buildings.get(item.dest);
  if (!b) {
    item.dest = -1;
    item.nextSeg = -1;
    return;
  }
  const dist = world.distTo(b.door);
  let best = -1;
  let bestCost = Infinity;
  for (const sid of j.segs) {
    const s = world.segments.get(sid)!;
    const other = s.a === j.id ? s.b : s.a;
    const d = dist.get(other);
    if (d === undefined) continue;
    const cost = d + segCost(s, world.junctions.get(other));
    if (cost < bestCost) {
      bestCost = cost;
      best = sid;
    }
  }
  item.nextSeg = best;
}

export function junctionPath(world: World, from: number, to: number): number[] | null {
  if (from === to) return [from];
  const dist = world.distTo(to);
  if (!dist.has(from)) return null;
  const path = [from];
  let cur = from;
  while (cur !== to) {
    const j = world.junctions.get(cur);
    if (!j) return null;
    let best: number | undefined;
    let bestD = Infinity;
    for (const sid of j.segs) {
      const s = world.segments.get(sid)!;
      const other = s.a === cur ? s.b : s.a;
      const d = dist.get(other);
      if (d === undefined || d >= dist.get(cur)!) continue;
      const cost = d + segCost(s, world.junctions.get(other));
      if (cost < bestD) {
        bestD = cost;
        best = other;
      }
    }
    if (best === undefined) return null;
    path.push(best);
    cur = best;
  }
  return path;
}
