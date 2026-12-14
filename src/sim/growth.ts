import { distance, hkey, neighbors, type Hex } from '../hex';
import { PATCH_HARVESTER } from '../defs';
import { mulberry32 } from '../rng';
import { clientNames, type Client, type ClientKind } from './living';
import type { World } from './world';
import type { Tile } from './mapgen';
import { plans, serve } from './service';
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

export function reserveAnnex(c: Client, tile: Tile) {
  if (tile.occ || tile.patch || tile.land !== c.land || distance(c, tile) !== 1) throw Error('Invalid campus site');
  c.annex = { q: tile.q, r: tile.r };
  tile.occ = { kind: 'client', id: c.id };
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
  w.tile(c)!.occ = null;
  if (c.annex) w.tile(c.annex)!.occ = null;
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
    const path = l.headroom.get(j.id);
    if (!path || path.mbps < 3.84 || path.ms + 4 * d ** 2 > 100) continue;
    for (const sid of j.segs) {
      const stats = l.links.get(sid);
      if (!stats || l.faults.has(sid) || !stats.capacity) continue;
      const spare = 1 - stats.load / stats.capacity;
      if (spare < 0.05) continue;
      score = Math.max(score, 0.37 + spare * 0.31 + (d === 1 ? 0.1 : 0) + (stats.redundant ? 0.12 : 0));
    }
  }
  if (!score)
    return [0, nearby ? 'Needs spare bandwidth and a low-latency route' : 'Needs a connected Node within two hexes'];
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

// A prospective tenant must fit at its daily peak, including last-mile latency.
function fits(w: World, t: Hex, kind: ClientKind, scale = 1) {
  const plan = plans[kind];
  for (const j of w.junctions.values()) {
    const path = w.living.headroom.get(j.id);
    if (!path || path.mbps < plan.mbps * (1 + Math.abs(plan.peak)) * scale) continue;
    const d = distance(t, j);
    if (d <= 2 && path.ms + 4 * d ** 2 <= plan.ms && w.tile(j)?.land === w.tile(t)?.land) return true;
  }
  return false;
}

function campusSite(w: World, t: Tile) {
  return neighbors(t)
    .map((h) => w.tile(h))
    .find((a) => a && a.land === t.land && suitability(w, a) > 0);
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
  const residents = [...l.clients.values()].filter((c) => c.status !== 'abandoned');
  const districts = w.lands.map((land) => residents.filter((c) => c.land === land.id));
  let best = 0;
  let choice: { tile: Tile; kind: ClientKind; annex?: Tile } | undefined;
  for (const t of candidates.values()) {
    const base = suitability(w, t);
    if (!base) continue;
    const district = districts[t.land];
    const nearby = district.filter((c) => distance(c, t) <= 3);
    const homes = nearby.filter((c) => c.kind === 'house').length;
    const quiet = !industry(w, t);
    const campus = district.length >= 5 ? campusSite(w, t) : undefined;
    const weights: Partial<Record<ClientKind, number>> = {
      house: quiet ? 1 : 0.5,
      shop: homes >= 2 ? 1.55 : 0,
      office: district.length >= 3 ? (quiet ? 1 : 1.4) : 0,
      gaming: homes >= 2 ? 1.15 : 0,
      studio: district.length >= 4 ? (t.land === 3 ? 1.7 : 1) : 0,
      hotel: district.length >= 3 && w.isShore(t) ? 1.6 : 0,
      hospital: quiet && campus && homes ? 1.8 : 0,
      university: quiet && campus && district.length >= 7 ? 1.8 : 0,
    };
    for (const kind of Object.keys(weights) as ClientKind[]) {
      const count = nearby.filter((c) => c.kind === kind).length;
      const variety = 1 + count * (kind === 'house' ? 0.12 : 0.9);
      const score = (base * weights[kind]! * (0.85 + rng() * 0.3)) / variety;
      if (score <= best || !fits(w, t, kind)) continue;
      best = score;
      choice = { tile: t, kind, annex: kind === 'hospital' || kind === 'university' ? campus : undefined };
    }
  }
  if (!choice) return;
  const { tile: plot, kind, annex } = choice;
  const n = districts[plot.land].length;
  const client = settlePlot(w, plot, kind);
  if (annex) reserveAnnex(client, annex);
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
  let upgraded = false;
  for (const c of l.clients.values()) {
    c.age++;
    if (upgraded || c.level >= 3 || c.age <= 150 * c.level || c.age % 30 !== 0) continue;
    if (c.status === 'excellent' && c.satisfaction > 0.92 && fits(w, c, c.kind, 0.6)) {
      c.level++;
      upgraded = true;
    }
  }
  tickIncidents(w);
  serve(w, 1);
  if (w.time >= l.nextGrowth) {
    l.nextGrowth = w.time + 20;
    if (w.meters.joy > 0.45) develop(w);
  }
}
