import type { PatchKind } from '../defs';
import { type Hex, SQRT3, distance, hkey, neighbors, toWorld, DOOR_DIR, add } from '../hex';
import { type Rng, mulberry32, shuffle } from '../rng';

export interface Tile {
  q: number;
  r: number;
  /** Land id, or -1 for Deep. */
  land: number;
  patch: PatchKind | null;
  occ: Occ | null;
}

export type Occ =
  | { kind: 'building'; id: number }
  | { kind: 'junction'; id: number }
  | { kind: 'road'; id: number };

export interface Land {
  id: number;
  center: Hex;
  reached: boolean;
  neighborSpots: Hex[];
  spawned: number;
  timer: number;
}

export interface GeneratedMap {
  tiles: Map<number, Tile>;
  lands: Land[];
  nest: Hex;
}

interface LandShape {
  cx: number;
  cz: number;
  radius: number;
  waves: { k: number; amp: number; phase: number }[];
}

function shapeRadius(s: LandShape, angle: number): number {
  let f = 1;
  for (const w of s.waves) f += w.amp * Math.sin(w.k * angle + w.phase);
  return s.radius * f;
}

function makeShape(rng: Rng, center: Hex, radiusHexes: number): LandShape {
  const w = toWorld(center);
  return {
    cx: w.x,
    cz: w.z,
    radius: radiusHexes * SQRT3,
    waves: [
      { k: 2, amp: 0.06 + rng() * 0.05, phase: rng() * Math.PI * 2 },
      { k: 3, amp: 0.05 + rng() * 0.05, phase: rng() * Math.PI * 2 },
      { k: 5, amp: 0.02 + rng() * 0.03, phase: rng() * Math.PI * 2 },
    ],
  };
}

export function generateMap(seed: number): GeneratedMap {
  const rng = mulberry32(seed);
  const homeCenter: Hex = { q: 0, r: 0 };
  const farCenter: Hex = { q: 19, r: -3 - Math.floor(rng() * 2) };
  const shapes = [makeShape(rng, homeCenter, 6.0), makeShape(rng, farCenter, 6.6)];

  const tiles = new Map<number, Tile>();
  for (let r = -18; r <= 16; r++) {
    for (let q = -16 - Math.ceil(r / 2); q <= 34 - Math.floor(r / 2); q++) {
      const w = toWorld({ q, r });
      let land = -1;
      shapes.forEach((s, i) => {
        const dx = w.x - s.cx;
        const dz = w.z - s.cz;
        const d = Math.hypot(dx, dz);
        if (d < shapeRadius(s, Math.atan2(dz, dx))) land = i;
      });
      tiles.set(hkey(q, r), { q, r, land, patch: null, occ: null });
    }
  }

  // Guarantee a Deep gap of at least 3 hexes between the two lands.
  const home = [...tiles.values()].filter((t) => t.land === 0);
  for (const t of tiles.values()) {
    if (t.land !== 1) continue;
    if (home.some((h) => distance(h, t) < 4)) t.land = -1;
  }

  const lands: Land[] = [
    { id: 0, center: homeCenter, reached: true, neighborSpots: [], spawned: 0, timer: 0 },
    { id: 1, center: farCenter, reached: false, neighborSpots: [], spawned: 0, timer: 0 },
  ];

  const reserved = new Set<number>();
  const reserve = (h: Hex, radius: number) => {
    for (const t of tiles.values()) if (distance(t, h) <= radius) reserved.add(hkey(t.q, t.r));
  };
  const get = (h: Hex) => tiles.get(hkey(h.q, h.r));
  const isShore = (t: Tile) => neighbors(t).some((n) => (get(n)?.land ?? -1) < 0);

  reserve(homeCenter, 1);
  reserve(add(homeCenter, DOOR_DIR), 1);

  const candidates = (land: number, minDist: number) =>
    shuffle(
      rng,
      [...tiles.values()].filter(
        (t) =>
          t.land === land &&
          distance(t, lands[land].center) >= minDist &&
          !reserved.has(hkey(t.q, t.r)),
      ),
    );

  const placePatches = (land: number, kind: PatchKind, count: number, shore: boolean) => {
    let placed = 0;
    for (const t of candidates(land, land === 0 ? 3 : 1)) {
      if (placed >= count) break;
      if (shore !== isShore(t)) continue;
      if (reserved.has(hkey(t.q, t.r))) continue;
      t.patch = kind;
      reserve(t, 1);
      placed++;
    }
  };

  const placeNeighborSpots = (land: number, count: number) => {
    for (const t of candidates(land, land === 0 ? 3 : 1)) {
      if (lands[land].neighborSpots.length >= count) break;
      if (reserved.has(hkey(t.q, t.r))) continue;
      const door = get(add(t, DOOR_DIR));
      if (!door || door.land !== land || reserved.has(hkey(door.q, door.r))) continue;
      lands[land].neighborSpots.push({ q: t.q, r: t.r });
      reserve(t, 1);
      reserve(door, 1);
    }
  };

  // Home: enough to stabilize, one Shell bed on the shore.
  placeNeighborSpots(0, 3);
  placePatches(0, 'shell', 1, true);
  placePatches(0, 'spring', 2, false);
  placePatches(0, 'grove', 2, false);
  placePatches(0, 'wellspring', 2, false);

  // Far land: richer, and a crowd of new Neighbors once reached.
  placeNeighborSpots(1, 6);
  placePatches(1, 'shell', 2, true);
  placePatches(1, 'spring', 2, false);
  placePatches(1, 'grove', 3, false);
  placePatches(1, 'wellspring', 3, false);

  return { tiles, lands, nest: homeCenter };
}
