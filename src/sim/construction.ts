import { BUILDINGS, needsCrew, TUNING } from '../defs';
import { copy } from '../copy';
import { messages } from '../content/en/simulation';
import { doorHasRoom, spawnItem } from './logistics';
import type { World, Building } from './world';

export function tickConstruction(world: World, b: Building, dt: number) {
  b.wantWork = false;
  b.working = false;
  if (b.got >= b.need) {
    const time = b.state === 'site' ? TUNING.buildTime : TUNING.upgradeTime;
    b.buildProgress += dt / time;
    if (b.buildProgress >= 1) {
      world.events.push({ type: 'built' });
      if (b.state === 'upgrading') {
        b.tier = b.tier === 1 ? 2 : 3;
        b.state = world.crewAt(b) ? 'active' : 'empty';
      } else if (needsCrew(b.kind)) b.state = 'empty';
      else {
        b.state = 'active';
        world.fillBeds(b);
        if (b.kind === 'hotspot') {
          const n = world.occupantsOf(b.id);
          if (n) world.events.push({ type: 'toast', text: copy.toast.crewMovedIn(n) });
        }
      }
      b.buildProgress = 0;
      b.pulse = 1;
      world.version++;
    }
  }
}

export function startUpgrade(world: World, b: Building): string | null {
  if (!world.canUpgrade(b)) return copy.place.cantUpgrade;
  const cost = TUNING.tiers[b.tier].upgradeCost;
  // A Hardware Factory cannot produce its own missing materials while shut down.
  // Reserve them now, dispatching real cargo from connected stores.
  const local = b.kind === 'workshop' ? Math.min(cost, b.out) : 0;
  const stores: Building[] = [];
  const available = (s: Building) =>
    Math.min(s.inv.hardware, TUNING.junctionCap - world.junctions.get(s.door)!.items.length);
  if (b.kind === 'workshop') {
    const dist = world.distTo(b.door);
    for (const s of world.buildings.values()) {
      if (
        s.state === 'active' &&
        BUILDINGS[s.kind].storeCap &&
        s.inv.hardware > 0 &&
        dist.has(s.door) &&
        doorHasRoom(world, s)
      )
        stores.push(s);
    }
    stores.sort((a, b) => dist.get(a.door)! - dist.get(b.door)!);
    if (local + stores.reduce((n, s) => n + available(s), 0) < cost) return messages.upgrade(cost);
  }
  b.state = 'upgrading';
  b.need = cost;
  b.out -= local;
  b.got = local;
  for (const s of stores) {
    while (available(s) > 0 && b.got + b.incoming.hardware < cost) {
      s.inv.hardware--;
      spawnItem(world, s, 'hardware', b);
    }
  }
  b.buildProgress = 0;
  b.working = false;
  world.version++;
  return null;
}
