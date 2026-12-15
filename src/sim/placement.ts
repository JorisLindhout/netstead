import type { GameMessage } from './messages';
import { BUILDINGS, TUNING, type BuildingKind } from '../defs';
import { type Hex, DOOR_DIR, add, adjacent, distance, hkey } from '../hex';
import type { World } from './world';
function isFreeLand(world: World, h: Hex): boolean {
  const t = world.tile(h);
  if (!t || t.land < 0 || t.height > 0 || t.patch || t.occ) return false;
  return world.lands[t.land].reached;
}

export function canPlace(world: World, kind: BuildingKind, h: Hex): GameMessage | null {
  const def = BUILDINGS[kind];
  const t = world.tile(h);
  if (!def.placeable) return 'cantPlace';
  if (def.advanced && !world.lands.some((l) => l.id !== 0 && l.reached)) {
    return 'advanced';
  }
  if (!t || t.land < 0) return 'needLand';
  if (!world.lands[t.land].reached) return 'islandOffline';
  if (t.height > 0) return 'riseHex';
  if (t.patch) return { id: 'patchHex', patch: t.patch };
  if (t.occ) return 'hexTaken';
  for (const b of world.buildings.values()) {
    if (distance(b, h) < TUNING.buildingClearance) return 'tooClose';
  }
  const doorHex = add(h, DOOR_DIR);
  const door = world.tile(doorHex);
  if (!door || door.land !== t.land || door.height > 0 || door.patch) return 'needDoorLand';
  if (door.occ?.kind === 'client' || door.occ?.kind === 'building') return 'needDoorLand';
  if (door.occ?.kind === 'junction' && world.junctions.get(door.occ.id)?.door != null) return 'doorTaken';
  if (door.occ?.kind === 'road' && world.segments.get(door.occ.id)?.span) return 'doorOnSpan';
  if (def.patch) {
    const near = world.patchTiles.some((p) => p.patch === def.patch && distance(p, h) <= TUNING.harvestReach);
    if (!near) return { id: 'needPatch', patch: def.patch, reach: TUNING.harvestReach };
  }
  return null;
}

export function canJunction(world: World, h: Hex): GameMessage | null {
  const t = world.tile(h);
  if (!t || t.land < 0 || !world.lands[t.land].reached) return 'nodesNeedLand';
  if (t.height > 0) return 'riseHex';
  if (t.occ?.kind === 'junction') return 'nodeExists';
  if (t.occ?.kind === 'road') {
    const s = world.segments.get(t.occ.id);
    if (s?.span) return 'cantSplitSpan';
    return null;
  }
  if (t.occ || t.patch) return 'hexTaken';
  return null;
}

export function checkPath(world: World, path: Hex[]): GameMessage | null {
  if (path.length < 2) return 'dragFurther';
  for (let i = 1; i < path.length; i++) if (!adjacent(path[i - 1], path[i])) return 'linksStep';
  const keys = new Set(path.map((h) => hkey(h.q, h.r)));
  if (keys.size !== path.length) return 'linksNoLoop';
  const endOk = (h: Hex) => {
    const t = world.tile(h);
    if (!t || t.land < 0 || t.height > 0 || !world.lands[t.land].reached) return false;
    if (t.occ?.kind === 'junction') return true;
    if (t.occ?.kind === 'road') return !world.segments.get(t.occ.id)?.span;
    return !t.occ && !t.patch;
  };
  if (!endOk(path[0]) || !endOk(path[path.length - 1])) return 'linksNeedEnds';
  for (let i = 1; i < path.length - 1; i++) if (!isFreeLand(world, path[i])) return 'linkBlocked';
  const a = world.junctionAt(path[0]);
  const b = world.junctionAt(path[path.length - 1]);
  if (a && b && a.id === b.id) return 'linkLoops';
  return null;
}
