import assert from 'node:assert/strict';
import { World } from '../src/sim/world';
import { lesson } from '../src/ui/guide';
import { objectives, chain } from '../src/ui/objectives';
import { encode, restore } from '../src/session';
import { autobuild } from '../src/dev/autobuild';
import { distance, hkey, neighbors, type Hex } from '../src/hex';

function linkPath(w: World, from: Hex, to: Hex): Hex[] | null {
  const goal = hkey(to.q, to.r);
  const prev = new Map<number, Hex | null>([[hkey(from.q, from.r), null]]);
  const queue: Hex[] = [from];
  while (queue.length) {
    const cur = queue.shift()!;
    if (hkey(cur.q, cur.r) === goal) {
      const path: Hex[] = [];
      for (let c: Hex | null = cur; c; c = prev.get(hkey(c.q, c.r)) ?? null) path.unshift(c);
      return path;
    }
    for (const n of neighbors(cur)) {
      const k = hkey(n.q, n.r);
      if (prev.has(k)) continue;
      if (hkey(n.q, n.r) !== goal && w.pathStep(n) !== 'open') continue;
      prev.set(k, cur);
      queue.push(n);
    }
  }
  return null;
}

const w = new World(7);
const page = () => lesson(w, objectives(w), 'look');
assert(!page(), 'Do not interrupt established saves');
w.living.guideStep = 0;
assert.equal(page()?.action, 'Draw Link');
const hub = [...w.buildings.values()][0];
const hubDoor = w.junctions.get(hub.door)!;
assert.equal(w.buildPath([hubDoor, { q: 1, r: 1 }]), null);
assert.equal(page()?.action, 'Next');
w.living.guideStep = 1;
const mid = { q: 1, r: 1 };
const solar = [...w.tiles.values()]
  .filter((t) => !w.canPlace('solarPanel', t))
  .sort((a, b) => distance(a, mid) - distance(b, mid))[0];
assert(solar, 'seed 7 needs a Solar Panel site');
assert.equal(w.placeBuilding('solarPanel', solar), null);
assert.equal(page()?.action, 'Draw Link');
const solarDoor = w.junctions.get(w.buildingAt(solar)!.door)!;
const path = linkPath(w, solarDoor, mid);
assert(path && path.length >= 2, 'solar door must reach the first Link');
assert.equal(w.buildPath(path), null);
assert.equal(page()?.action, '');
assert.match(page()!.status, /Hardware/);
for (let i = 0; i < 30 * 65; i++) w.tick(1 / 30);
assert.equal(page()?.action, 'Next');
assert.match(page()!.status, /Charge produced/);
assert.equal(w.living.guideStep, 1);
const restored = new World(7);
restore(restored, encode(w));
assert.deepEqual(lesson(restored, objectives(restored), 'look'), page());
w.living.guideStep = -1;
assert(!page());
const built = new World(7);
autobuild(built, 'wide');
const goals = objectives(built);
for (let i = 0; i <= chain.length; i++) {
  built.living.guideStep = i;
  const review = lesson(built, goals, 'look')!;
  assert.equal(review.total, chain.length + 1);
  assert.equal(review.action, i === chain.length ? 'Explore' : 'Next');
  assert.equal(built.buildings.get(review.target!)?.kind, i ? chain[i - 1] : 'hub');
}
console.log('Guide checks passed: first Link, delivery, production, manual progression, resume, skip and all lessons.');
