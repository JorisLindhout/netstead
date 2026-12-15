import { Group, Vector3 } from 'three';
import { fromWorld, neighbors, toWorld, type Hex } from '../hex';
import type { World } from '../sim/world';
import { pose } from './props';

// A loss freezes the economy. Route the visible figures independently so
// even an isolated Hub with no roads can have a walkout.
function escapeRoute(world: World, start: Vector3, id: number) {
  const origin = world.tile(fromWorld(start.x, start.z));
  if (!origin || origin.land < 0) return [];
  const queue = [origin];
  const previous = new Map<Hex, Hex | null>([[origin, null]]);
  let end = origin;
  for (const tile of queue) {
    end = tile;
    if (tile !== origin && world.isShore(tile)) break;
    const around = neighbors(tile);
    for (let i = 0; i < 6; i++) {
      const next = world.tile(around[(i + id) % 6]);
      if (
        !next ||
        next.land !== origin.land ||
        next.height > 0 ||
        previous.has(next) ||
        next.occ?.kind === 'building' ||
        next.patch
      )
        continue;
      previous.set(next, tile);
      queue.push(next);
    }
  }
  const path: Vector3[] = [];
  for (let h: Hex | null = end; h && h !== origin; h = previous.get(h) ?? null) {
    const { x, z } = toWorld(h);
    path.unshift(new Vector3(x + 0.27 * Math.cos(id), 0.06, z + 0.27 * Math.sin(id)));
  }
  return path;
}

export function walkout(world: World, g: Group, id: number, elapsed: number, dt: number) {
  const route: Vector3[] = (g.userData.escape ??= escapeRoute(world, g.position, id));
  const walking = elapsed > 0.55 + (id % 7) * 0.12 && route.length > 0;
  if (walking) {
    const next = route[0];
    const distance = g.position.distanceTo(next);
    g.rotation.y = Math.atan2(next.x - g.position.x, next.z - g.position.z);
    const step = dt * (1.8 + (id % 5) * 0.12);
    if (distance <= step) {
      g.position.copy(next);
      route.shift();
    } else g.position.lerp(next, step / distance);
  }
  pose(g, elapsed, id, false, walking, 0.6);
  if (!walking) g.userData.arm.rotation.z = 2.6 + 0.4 * Math.sin(elapsed * 9 + id);
}
