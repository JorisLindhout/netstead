import { DOOR_DIR, add, distance, keyOf, neighbors, type Hex } from '../hex';
import { reserveAnnex, settlePlot } from '../sim/growth';
import { damage, startWeather, tickIncidents } from '../sim/incidents';
import { newLiving, type ClientKind } from '../sim/living';
import { serve } from '../sim/service';
import type { Tile, World } from '../sim/world';
import { autobuild } from './autobuild';

export const townDemos = [
  'village',
  'city',
  'congestion',
  'outage',
  'redundancy',
  'storm',
  'repair',
  'night',
  'metropolis',
] as const;

function open(w: World, land: number) {
  return [...w.tiles.values()].filter((t) => t.land === land && !t.occ && !t.patch);
}

// Route backwards from a new plot to the existing network. Only cross free
// tiles so a loop or depot doesn't split another fixture's target Link.
function access(w: World, start: Hex, forbidden = new Set<number>()): Hex[] | undefined {
  const paths: Hex[][] = [[start]];
  const seen = new Set([keyOf(start)]);
  for (let i = 0; i < paths.length; i++) {
    const path = paths[i];
    const from = path[path.length - 1];
    for (const h of neighbors(from)) {
      const key = keyOf(h);
      if (seen.has(key) || forbidden.has(key)) continue;
      seen.add(key);
      if (w.junctionAt(h)) return [...path, h];
      if (path.length < 6 && w.pathStep(h) === 'open') paths.push([...path, h]);
    }
  }
}

function facility(w: World, land: number, kind: 'depot' | 'datacenter' | 'hotspot') {
  const center = w.lands[land].center;
  const sites = open(w, land).sort((a, b) => distance(a, center) - distance(b, center));
  for (const t of sites) {
    if (w.canPlace(kind, t)) continue;
    const door = add(t, DOOR_DIR);
    const road = w.pathStep(door) === 'open' ? access(w, door, new Set([keyOf(t)])) : [];
    if (!road || w.placeBuilding(kind, t)) continue;
    if (road.length && w.buildPath(road)) {
      w.demolishAt(t);
      continue;
    }
    const b = w.buildingAt(t)!;
    w.rushBuild(b);
    if (kind === 'depot') b.inv.hardware = 2;
    return b;
  }
}

// Find a street that *only* the new access node can reach. Outage and
// redundancy share the same cut, with a disjoint route in the latter.
function district(w: World, backup: boolean, congested: boolean) {
  const free = open(w, 0);
  const existing = [...w.junctions.values()];
  const remote = free.filter((t) => existing.every((j) => distance(j, t) > 2));
  const center = w.lands[0].center;
  const candidates = free
    .map((end) => ({
      end,
      plots: remote.filter((t) => t !== end && distance(t, end) <= 2),
    }))
    .filter((c) => c.plots.length)
    .sort((a, b) => distance(a.end, center) - distance(b.end, center) || b.plots.length - a.plots.length);
  for (const { end, plots } of candidates) {
    const path = access(w, end);
    if (!path || path.length < 3) continue;
    const reserved = new Set(path.map(keyOf));
    const alternate = access(w, end, reserved);
    if (!alternate) continue;
    for (const h of alternate) reserved.add(keyOf(h));
    const target = plots.filter((t) => !reserved.has(keyOf(t))).sort((a, b) => distance(a, end) - distance(b, end));
    if (!target.length || w.buildPath(path)) continue;
    const cut = w.junctionAt(end)!.segs[0];
    if (backup) w.buildPath(alternate);
    for (const t of target.slice(0, congested ? 5 : 2)) {
      const c = settlePlot(w, t, congested ? 'studio' : 'house');
      c.age = 92;
      c.level = congested ? 3 : 1;
      c.satisfaction = 0.98;
    }
    return { cut, focus: path[Math.floor(path.length / 2)] };
  }
}

const neighborhood: ClientKind[] = [
  'house',
  'shop',
  'house',
  'gaming',
  'office',
  'hospital',
  'house',
  'studio',
  'hotel',
  'university',
];
function populate(w: World, land: number, count: number, name: string) {
  const nodes = [...w.junctions.values()].filter((j) => w.tile(j)?.land === land);
  const plots = open(w, land).filter((t) => nodes.some((j) => distance(j, t) <= 2));
  const center = w.lands[land].center;
  // Spread the first residents between streets before filling empty lots.
  const selected: Tile[] = [];
  while (selected.length < count && plots.length) {
    let best = -1,
      max = -Infinity;
    for (let i = 0; i < plots.length; i++) {
      const score = Math.min(3, ...selected.map((t) => distance(t, plots[i]))) - distance(plots[i], center) * 0.46;
      if (score > max) {
        best = i;
        max = score;
      }
    }
    selected.push(plots.splice(best, 1)[0]);
  }
  selected.forEach((t, i) => {
    const kind = name === 'congestion' ? (i % 2 ? 'gaming' : 'studio') : neighborhood[i % neighborhood.length];
    const c = settlePlot(w, t, kind);
    c.age = 70 + i * 4;
    c.level = name === 'metropolis' || name === 'congestion' ? 2 + (i % 2) : name === 'city' && i % 4 === 0 ? 2 : 1;
    c.satisfaction = 0.92;
    if (name === 'village' && i >= 4) c.age = (i - 4) * 5 + 2;
  });
  // Reserve wings after selecting all main plots so a campus never displaces
  // the clients used in the paired outage demos.
  for (const c of w.living.clients.values()) {
    if (c.land !== land || (c.kind !== 'hospital' && c.kind !== 'university')) continue;
    const wing = neighbors(c)
      .map((h) => w.tile(h))
      .find((t) => t && !t.occ && !t.patch && t.land === land);
    if (wing) reserveAnnex(c, wing);
  }
}

export function townDemo(w: World, name: string): Hex {
  const metro = name === 'metropolis';
  w.living.nextGrowth = Infinity;
  autobuild(w, metro || name === 'city' ? 'wide' : 'home');

  if (name === 'repair') facility(w, 0, 'depot');
  if (metro || name === 'city') {
    for (const island of w.lands.filter((land) => land.reached)) {
      facility(w, island.id, 'hotspot');
      if (metro) facility(w, island.id, 'hotspot');
      for (let i = 0; i < (metro ? 4 : 1); i++) facility(w, island.id, 'datacenter');
    }
    for (const link of w.segments.values()) link.express = true;
  }
  // Allow new facilities to hire and receive supplies before staging the event.
  if (metro || name === 'city' || name === 'repair') for (let i = 0; i < 30 * 50; i++) w.tick(1 / 30);
  w.time = Math.ceil(w.time / 300) * 300 + (name === 'night' ? 150 : 0);
  const l = (w.living = newLiving());
  if (name === 'repair') l.balance = 300; // Try research and protection together.
  l.nextGrowth = w.time + 35;
  l.nextFault = w.time + 155;
  l.nextWeather = w.time + 200;
  l.nextReport = w.time + 10;
  w.events.length = 0;
  const branch = ['outage', 'redundancy', 'congestion', 'repair'].includes(name)
    ? district(w, name === 'redundancy', name === 'congestion')
    : undefined;
  const count = metro ? 32 : name === 'city' ? 16 : name === 'village' ? 7 : name === 'night' ? 10 : branch ? 4 : 9;
  populate(w, 0, count, name);
  if (w.lands[1].reached) populate(w, 1, metro ? 28 : 5, name);
  if (name === 'congestion') l.surgeUntil = w.time + 65;
  if (name === 'storm') {
    startWeather(w, 'storm', 0);
    // Open moments before the front hits the busiest streets.
    for (let i = 0; i < Math.floor(l.weather!.duration * 0.32); i++) tickIncidents(w);
  }
  serve(w, 0);
  if (metro || name === 'city') {
    // Only the backbone needs Express. Keep neighborhood carriers at walking speed.
    for (const link of w.segments.values()) {
      link.express = link.span || (l.links.get(link.id)?.load ?? 0) >= 12;
    }
  }
  if (branch && name !== 'congestion') {
    damage(w, branch.cut, 'Fiber cut');
    if (name === 'repair') tickIncidents(w);
  }
  l.nextReport = w.time;
  serve(w, 0);
  return branch?.focus ?? w.lands[0].center;
}
