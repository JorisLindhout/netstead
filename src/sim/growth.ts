import { distance, hkey, neighbors, type Hex } from '../hex';
import { PATCH_HARVESTER } from '../defs';
import { mulberry32 } from '../rng';
import { clientNames, type Client, type ClientKind } from './living';
import type { World } from './world';
import type { Tile } from './mapgen';
import { serve } from './service';
import { tickIncidents } from './incidents';

export function settlePlot(w: World, t: Tile, kind: ClientKind): Client {
  if (t.land < 0 || t.patch || t.occ) throw Error('Occupied client site');
  const l = w.living;
  const c: Client = {
    id: l.nextId++,
    kind,
    q: t.q,
    r: t.r,
    level: 1,
    land: t.land,
    age: 0,
    population: 0,
    node: null,
    route: [],
    demand: 0,
    served: 0,
    latency: 0,
    satisfaction: 0.8,
    status: 'offline',
    priority: false,
    income: 0,
    badTime: 0,
  };
  l.clients.set(c.id, c);
  t.occ = { kind: 'client', id: c.id };
  w.version++;
  return c;
}

export function acquisition(c: Client) {
  return c.status === 'abandoned' || c.age < 16 ? 0 : 5 * c.level;
}
export function reclaim(w: World, t: Tile) {
  if (t.occ?.kind !== 'client') return 'No client here';
  const l = w.living,
    c = l.clients.get(t.occ.id)!;
  const price = acquisition(c);
  if (l.balance < price) return 'Need ' + price + ' credits to relocate these clients.';
  l.balance -= price;
  if (price)
    for (const other of l.clients.values())
      if (distance(other, c) <= 2) other.satisfaction = Math.max(0, other.satisfaction - 0.1);
  l.clients.delete(c.id);
  t.occ = null;
  w.version++;
  return null;
}

function industry(w: World, t: Hex) {
  for (const h of neighbors(t)) {
    const b = w.buildingAt(h);
    if (b && ['powerStation', 'workshop', 'diver', 'glassworks', 'recycler', 'batteryWorks'].includes(b.kind))
      return true;
  }
  return false;
}

export function plotInfo(w: World, t: Tile): [number, string] {
  if (t.land < 0 || t.occ || t.patch || !w.lands[t.land].reached) return [0, 'No available plot'];
  if (w.project && distance(w.project.to, t) === 0) return [0, 'Reserved for a cable landing'];
  // Preserve a first extraction plot and its entrance at each local source.
  for (const patch of w.patchTiles) {
    if (patch.land !== t.land || distance(patch, t) > 2) continue;
    if (
      ![...w.buildings.values()].some(
        (b) => b.land === t.land && distance(b, patch) <= 2 && PATCH_HARVESTER[patch.patch!] === b.kind,
      )
    )
      return [0, 'Reserved for resource extraction'];
  }
  const l = w.living;
  let score = 0;
  let nearby = false;
  for (const j of w.junctions.values()) {
    const d = distance(j, t);
    if (d > 2 || !j.segs.length || w.tile(j)?.land !== t.land) continue;
    nearby = true;
    if (!l.available.has(j.id)) continue;
    for (const sid of j.segs) {
      const stats = l.links.get(sid);
      if (!stats || l.faults.has(sid) || !stats.capacity) continue;
      const spare = 1 - stats.load / stats.capacity;
      if (spare < 0.05) continue;
      score = Math.max(score, 0.37 + spare * 0.31 + (d === 1 ? 0.1 : 0) + (stats.redundant ? 0.12 : 0));
    }
  }
  if (!score) return [0, nearby ? 'No spare route to a provider' : 'Needs a connected Node within two hexes'];
  const noisy = industry(w, t);
  const local = [...l.clients.values()].filter((c) => distance(c, t) <= 2 && c.age >= 16);
  if (local.some((c) => c.satisfaction < 0.45)) return [0, 'Nearby clients need better service'];
  return [
    Math.min(1, score + (local.length ? 0.09 : 0) - (noisy ? 0.24 : 0)),
    noisy ? 'Nearby industry limits housing' : 'Within reach of a Node with spare capacity',
  ];
}
export function suitability(w: World, t: Tile) {
  return plotInfo(w, t)[0];
}

function develop(w: World) {
  const l = w.living;
  const candidates = new Map<number, Tile>();

  for (const j of w.junctions.values()) {
    if (!j.segs.length || !l.available.has(j.id)) continue;
    for (const a of neighbors(j))
      for (const h of neighbors(a)) {
        const t = w.tile(h);
        if (t && !t.occ && !t.patch && t.land >= 0) candidates.set(hkey(t.q, t.r), t);
      }
  }
  const rng = mulberry32(w.seed ^ Math.floor(w.time));
  let best = 0,
    plot: Tile | undefined;
  for (const t of candidates.values()) {
    const score = suitability(w, t) * (0.76 + 0.48 * rng());
    if (score > best) {
      plot = t;
      best = score;
    }
  }
  if (!plot) return;
  const local = [...l.clients.values()].filter((c) => c.land === plot!.land && c.status !== 'abandoned');
  const n = local.length;
  const options: ClientKind[] = [
    'house',
    'house',
    'shop',
    'house',
    'office',
    'gaming',
    'studio',
    'hospital',
    'university',
  ];
  let kind = options[n % options.length];
  if (n >= 3 && w.isShore(plot)) kind = 'hotel';
  else if (n >= 4 && plot.land === 3 && n % 2 === 0) kind = 'studio';
  else if (n >= 4 && plot.land === 4 && n % 2 === 0) kind = 'office';
  if (n >= 2 && industry(w, plot) && kind === 'house') kind = 'shop';
  settlePlot(w, plot, kind);
  if (l.clients.size === 1 || n === 0)
    w.events.push({
      type: 'toast',
      text: clientNames[kind] + ' planned on ' + w.lands[plot.land].name + ' · keep nearby Nodes online.',
    });
}

export function tickTown(w: World, dt: number) {
  const l = w.living;
  l.clock += dt;
  if (l.clock < 1 - 1e-8) return;
  l.clock -= 1;
  for (const c of l.clients.values()) {
    c.age++;
    if (c.status === 'abandoned') continue;
    if (c.level < 3 && c.age > 150 * c.level && c.satisfaction > 0.88 && c.status === 'excellent' && c.age % 30 === 0)
      c.level++;
  }
  tickIncidents(w);
  serve(w, 1);
  if (w.time >= l.nextGrowth) {
    l.nextGrowth = w.time + 20;
    if (l.uptime >= 0.68 && w.meters.joy > 0.45) develop(w);
  }
}
