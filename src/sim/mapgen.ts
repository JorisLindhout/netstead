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
export interface Tile {
  q: number;
  r: number;
  /** Land id, or -1 for Deep. */
  land: number;
  patch: PatchKind | null;
  /** 0 when empty. Fat patches sit near 1, thin ones near the trickle floor. */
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

export function generateMap(seed: number): GeneratedMap {
  const rng = mulberry32(seed);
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
      tiles.set(hkey(q, r), { q, r, land, patch: null, wealth: 0, occ: null });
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

  reserve(homeCenter, ARCHIPELAGO.reservation);
  reserve(add(homeCenter, DOOR_DIR), ARCHIPELAGO.reservation);

  const candidates = (land: number, minDist: number) =>
    shuffle(
      rng,
      [...tiles.values()].filter(
        (t) => t.land === land && distance(t, lands[land].center) >= minDist && !reserved.has(hkey(t.q, t.r)),
      ),
    );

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
      if (!door || door.land !== land || reserved.has(hkey(door.q, door.r))) continue;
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
    placePatches(patch.island, patch.kind, patch.shore, patch.wealth, facing);
  }
  return { tiles, lands, hub: homeCenter };
}
