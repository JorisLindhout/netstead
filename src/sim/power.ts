import { SPECIALTY } from './mapgen';
import { BUILDINGS, TUNING } from '../defs';
import type { World, Building } from './world';

export function tickPower(world: World, dt: number): void {
  interface Net {
    supply: number;
    demand: number;
    stores: Building[];
    members: Building[];
  }
  const nets = new Map<number, Net>();
  let charge = 0;
  for (const b of world.buildings.values()) {
    if (b.state !== 'active') continue;
    const root = world.compOf(b.door);
    let n = nets.get(root);
    if (!n) nets.set(root, (n = { supply: 0, demand: 0, stores: [], members: [] }));
    n.members.push(b);
    if (b.kind === 'hub') n.supply += TUNING.hubPower;
    if (b.kind === 'powerStation') {
      if (b.burn <= 0 && b.inv.battery > 0) {
        b.inv.battery--;
        b.burn = TUNING.tiers[b.tier].burnTime;
        b.pulse = 1;
      }
      b.working = b.burn > 0;
      b.wantWork = b.working;
      if (b.burn > 0) {
        const pace = TUNING.stationBase + TUNING.stationMorale * (world.crewAt(b)?.sat ?? 0);
        n.supply +=
          TUNING.tiers[b.tier].stationPower *
          pace *
          (world.lands[b.land].specialty === SPECIALTY.geothermal ? TUNING.specialtyMultiplier : 1);
        b.burn -= dt;
      }
    }
    if (BUILDINGS[b.kind].storeCap) {
      n.stores.push(b);
      charge += b.charge;
    }
    if (b.wantWork) n.demand += BUILDINGS[b.kind].power * TUNING.tiers[b.tier].powerDraw;
  }

  let S = 0;
  let D = 0;
  for (const n of nets.values()) {
    S += n.supply;
    D += n.demand;
    let ratio = 1;
    if (n.supply >= n.demand) {
      let surplus = (n.supply - n.demand) * dt * TUNING.storageEfficiency;
      for (const st of n.stores) {
        const add = Math.min(surplus, TUNING.chargeCap - st.charge);
        st.charge += add;
        surplus -= add;
      }
    } else {
      let deficit = (n.demand - n.supply) * dt;
      for (const st of n.stores) {
        const take = Math.min(deficit, st.charge);
        st.charge -= take;
        deficit -= take;
      }
      if (deficit > 1e-9) ratio = Math.max(0, 1 - deficit / (n.demand * dt));
    }
    for (const b of n.members) b.warm = ratio;
  }
  world.stats.supply = S;
  world.stats.demand = D;
  world.stats.charge = charge;
}
