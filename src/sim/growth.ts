import type { GameMessage } from './messages';
import { GROWTH, PLOTS } from '../config/clients';
import { ARCHIPELAGO } from '../config/islands';
import { NETWORK } from '../config/network';
import { distance, hkey, neighbors, type Hex } from '../hex';
import { PATCH_HARVESTER, TUNING } from '../defs';
import { mulberry32 } from '../rng';
import { type Client, type ClientKind } from './living';
import type { World } from './world';
import type { Tile } from './mapgen';
import { plans, serve } from './service';
import { tickIncidents } from './incidents';
import { power } from './numeric';

export function settlePlot(w: World, t: Tile, kind: ClientKind): Client {
  if (t.land < 0 || t.height > ARCHIPELAGO.terrain.growthMaxHeight || t.patch || t.occ)
    throw Error('Occupied client site');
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
    satisfaction: GROWTH.initialSatisfaction,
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
  if (
    tile.occ ||
    tile.patch ||
    tile.height > ARCHIPELAGO.terrain.growthMaxHeight ||
    tile.land !== c.land ||
    distance(c, tile) !== 1
  )
    throw Error('Invalid campus site');
  c.annex = { q: tile.q, r: tile.r };
  tile.occ = { kind: 'client', id: c.id };
}

export function acquisition(c: Client) {
  return c.status === 'abandoned' || c.age < GROWTH.settledAge ? 0 : GROWTH.relocationPerLevel * c.level;
}
export function reclaim(w: World, t: Tile): GameMessage | null {
  if (t.occ?.kind !== 'client') return 'noClient';
  const l = w.living,
    c = l.clients.get(t.occ.id)!;
  const price = acquisition(c);
  if (l.balance < price) return { id: 'relocation', price };
  l.balance -= price;
  if (price)
    for (const other of l.clients.values())
      if (distance(other, c) <= PLOTS.relocationRadius)
        other.satisfaction = Math.max(0, other.satisfaction - GROWTH.relocationPenalty);
  l.clients.delete(c.id);
  w.tile(c)!.occ = null;
  if (c.annex) w.tile(c.annex)!.occ = null;
  w.version++;
  return null;
}

function industry(w: World, t: Hex) {
  for (const h of neighbors(t)) {
    const b = w.buildingAt(h);
    if (b && PLOTS.noisyBuildings.includes(b.kind)) return true;
  }
  return false;
}

export function plotInfo(w: World, t: Tile): [number, GameMessage] {
  if (t.land < 0 || t.height > ARCHIPELAGO.terrain.growthMaxHeight || t.occ || t.patch || !w.lands[t.land].reached)
    return [0, 'noPlot'];
  if (w.project && distance(w.project.to, t) === 0) return [0, 'landing'];
  // Preserve a first extraction plot and its entrance at each local source.
  for (const patch of w.patchTiles) {
    if (patch.land !== t.land || distance(patch, t) > TUNING.harvestReach) continue;
    if (
      ![...w.buildings.values()].some(
        (b) =>
          b.land === t.land && distance(b, patch) <= TUNING.harvestReach && PATCH_HARVESTER[patch.patch!] === b.kind,
      )
    )
      return [0, 'extraction'];
  }
  const l = w.living;
  let score = 0;
  let nearby = false;
  for (const j of w.junctions.values()) {
    const d = distance(j, t);
    if (d > NETWORK.accessRadius || !j.segs.length || w.tile(j)?.land !== t.land) continue;
    nearby = true;
    const path = l.headroom.get(j.id);
    if (
      !path ||
      path.mbps < GROWTH.minHeadroom ||
      path.ms + NETWORK.accessMs * power(d, NETWORK.accessExponent) > GROWTH.maxLatency
    )
      continue;
    for (const sid of j.segs) {
      const stats = l.links.get(sid);
      if (!stats || l.faults.has(sid) || !stats.capacity) continue;
      const spare = 1 - stats.load / stats.capacity;
      if (spare < GROWTH.minSpare) continue;
      score = Math.max(
        score,
        PLOTS.base + spare * PLOTS.spare + (d === 1 ? PLOTS.adjacent : 0) + (stats.redundant ? PLOTS.redundant : 0),
      );
    }
  }
  if (!score) return [0, nearby ? 'spare' : 'nearby'];
  const noisy = industry(w, t);
  const local = [...l.clients.values()].filter(
    (c) => distance(c, t) <= PLOTS.neighborhoodRadius && c.age >= GROWTH.settledAge,
  );
  if (local.some((c) => c.satisfaction < GROWTH.unhappy)) return [0, 'unhappy'];
  return [
    Math.min(1, score + (local.length ? PLOTS.neighbors : 0) - (noisy ? PLOTS.industry : 0)),
    noisy ? 'industry' : 'viable',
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
    if (
      d <= NETWORK.accessRadius &&
      path.ms + NETWORK.accessMs * power(d, NETWORK.accessExponent) <= plan.ms &&
      w.tile(j)?.land === w.tile(t)?.land
    )
      return true;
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
        if (t && !t.occ && !t.patch && t.land >= 0 && t.height <= ARCHIPELAGO.terrain.growthMaxHeight)
          candidates.set(hkey(t.q, t.r), t);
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
    const nearby = district.filter((c) => distance(c, t) <= PLOTS.marketRadius);
    const homes = nearby.filter((c) => c.kind === 'house').length;
    const quiet = !industry(w, t);
    const campus = district.length >= PLOTS.campusPlots ? campusSite(w, t) : undefined;
    const weights: Partial<Record<ClientKind, number>> = {
      house: quiet ? PLOTS.house.quiet : PLOTS.house.noisy,
      shop: homes >= PLOTS.shop.homes ? PLOTS.shop.weight : 0,
      office: district.length >= PLOTS.office.plots ? (quiet ? PLOTS.office.quiet : PLOTS.office.noisy) : 0,
      gaming: homes >= PLOTS.gaming.homes ? PLOTS.gaming.weight : 0,
      studio:
        district.length >= PLOTS.studio.plots
          ? t.land === PLOTS.studio.preferredIsland
            ? PLOTS.studio.preferred
            : PLOTS.studio.other
          : 0,
      hotel: district.length >= PLOTS.hotel.plots && w.isShore(t) ? PLOTS.hotel.weight : 0,
      hospital: quiet && campus && homes >= PLOTS.hospital.homes ? PLOTS.hospital.weight : 0,
      university: quiet && campus && district.length >= PLOTS.university.plots ? PLOTS.university.weight : 0,
    };
    for (const kind of Object.keys(weights) as ClientKind[]) {
      const count = nearby.filter((c) => c.kind === kind).length;
      const variety = 1 + count * (kind === 'house' ? PLOTS.homeRepeat : PLOTS.otherRepeat);
      const score = (base * weights[kind]! * (PLOTS.randomBase + rng() * PLOTS.randomRange)) / variety;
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
      message: { id: 'planned', client: kind, land: plot.land },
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
    if (
      upgraded ||
      c.level >= GROWTH.maxLevel ||
      c.age <= GROWTH.minLevelAge * c.level ||
      c.age % GROWTH.upgradeInterval !== 0
    )
      continue;
    if (
      c.status === 'excellent' &&
      c.satisfaction > GROWTH.upgradeSatisfaction &&
      fits(w, c, c.kind, NETWORK.levelIncrease)
    ) {
      c.level++;
      upgraded = true;
    }
  }
  tickIncidents(w);
  serve(w, 1);
  if (w.time >= l.nextGrowth) {
    l.nextGrowth = w.time + GROWTH.interval;
    if (w.meters.joy > GROWTH.minJoy) develop(w);
  }
}
