import { BUILDINGS, PATCH_NAMES, TUNING, type BuildingKind } from '../defs';
import { type Hex, DOOR_DIR, add, adjacent, distance, hkey } from '../hex';
import { feedback } from '../content/en/simulation';
import { copy } from '../copy';
import type { World } from './world';
function isFreeLand(world: World, h: Hex): boolean {
  const t = world.tile(h);
  if (!t || t.land < 0 || t.patch || t.occ) return false;
  return world.lands[t.land].reached;
}

export function canPlace(world: World, kind: BuildingKind, h: Hex): string | null {
  const def = BUILDINGS[kind];
  const t = world.tile(h);
  if (!def.placeable) return copy.place.cantPlace;
  if (def.advanced && !world.lands.some((l) => l.id !== 0 && l.reached)) {
    return feedback.advanced;
  }
  if (!t || t.land < 0) return copy.place.needLand;
  if (!world.lands[t.land].reached) return copy.place.islandOffline;
  if (t.patch) return copy.place.patchHex(PATCH_NAMES[t.patch]);
  if (t.occ) return copy.place.hexTaken;
  for (const b of world.buildings.values()) {
    if (distance(b, h) < TUNING.buildingClearance) return copy.place.tooClose;
  }
  const doorHex = add(h, DOOR_DIR);
  const door = world.tile(doorHex);
  if (!door || door.land !== t.land || door.patch) return copy.place.needDoorLand;
  if (door.occ?.kind === 'client' || door.occ?.kind === 'building') return copy.place.needDoorLand;
  if (door.occ?.kind === 'junction' && world.junctions.get(door.occ.id)?.door != null) return copy.place.doorTaken;
  if (door.occ?.kind === 'road' && world.segments.get(door.occ.id)?.span) return copy.place.doorOnSpan;
  if (def.patch) {
    const near = world.patchTiles.some((p) => p.patch === def.patch && distance(p, h) <= TUNING.harvestReach);
    if (!near) return copy.place.needPatch(PATCH_NAMES[def.patch], TUNING.harvestReach);
  }
  return null;
}

export function canJunction(world: World, h: Hex): string | null {
  const t = world.tile(h);
  if (!t || t.land < 0 || !world.lands[t.land].reached) return copy.place.nodesNeedLand;
  if (t.occ?.kind === 'junction') return copy.place.nodeExists;
  if (t.occ?.kind === 'road') {
    const s = world.segments.get(t.occ.id);
    if (s?.span) return copy.place.cantSplitSpan;
    return null;
  }
  if (t.occ || t.patch) return copy.place.hexTaken;
  return null;
}

export function checkPath(world: World, path: Hex[]): string | null {
  if (path.length < 2) return copy.place.dragFurther;
  for (let i = 1; i < path.length; i++) if (!adjacent(path[i - 1], path[i])) return copy.place.linksStep;
  const keys = new Set(path.map((h) => hkey(h.q, h.r)));
  if (keys.size !== path.length) return copy.place.linksNoLoop;
  const endOk = (h: Hex) => {
    const t = world.tile(h);
    if (!t || t.land < 0 || !world.lands[t.land].reached) return false;
    if (t.occ?.kind === 'junction') return true;
    if (t.occ?.kind === 'road') return !world.segments.get(t.occ.id)?.span;
    return !t.occ && !t.patch;
  };
  if (!endOk(path[0]) || !endOk(path[path.length - 1])) return copy.place.linksNeedEnds;
  for (let i = 1; i < path.length - 1; i++) if (!isFreeLand(world, path[i])) return copy.place.linkBlocked;
  const a = world.junctionAt(path[0]);
  const b = world.junctionAt(path[path.length - 1]);
  if (a && b && a.id === b.id) return copy.place.linkLoops;
  return null;
}
