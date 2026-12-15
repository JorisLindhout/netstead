import { MAINTENANCE } from './config/network';
import { storageText } from './content/en/storage';
import { encode, restore } from './persistence/codec';
import { researchWeather } from './sim/weather';
import { protectionCost, type ClientKind } from './sim/living';
import type { World } from './sim/world';
import type { BuildingKind } from './defs';
import type { Hex } from './hex';

export { encode, restore };

export type Command =
  | { type: 'place'; kind: BuildingKind; at: Hex }
  | { type: 'node' | 'clear'; at: Hex }
  | { type: 'link'; path: Hex[] }
  | { type: 'span'; from: Hex; to: Hex }
  | { type: 'unlink' | 'upgrade' | 'priority' | 'cache' | 'express' | 'cargo'; id: number }
  | { type: 'classPriority'; kind: ClientKind | null }
  | { type: 'clientPriority' | 'faultPriority'; id: number }
  | { type: 'preventive' | 'weatherResearch' | 'satelliteMode' }
  | { type: 'recover' };

function apply(w: World, c: Command): string | null {
  switch (c.type) {
    case 'weatherResearch':
      return researchWeather(w);
    case 'satelliteMode':
      w.living.emergencyOnly = !w.living.emergencyOnly;
      return null;
    case 'preventive': {
      const price = protectionCost(w.living);
      if (w.living.protectedUntil > w.time) return storageText.maintenanceActive;
      if (w.living.balance < price) return storageText.maintenanceCost(price);
      w.living.balance -= price;
      w.living.protectedUntil = w.time + MAINTENANCE.duration;
      return null;
    }
    case 'classPriority':
      w.living.priority = c.kind;
      return null;
    case 'clientPriority': {
      const client = w.living.clients.get(c.id);
      if (!client) return storageText.missingClient;
      client.priority = !client.priority;
      return null;
    }
    case 'faultPriority': {
      const fault = w.living.faults.get(c.id);
      if (!fault) return storageText.repairComplete;
      fault.priority = !fault.priority;
      return null;
    }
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
      return w.recover() ? null : storageText.recharging;
    case 'cargo':
    case 'express': {
      const s = w.segments.get(c.id);
      if (!s) return storageText.missingLink;
      if (c.type === 'express') return w.upgradeLink(s);
      w.cycleCargo(s);
      return null;
    }
    case 'cache':
    case 'upgrade':
    case 'priority': {
      const b = w.buildings.get(c.id);
      if (!b) return storageText.missingBuilding;
      if (c.type === 'upgrade') return w.upgrade(b);
      if (c.type === 'cache') w.cycleCache(b);
      else w.prioritize(b);
      return null;
    }
  }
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
