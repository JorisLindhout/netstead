import type { GameMessage } from './messages';
import type { World } from './world';
import { type Hex, distance, eq, hkey, line, neighbors } from '../hex';
import { TUNING } from '../defs';
/** Materials and lay time for a Sea Cable of the given length. */
function spanNeeds(len: number): { copperNeed: number; hardwareNeed: number; workNeed: number } {
  const extra = Math.max(0, len - TUNING.spanBaseLen);
  return {
    copperNeed: Math.max(TUNING.minSpanCopper, Math.round(TUNING.spanCopper + extra * TUNING.spanCopperPerHex)),
    hardwareNeed: Math.max(TUNING.minSpanHardware, Math.round(TUNING.spanHardware + extra * TUNING.spanHardwarePerHex)),
    workNeed: Math.max(TUNING.minSpanWork, Math.round(TUNING.spanWork + extra * TUNING.spanWorkPerHex)),
  };
}

export function checkSpan(
  world: World,
  from: Hex,
  to: Hex,
): { err: GameMessage | null; path: Hex[]; code?: 'landOnIsland' | 'needShoreNode' } {
  const sj = world.junctionAt(from);
  if (!sj) return { err: 'needShoreNode', code: 'needShoreNode', path: [from] };
  if (!world.isShore(from)) return { err: 'notShore', path: [from] };
  if (world.project) return { err: 'spanBusy', path: [from] };
  if (!world.cableYardFor(sj.id)) return { err: 'needSpanworks', path: [from] };

  const st = world.tile(from)!;
  const et = world.tile(to);
  const reach = TUNING.cableReach;

  // Still over water: show a sea route toward the cursor in the accent color.
  if (!et || et.land < 0) {
    const path = seaPathToward(world, from, to, reach);
    return { err: 'landOnIsland', code: 'landOnIsland', path };
  }
  if (et.land === st.land) return { err: 'mustCrossSea', path: [from] };

  const landing = spanLanding(world, et.land, to);
  if (!landing) return { err: 'farEndOpen', path: [from] };

  const path = seaRoute(world, from, landing, reach);
  if (!path) {
    const stretch = line(from, landing);
    if (stretch.length - 1 > reach) return { err: 'spanTooFar', path: stretch };
    return { err: 'spanOpenSea', path: stretch };
  }
  return { err: null, path };
}

/** Open shore hex on `landId`, preferring the one closest to the cursor. */
function spanLanding(world: World, landId: number, prefer: Hex): Hex | null {
  let best: Hex | null = null;
  let bestD = Infinity;
  for (const t of world.tiles.values()) {
    if (t.land !== landId || t.height > 0 || !world.isShore(t) || t.patch) continue;
    if (t.occ && t.occ.kind !== 'junction') continue;
    const d = distance(t, prefer);
    if (d < bestD) {
      bestD = d;
      best = t;
    }
  }
  return best;
}

/** Shortest path of open sea from a shore Node to a landing hex. */
function seaRoute(world: World, from: Hex, landing: Hex, reach: number): Hex[] | null {
  if (eq(from, landing)) return null;
  const goal = hkey(landing.q, landing.r);
  const prev = new Map<number, number | null>([[hkey(from.q, from.r), null]]);
  const dist = new Map<number, number>([[hkey(from.q, from.r), 0]]);
  const queue: Hex[] = [from];
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    const cd = dist.get(hkey(cur.q, cur.r))!;
    if (cd >= reach) continue;
    for (const n of neighbors(cur)) {
      const k = hkey(n.q, n.r);
      if (prev.has(k)) continue;
      const t = world.tile(n);
      const sea = !t || t.land < 0;
      if (k === goal) {
        prev.set(k, hkey(cur.q, cur.r));
        return reconstructPath(prev, from, landing);
      }
      if (!sea) continue;
      prev.set(k, hkey(cur.q, cur.r));
      dist.set(k, cd + 1);
      queue.push(n);
    }
  }
  return null;
}

/** Sea path from a shore Node toward a water hex under the cursor. */
function seaPathToward(world: World, from: Hex, toward: Hex, reach: number): Hex[] {
  const prev = new Map<number, number | null>([[hkey(from.q, from.r), null]]);
  const dist = new Map<number, number>([[hkey(from.q, from.r), 0]]);
  const queue: Hex[] = [from];
  let best = from;
  let bestD = distance(from, toward);
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    const cd = dist.get(hkey(cur.q, cur.r))!;
    const d = distance(cur, toward);
    if (d < bestD) {
      bestD = d;
      best = cur;
    }
    if (eq(cur, toward) || cd >= reach) continue;
    for (const n of neighbors(cur)) {
      const k = hkey(n.q, n.r);
      if (prev.has(k)) continue;
      const t = world.tile(n);
      if (t && t.land >= 0) continue;
      prev.set(k, hkey(cur.q, cur.r));
      dist.set(k, cd + 1);
      queue.push(n);
    }
  }
  return reconstructPath(prev, from, best);
}

function reconstructPath(prev: Map<number, number | null>, from: Hex, to: Hex): Hex[] {
  const path: Hex[] = [];
  let k: number | null = hkey(to.q, to.r);
  while (k != null) {
    path.push({ q: Math.floor(k / 1024) - 512, r: (k % 1024) - 512 });
    k = prev.get(k) ?? null;
  }
  path.reverse();
  if (!path.length || !eq(path[0], from)) return [from];
  return path;
}

export function commissionSpan(world: World, from: Hex, to: Hex): GameMessage | null {
  const { err, path } = checkSpan(world, from, to);
  if (err) return err;
  const needs = spanNeeds(path.length - 1);
  world.project = {
    from: world.junctionAt(from)!.id,
    to: path[path.length - 1],
    path,
    copper: 0,
    hardware: 0,
    progress: 0,
    ...needs,
  };
  world.version++;
  return null;
}
