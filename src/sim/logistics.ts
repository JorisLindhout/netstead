import { LOGISTICS } from '../config/logistics';
import { BUILDINGS, GOODS, TUNING, needsCrew, type Good } from '../defs';
import { route } from './routing';
import type { World, Item, Junction, Building } from './world';
export function arrive(world: World, item: Item, j: Junction): void {
  const b = world.buildings.get(item.dest);
  if (b && b.door === j.id) {
    deliver(world, b, item);
    return;
  }
  item.waited = 0;
  j.items.push(item);
  route(world, item, j);
}

function deliver(world: World, b: Building, item: Item): void {
  const g = item.good;
  b.incoming[g] = Math.max(0, b.incoming[g] - 1);
  b.pulse = Math.max(b.pulse, 0.5);
  if (b.state !== 'active') {
    if (g === 'hardware') b.got++;
    else b.inv[g]++;
    return;
  }
  if (b.kind === 'cableYard' && world.project && (g === 'copper' || g === 'hardware')) {
    world.project[g]++;
    return;
  }
  b.inv[g]++;
}

export function vanish(world: World, item: Item): void {
  const b = world.buildings.get(item.dest);
  if (b) b.incoming[item.good] = Math.max(0, b.incoming[item.good] - 1);
}

export function spawnItem(world: World, src: Building, good: Good, dest: Building): void {
  const j = world.junctions.get(src.door)!;
  dest.incoming[good]++;
  const item: Item = { id: world.id(), good, dest: dest.id, nextSeg: -1, waited: 0 };
  src.pulse = 1;
  arrive(world, item, j);
}

// ------------------------------------------------------------- dispatch

function demandOf(world: World, b: Building, good: Good): number {
  const def = BUILDINGS[b.kind];
  if (b.state !== 'active') {
    return good === 'hardware' ? b.need - b.got - b.incoming.hardware : 0;
  }
  if (b.kind === 'cableYard') {
    const p = world.project;
    if (p && world.cableYardFor(p.from)?.id === b.id) {
      const copperNeed = p.copperNeed ?? TUNING.spanCopper;
      const hardwareNeed = p.hardwareNeed ?? TUNING.spanHardware;
      if (good === 'copper') return copperNeed - p.copper - b.incoming.copper;
      if (good === 'hardware') return hardwareNeed - p.hardware - b.incoming.hardware;
    }
  }
  if (b.kind === 'depot' && good === 'hardware') return LOGISTICS.depotReserve - b.inv.hardware - b.incoming.hardware;
  if (b.kind === 'cache' && b.cached === good) {
    return Math.min(storeSpace(b), LOGISTICS.cacheReserve - b.inv[good] - b.incoming[good]);
  }
  if (needsCrew(b.kind) && good === 'streams') {
    const queued = b.inv.streams + b.incoming.streams;
    if (queued >= TUNING.crewScrollCap) return 0;
    const sat = world.crewAt(b)?.sat ?? 1;
    if (sat > LOGISTICS.jobSatisfied) return 0;
    return TUNING.crewScrollCap - queued;
  }
  if (b.kind === 'hotspot' && good === 'streams' && world.occupantsOf(b.id)) {
    const hungry = [...world.workers.values()].some(
      (w) => w.home === b.id && w.state === 'home' && w.sat < LOGISTICS.homeHungry,
    );
    return hungry ? TUNING.crewScrollCap - b.inv.streams - b.incoming.streams : 0;
  }
  if (def.input === good) return TUNING.inputCap - b.inv[good] - b.incoming[good];
  return 0;
}

export function doorHasRoom(world: World, b: Building): boolean {
  const j = world.junctions.get(b.door);
  return !!j && j.items.length < TUNING.junctionCap;
}

function findSupply(world: World, good: Good, target: Building): Building | undefined {
  const dist = world.distTo(target.door);
  let best: Building | undefined;
  let bestCost = Infinity;
  for (const b of world.buildings.values()) {
    if (b === target || b.state !== 'active') continue;
    // Refill selected Warehouses from producers and Hub surpluses only.
    // Two Warehouses requesting the same cargo must never trade in a loop.
    if (target.kind === 'cache' && (b.kind === 'cache' || (b.kind === 'hub' && b.inv[good] <= TUNING.storeReserve)))
      continue;
    const def = BUILDINGS[b.kind];
    const has = def.storeCap ? b.inv[good] > 0 : def.output === good && b.out > 0;
    if (!has) continue;
    const d = dist.get(b.door);
    if (d === undefined || !doorHasRoom(world, b)) continue;
    const cost = d + (def.storeCap && b.cached !== good ? LOGISTICS.uncachedCost : 0);
    if (cost < bestCost) {
      bestCost = cost;
      best = b;
    }
  }
  return best;
}

export function storeSpace(b: Building): number {
  const cap = BUILDINGS[b.kind].storeCap ?? 0;
  let used = 0;
  for (const g of GOODS) used += b.inv[g] + b.incoming[g];
  return cap - used;
}

export function nearestStore(world: World, fromDoor: number, accept?: (b: Building) => boolean): Building | undefined {
  const dist = world.distTo(fromDoor);
  let best: Building | undefined;
  let bestD = Infinity;
  for (const b of world.buildings.values()) {
    if (!BUILDINGS[b.kind].storeCap || b.state !== 'active' || storeSpace(b) <= 0) continue;
    if (accept && !accept(b)) continue;
    const d = dist.get(b.door);
    if (d !== undefined && d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return best;
}

export function dispatch(world: World): void {
  const list = [...world.buildings.values()];
  const offset = Math.floor(world.time * LOGISTICS.rotationRate) % Math.max(1, list.length);
  list.push(...list.splice(0, offset));
  list.sort(
    (a, b) =>
      Number(b.priority) - Number(a.priority) ||
      Number(a.kind === 'cache') - Number(b.kind === 'cache') ||
      a.sat - b.sat,
  );
  for (const b of list) {
    for (const good of GOODS) {
      let want = Math.min(LOGISTICS.batch, demandOf(world, b, good));
      while (want-- > 0) {
        const src = findSupply(world, good, b);
        if (!src) break;
        if (BUILDINGS[src.kind].storeCap) src.inv[good]--;
        else src.out--;
        spawnItem(world, src, good, b);
      }
    }
  }

  // Unwanted output drifts to the nearest Store, Settlers-style, until the Store has a small reserve.
  for (const b of list) {
    const def = BUILDINGS[b.kind];
    if (b.state !== 'active' || def.storeCap || !def.output || b.out < TUNING.outputCap) continue;
    if (!doorHasRoom(world, b)) continue;
    const good = def.output;
    const cache = nearestStore(world, b.door, (s) => s.inv[good] + s.incoming[good] < TUNING.storeReserve);
    if (!cache) continue;
    b.out--;
    spawnItem(world, b, def.output, cache);
  }

  // Orphans look for a Store; stuck ones eventually fade.
  for (const j of world.junctions.values()) {
    for (const item of [...j.items]) {
      if (item.dest !== -1 && item.nextSeg !== -1) continue;
      if (item.dest !== -1 && item.waited < LOGISTICS.rerouteAfter) continue;
      if (item.dest !== -1) {
        vanish(world, item);
        item.dest = -1;
      }
      const cache = nearestStore(world, j.id);
      if (cache) {
        item.dest = cache.id;
        cache.incoming[item.good]++;
        j.items.splice(j.items.indexOf(item), 1);
        arrive(world, item, j);
      } else if (item.waited > LOGISTICS.discardAfter) {
        j.items.splice(j.items.indexOf(item), 1);
      }
    }
  }
}
