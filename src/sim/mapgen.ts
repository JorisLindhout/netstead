import type { PatchKind } from '../defs';
import { type Hex, SQRT3, distance, hkey, neighbors, toWorld, DOOR_DIR, add } from '../hex';
import { type Rng, mulberry32, shuffle } from '../rng';

import { islands, specialties } from '../content/en/simulation';
// Legacy save identifiers. Labels can change without changing island bonuses.
export const SPECIALTY = {
  balanced: 'Balanced',
  rich: 'Rich deposits',
  solar: 'Solar',
  content: 'Content',
  geothermal: 'Geothermal',
} as const;
export function specialtyLabel(value: string) {
  const key = (Object.keys(SPECIALTY) as (keyof typeof SPECIALTY)[]).find((k) => SPECIALTY[k] === value);
  return key ? specialties[key] : value;
}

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

export type Occ =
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

export interface GeneratedMap {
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
  // Bin Key stays the short first crossing.
  const farCenter: Hex = { q: 19, r: -3 - Math.floor(rng() * 2) };
  const shapes = [makeShape(rng, homeCenter, 6.0), makeShape(rng, farCenter, 6.6)];

  // Medium gaps for Lumen / Codec; Gain Key is the long, foul-prone crossing.
  const outposts = [
    { center: { q: 10, r: -26 }, name: islands[2], specialty: SPECIALTY.solar },
    { center: { q: 4, r: 22 }, name: islands[3], specialty: SPECIALTY.content },
    { center: { q: 42, r: 10 }, name: islands[4], specialty: SPECIALTY.geothermal },
  ];
  // Keep the original two islands stable for bookmarked seeds.
  const outerRng = mulberry32(seed ^ 0x64726565);
  for (const { center } of outposts) shapes.push(makeShape(outerRng, center, 5.6));

  const tiles = new Map<number, Tile>();
  for (let r = -36; r <= 30; r++) {
    for (let q = -22 - Math.ceil(r / 2); q <= 56 - Math.floor(r / 2); q++) {
      const w = toWorld({ q, r });
      let land = -1;
      shapes.forEach((s, i) => {
        const dx = w.x - s.cx;
        const dz = w.z - s.cz;
        const d = Math.hypot(dx, dz);
        if (d < shapeRadius(s, Math.atan2(dz, dx))) land = i;
      });
      tiles.set(hkey(q, r), { q, r, land, patch: null, wealth: 0, occ: null });
    }
  }

  // Guarantee open water between every pair of islands.
  const byLand: Tile[][] = [[], [], [], [], []];
  for (const t of tiles.values()) if (t.land >= 0) byLand[t.land]?.push(t);
  const minGap = 5;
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

  reserve(homeCenter, 1);
  reserve(add(homeCenter, DOOR_DIR), 1);

  const candidates = (land: number, minDist: number) =>
    shuffle(
      rng,
      [...tiles.values()].filter(
        (t) => t.land === land && distance(t, lands[land].center) >= minDist && !reserved.has(hkey(t.q, t.r)),
      ),
    );

  /** `facing` picks the shore hexes closest to that point, so the reef is visible across the water. */
  const placePatches = (land: number, kind: PatchKind, shore: boolean, wealths: number[], facing?: Hex) => {
    let placed = 0;
    const list = candidates(land, land === 0 ? 3 : 1);
    if (facing) list.sort((a, b) => distance(a, facing) - distance(b, facing));
    for (const t of list) {
      if (placed >= wealths.length) break;
      if (shore !== isShore(t)) continue;
      if (reserved.has(hkey(t.q, t.r))) continue;
      t.patch = kind;
      t.wealth = wealths[placed];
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

  // Boot Key: okay vs thin so you learn to read the land. Bin Key holds the fat patches.
  placeNeighborSpots(0, 3);
  placePatches(0, 'shell', true, [0.46], farCenter);
  placePatches(0, 'spring', false, [0.6, 0.34]);
  placePatches(0, 'grove', false, [0.62, 0.32]);
  placePatches(0, 'wellspring', false, [0.58, 0.36]);

  // Far land: streams, plus a fat reef on the near shore as a tease. A crowd of new Neighbors once reached.
  placeNeighborSpots(1, 6);
  placePatches(1, 'shell', true, [0.96], homeCenter);
  placePatches(1, 'shell', true, [0.84]);
  placePatches(1, 'spring', false, [0.92, 0.76]);
  placePatches(1, 'grove', false, [0.95, 0.88, 0.7]);
  placePatches(1, 'wellspring', false, [0.98, 0.86, 0.72]);

  placePatches(2, 'spring', false, [1, 1, 0.95]);
  placePatches(2, 'shell', true, [0.9]);
  placePatches(3, 'wellspring', false, [1, 1, 0.95]);
  placePatches(3, 'grove', false, [0.9]);
  placePatches(4, 'grove', false, [1, 0.95]);
  placePatches(4, 'shell', true, [1, 0.95]);
  return { tiles, lands, hub: homeCenter };
}
