// Scripted builds for testing: the headless sim check and the `?demo=` dev mode both use this.
import type { BuildingKind } from '../defs';
import { type Hex, distance, hkey, neighbors } from '../hex';
import type { World } from '../sim/world';

export type DemoStage = 'home' | 'span' | 'wide';

export function autobuild(w: World, stage: DemoStage, log: (s: string) => void = () => {}): void {
  const nest = [...w.buildings.values()].find((b) => b.kind === 'nest')!;
  const nestDoor = () => w.junctions.get(nest.door)!;

  /** BFS from `from` to any ring or path already on `to`'s network. */
  const bfs = (from: Hex, to: Hex): Hex[] | null => {
    const toJ = w.junctionAt(to);
    const fromJ = w.junctionAt(from);
    const targetComp = toJ ? w.compOf(toJ.id) : -1;
    const fromComp = fromJ ? w.compOf(fromJ.id) : -2;
    if (targetComp === fromComp) return null;
    const onTarget = (h: Hex) => {
      if (h.q === to.q && h.r === to.r) return true;
      const j = w.junctionAt(h);
      if (j) return w.compOf(j.id) === targetComp;
      const s = w.segmentAt(h);
      return !!s && !s.span && w.compOf(s.a) === targetComp;
    };
    const prev = new Map<number, Hex | null>([[hkey(from.q, from.r), null]]);
    const queue: Hex[] = [from];
    while (queue.length) {
      const cur = queue.shift()!;
      if (cur !== from && onTarget(cur)) {
        const path: Hex[] = [];
        let c: Hex | null = cur;
        while (c) {
          path.unshift(c);
          c = prev.get(hkey(c.q, c.r)) ?? null;
        }
        return path;
      }
      for (const n of neighbors(cur)) {
        const k = hkey(n.q, n.r);
        if (prev.has(k)) continue;
        if (!onTarget(n) && w.pathStep(n) !== 'open') continue;
        prev.set(k, cur);
        queue.push(n);
      }
    }
    return null;
  };

  const connect = (a: Hex, b: Hex): boolean => {
    const p = bfs(a, b);
    if (!p) return false;
    const err = w.buildPath(p);
    if (err) return false;
    for (let i = 3; i < p.length - 2; i += 3) w.placeJunction(p[i]);
    return true;
  };

  const place = (kind: BuildingKind, near: Hex, land = 0, hub: () => Hex = nestDoor): void => {
    const tiles = [...w.tiles.values()].filter((t) => t.land === land).sort((x, y) => distance(x, near) - distance(y, near));
    for (const t of tiles) {
      if (w.canPlace(kind, t)) continue;
      w.placeBuilding(kind, t);
      const b = w.buildingAt(t)!;
      if (!connect(w.junctions.get(b.door)!, hub())) {
        w.demolishAt(t);
        continue;
      }
      return;
    }
    log(`could not place ${kind}`);
  };

  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 30; i++) w.tick(1 / 30);
  };

  const patch = (kind: string, land = 0) =>
    w.patchTiles
      .filter((t) => t.patch === kind && t.land === land)
      .sort((a, b) => distance(a, nest) - distance(b, nest))[0];

  for (const n of w.buildings.values()) if (n.kind === 'neighbor') connect(w.junctions.get(n.door)!, nestDoor());

  place('gatherer', patch('spring'));
  place('kiln', nest);
  place('heart', nest);
  run(50);
  place('picker', patch('grove'));
  place('loom', nest);
  place('bench', nest);
  run(50);
  place('listener', patch('wellspring'));
  place('weaver', nest);
  place('hearth', nest);
  run(90);
  if (stage === 'home') return;

  place('diver', patch('shell'));
  place('spanworks', nest);
  place('heart', nest);
  place('gatherer', patch('spring'));
  place('kiln', nest);
  run(60);

  const homeShore = [...w.tiles.values()]
    .filter((t) => t.land === 0 && w.isShore(t) && !t.occ && !t.patch)
    .sort((a, b) => b.q - a.q);
  const farTiles = [...w.tiles.values()].filter((t) => t.land === 1 && !t.patch && !t.occ);
  let done = false;
  for (const s of homeShore) {
    if (done) break;
    for (const f of [...farTiles].sort((a, b) => distance(a, s) - distance(b, s))) {
      if (distance(s, f) > 10) break;
      if (w.checkSpan(s, f).err !== 'Start a Span from a ring on the shore.') continue;
      w.placeJunction(s);
      if (!connect(s, nestDoor())) {
        w.demolishAt(s);
        break;
      }
      const err = w.commissionSpan(s, f);
      if (!err) {
        done = true;
        break;
      }
      log(`span: ${err}`);
    }
  }
  if (!done) {
    log('no span possible');
    return;
  }
  if (stage === 'span') {
    run(120);
    return;
  }
  for (let i = 0; i < 12 && w.project; i++) run(30);
  run(130);

  const spanSeg = [...w.segments.values()].find((s) => s.span);
  if (!spanSeg) return;
  const farEnd = () => w.junctions.get(spanSeg.b)!;
  for (const n of [...w.buildings.values()]) if (n.kind === 'neighbor' && n.land === 1) connect(w.junctions.get(n.door)!, farEnd());
  place('lodging', nest);
  place('lodging', nest);
  place('listener', patch('wellspring'));
  place('weaver', nest);
  place('hearth', farEnd(), 1, farEnd);
  run(200);
}
