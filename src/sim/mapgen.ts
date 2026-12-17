import { ARCHIPELAGO, islands } from '../config/islands';
import { deposits } from '../config/resources';
import type { PatchKind } from '../defs';
import { type Hex, SQRT3, distance, hkey, neighbors, toWorld, DOOR_DIR, add } from '../hex';
import { type Rng, mulberry32, shuffle } from '../rng';
import { atan2, sin } from './numeric';

// Legacy save identifiers. Labels can change without changing island bonuses.
export const SPECIALTY = {
  balanced: 'Balanced',
  rich: 'Rich deposits',
  solar: 'Solar',
  content: 'Content',
  geothermal: 'Geothermal',
} as const;
type TileHeight = 0 | 1 | 2 | 3;

export interface Tile {
  q: number;
  r: number;
  /** Land id, or -1 for Deep. */
  land: number;
  /** 0 flat buildable land, 1..3 rises (higher peaks shed growth and grass). */
  height: TileHeight;
  patch: PatchKind | null;
  /** 0 when empty or exhausted. Fat patches sit near 1. */
  wealth: number;
  occ: Occ | null;
}

type Occ =
  | { kind: 'client'; id: number }
  | { kind: 'building'; id: number }
  | { kind: 'junction'; id: number }
  | { kind: 'road'; id: number };

export interface Land {
  name: string;
  specialty: string;
  id: number;
  center: Hex;
  reached: boolean;
  neighborSpots: Hex[];
  spawned: number;
  timer: number;
}

interface GeneratedMap {
  tiles: Map<number, Tile>;
  lands: Land[];
  hub: Hex;
}

interface LandShape {
  cx: number;
  cz: number;
  radius: number;
  waves: { k: number; amp: number; phase: number }[];
}

function shapeRadius(s: LandShape, angle: number): number {
  let f = 1;
  for (const w of s.waves) f += w.amp * sin(w.k * angle + w.phase);
  return s.radius * f;
}

function makeShape(rng: Rng, center: Hex, radiusHexes: number): LandShape {
  const w = toWorld(center);
  return {
    cx: w.x,
    cz: w.z,
    radius: radiusHexes * SQRT3,
    waves: ARCHIPELAGO.coast.map(({ k, base, range }) => ({
      k,
      amp: base + rng() * range,
      phase: rng() * Math.PI * 2,
    })),
  };
}

/** Isolated from deposit shuffle so terrain can change without reshuffling patch order draws. */
const TERRAIN_STREAM = 0x72697365;

function varyWealth(rng: Rng, wealths: readonly number[]): number[] {
  if (wealths.length <= 1) return [...wealths];
  let n = wealths.length;
  if (rng() < 0.45) n = Math.max(1, n - 1);
  if (n > 1 && rng() < 0.3) n = Math.max(1, n - 1);
  return wealths.slice(0, n);
}

export function generateMap(seed: number): GeneratedMap {
  const rng = mulberry32(seed);
  const terrainRng = mulberry32(seed ^ TERRAIN_STREAM);
  const homeCenter: Hex = { ...ARCHIPELAGO.home };
  const { crossing, bounds } = ARCHIPELAGO;
  // Bin Key stays the short first crossing.
  const farCenter: Hex = { q: crossing.q, r: crossing.r - Math.floor(rng() * crossing.variation) };
  const shapes = [
    makeShape(rng, homeCenter, ARCHIPELAGO.homeRadius),
    makeShape(rng, farCenter, ARCHIPELAGO.crossingRadius),
  ];

  // Medium gaps for Lumen / Codec; Gain Key is the long, foul-prone crossing.
  const outposts = [
    { center: { ...ARCHIPELAGO.outer[0] }, name: islands[2], specialty: SPECIALTY.solar },
    { center: { ...ARCHIPELAGO.outer[1] }, name: islands[3], specialty: SPECIALTY.content },
    { center: { ...ARCHIPELAGO.outer[2] }, name: islands[4], specialty: SPECIALTY.geothermal },
  ];
  // Keep the original two islands stable for bookmarked seeds.
  const outerRng = mulberry32(seed ^ 0x64726565);
  for (const { center } of outposts) shapes.push(makeShape(outerRng, center, ARCHIPELAGO.outerRadius));

  const tiles = new Map<number, Tile>();
  for (let r: number = bounds.top; r <= bounds.bottom; r++) {
    for (let q = bounds.left - Math.ceil(r / 2); q <= bounds.right - Math.floor(r / 2); q++) {
      const w = toWorld({ q, r });
      let land = -1;
      shapes.forEach((s, i) => {
        const dx = w.x - s.cx;
        const dz = w.z - s.cz;
        const d = Math.hypot(dx, dz);
        if (d < shapeRadius(s, atan2(dz, dx))) land = i;
      });
      tiles.set(hkey(q, r), { q, r, land, height: 0, patch: null, wealth: 0, occ: null });
    }
  }

  // Guarantee open water between every pair of islands.
  const byLand: Tile[][] = [[], [], [], [], []];
  for (const t of tiles.values()) if (t.land >= 0) byLand[t.land]?.push(t);
  const minGap = ARCHIPELAGO.minGap;
  for (let a = 0; a < byLand.length; a++) {
    for (let b = a + 1; b < byLand.length; b++) {
      for (const t of byLand[b]) {
        if (t.land !== b) continue;
        if (byLand[a].some((h) => h.land === a && distance(h, t) < minGap)) t.land = -1;
      }
    }
  }

  const lands: Land[] = [
    {
      name: islands[0],
      specialty: SPECIALTY.balanced,
      id: 0,
      center: homeCenter,
      reached: true,
      neighborSpots: [],
      spawned: 0,
      timer: 0,
    },
    {
      name: islands[1],
      specialty: SPECIALTY.rich,
      id: 1,
      center: farCenter,
      reached: false,
      neighborSpots: [],
      spawned: 0,
      timer: 0,
    },
    ...outposts.map((o, i) => ({ ...o, id: i + 2, reached: false, neighborSpots: [], spawned: 0, timer: 0 })),
  ];

  const reserved = new Set<number>();
  const reserve = (h: Hex, radius: number) => {
    for (const t of tiles.values()) if (distance(t, h) <= radius) reserved.add(hkey(t.q, t.r));
  };
  const get = (h: Hex) => tiles.get(hkey(h.q, h.r));
  const isShore = (t: Tile) => neighbors(t).some((n) => (get(n)?.land ?? -1) < 0);
  const flatCount = (land: number) => [...tiles.values()].filter((t) => t.land === land && t.height === 0).length;

  reserve(homeCenter, ARCHIPELAGO.reservation);
  reserve(add(homeCenter, DOOR_DIR), ARCHIPELAGO.reservation);

  // Fjords / coastal notches that stay connected to Deep — dedicated terrain stream.
  // Isolated inland lakes are avoided so Sea Cable shores remain ocean-reachable.
  const { terrain } = ARCHIPELAGO;
  for (let land = 0; land < lands.length; land++) {
    const clearance = land === 0 ? ARCHIPELAGO.homeClearance : ARCHIPELAGO.outerClearance;
    const shoreStarts = shuffle(
      terrainRng,
      [...tiles.values()].filter(
        (t) =>
          t.land === land &&
          isShore(t) &&
          distance(t, lands[land].center) >= clearance &&
          !reserved.has(hkey(t.q, t.r)),
      ),
    );
    const budget =
      land === 0
        ? terrainRng() < terrain.homeLagoons.chance
          ? terrain.homeLagoons.max
          : 0
        : terrain.outerLagoons.min +
          Math.floor(terrainRng() * (terrain.outerLagoons.max - terrain.outerLagoons.min + 1));
    let carved = 0;
    for (const mouth of shoreStarts) {
      if (carved >= budget) break;
      if (mouth.land !== land || reserved.has(hkey(mouth.q, mouth.r))) continue;
      const channel = [mouth];
      let tip = mouth;
      const depth = 1 + Math.floor(terrainRng() * 2);
      for (let step = 0; step < depth; step++) {
        const next = shuffle(terrainRng, neighbors(tip))
          .map(get)
          .find(
            (n) =>
              n &&
              n.land === land &&
              !isShore(n) &&
              !reserved.has(hkey(n.q, n.r)) &&
              distance(n, lands[land].center) >= clearance,
          );
        if (!next) break;
        channel.push(next);
        tip = next;
      }
      if (flatCount(land) - channel.length < terrain.minFlat) continue;
      for (const t of channel) {
        t.land = -1;
        t.height = 0;
        carved++;
      }
    }
  }

  const candidates = (land: number, minDist: number) =>
    shuffle(
      rng,
      [...tiles.values()].filter(
        (t) =>
          t.land === land &&
          t.height === 0 &&
          distance(t, lands[land].center) >= minDist &&
          !reserved.has(hkey(t.q, t.r)),
      ),
    );

  // Rises after lagoons, before deposits — reserved so patches and neighbors skip them.
  for (let land = 0; land < lands.length; land++) {
    const clearance = land === 0 ? ARCHIPELAGO.homeClearance : ARCHIPELAGO.outerClearance;
    const pool = shuffle(
      terrainRng,
      [...tiles.values()].filter(
        (t) =>
          t.land === land &&
          t.height === 0 &&
          distance(t, lands[land].center) >= clearance &&
          !reserved.has(hkey(t.q, t.r)),
      ),
    );
    const budget =
      land === 0
        ? Math.floor(terrainRng() * (terrain.homeRises.max + 1))
        : terrain.outerRises.min + Math.floor(terrainRng() * (terrain.outerRises.max - terrain.outerRises.min + 1));
    const clusterMax = land === 0 ? terrain.homeRises.cluster : terrain.outerRises.cluster;
    let placed = 0;
    for (const start of pool) {
      if (placed >= budget) break;
      if (start.land !== land || start.height !== 0 || reserved.has(hkey(start.q, start.r))) continue;
      const cluster = [start];
      const size = 1 + Math.floor(terrainRng() * clusterMax);
      for (const n of shuffle(terrainRng, neighbors(start))) {
        if (cluster.length >= size) break;
        const t = get(n);
        if (
          !t ||
          t.land !== land ||
          t.height !== 0 ||
          reserved.has(hkey(t.q, t.r)) ||
          distance(t, lands[land].center) < clearance
        )
          continue;
        cluster.push(t);
      }
      if (flatCount(land) - cluster.length < terrain.minFlat) continue;
      // Outer islands can reach full mountain peaks (maxHeight); home island stays gentler.
      const heightRng = mulberry32(seed ^ (hkey(start.q, start.r) * 0x45d9f3b));
      const maxPeak = land === 0 ? Math.min(2, terrain.maxHeight) : terrain.maxHeight;
      const peak = (1 + Math.floor(heightRng() * maxPeak)) as TileHeight;
      cluster.forEach((t, idx) => {
        t.height = idx === 0 ? peak : (Math.max(1, peak - (heightRng() < 0.6 ? 1 : 0)) as TileHeight);
        reserve(t, ARCHIPELAGO.reservation);
        placed++;
      });
    }
  }

  /** `facing` picks the shore hexes closest to that point, so the reef is visible across the water. */
  const placePatches = (land: number, kind: PatchKind, shore: boolean, wealths: readonly number[], facing?: Hex) => {
    let placed = 0;
    const list = candidates(land, land === 0 ? ARCHIPELAGO.homeClearance : ARCHIPELAGO.outerClearance);
    if (facing) list.sort((a, b) => distance(a, facing) - distance(b, facing));
    for (const t of list) {
      if (placed >= wealths.length) break;
      if (shore !== isShore(t)) continue;
      if (reserved.has(hkey(t.q, t.r))) continue;
      t.patch = kind;
      t.wealth = wealths[placed];
      reserve(t, ARCHIPELAGO.reservation);
      placed++;
    }
  };

  const placeNeighborSpots = (land: number, count: number) => {
    for (const t of candidates(land, land === 0 ? ARCHIPELAGO.homeClearance : ARCHIPELAGO.outerClearance)) {
      if (lands[land].neighborSpots.length >= count) break;
      if (reserved.has(hkey(t.q, t.r))) continue;
      const door = get(add(t, DOOR_DIR));
      if (!door || door.land !== land || door.height !== 0 || reserved.has(hkey(door.q, door.r))) continue;
      lands[land].neighborSpots.push({ q: t.q, r: t.r });
      reserve(t, ARCHIPELAGO.reservation);
      reserve(door, ARCHIPELAGO.reservation);
    }
  };

  for (const patch of deposits) {
    if ('neighbors' in patch) {
      placeNeighborSpots(patch.island, patch.neighbors);
      continue;
    }
    const facing = 'facing' in patch ? (patch.facing === 'homeCenter' ? homeCenter : farCenter) : undefined;
    placePatches(patch.island, patch.kind, patch.shore, varyWealth(terrainRng, patch.wealth), facing);
  }
  return { tiles, lands, hub: homeCenter };
}
