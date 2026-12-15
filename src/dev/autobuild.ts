import { gameText } from '../content/feedback';
// Scripted builds for testing: the headless sim check and the `?demo=` dev mode both use this.
import { BUILDINGS, TUNING, type BuildingKind } from '../defs';
import { type Hex, distance, hkey, neighbors } from '../hex';
import type { World } from '../sim/world';

type DemoStage = 'home' | 'span' | 'wide' | 'archipelago';

export function autobuild(
  w: World,
  stage: DemoStage | 'opening' | 'campaign',
  log: (s: string) => void = () => {},
): void {
  const hub = [...w.buildings.values()].find((b) => b.kind === 'hub')!;
  const hubDoor = () => w.junctions.get(hub.door)!;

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

  const place = (
    kind: BuildingKind,
    near: Hex | undefined,
    land = 0,
    anchor: () => Hex = hubDoor,
    required = true,
  ): void => {
    const focus = near ?? hub;
    const lands = [land, ...w.lands.filter((l) => l.reached && l.id !== land).map((l) => l.id)];
    for (const landId of lands) {
      const tiles = [...w.tiles.values()]
        .filter((t) => t.land === landId && t.height === 0)
        .sort((x, y) => distance(x, focus) - distance(y, focus));
      for (const t of tiles) {
        if (w.canPlace(kind, t)) continue;
        w.placeBuilding(kind, t);
        const b = w.buildingAt(t)!;
        if (!connect(w.junctions.get(b.door)!, anchor())) {
          w.demolishAt(t);
          continue;
        }
        if (stage !== 'campaign' && stage !== 'opening') w.rushBuild(b);
        return;
      }
    }
    if (required) log(`could not place ${kind}`);
  };

  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 30 && !w.lost; i++) {
      if (stage === 'campaign' && w.riotAge > 30) w.recover();
      w.tick(1 / 30);
    }
  };

  const patch = (kind: string, land = 0) =>
    w.patchTiles
      .filter((t) => t.patch === kind && t.land === land)
      .sort((a, b) => b.wealth - a.wealth || distance(a, hub) - distance(b, hub))[0];

  // Play the objectives in order. Construction, deliveries, and staffing all
  // use ordinary simulation time. The other stages are fast demo fixtures.
  if (stage === 'opening' || stage === 'campaign') {
    const err = w.buildPath([hubDoor(), { q: 1, r: 1 }]);
    if (err) return log(gameText(err, w.lands));
    const plan: BuildingKind[] = [
      'solarPanel',
      'batteryWorks',
      'powerStation',
      'hotspot',
      'sifter',
      'glassworks',
      'workshop',
      'hotspot',
      'recorder',
      'editor',
      'streamer',
    ];
    for (const kind of plan) {
      const source = BUILDINGS[kind].patch;
      place(kind, source ? patch(source) : hub);
      run(30);
    }
    run(420);
    if (stage === 'opening') return;
    place('diver', patch('shell'));
    place('hotspot', hub);
    place('streamer', hub);
    run(180);
  } else {
    // Secure a reef-side plot before the larger settlement crowds the coast.
    if (stage !== 'home') place('diver', patch('shell'));
    place('hotspot', hub);
    place('hotspot', hub);
    place('solarPanel', patch('spring'));
    place('batteryWorks', hub);
    place('powerStation', hub);
    run(50);
    place('sifter', patch('grove'));
    place('glassworks', hub);
    place('workshop', hub);
    run(50);
    place('recorder', patch('wellspring'));
    place('editor', hub);
    place('streamer', hub);
    place('hotspot', hub);
    place('streamer', hub);
    run(90);
    if (stage === 'home') return;
  }

  place('hotspot', hub);
  place('cableYard', hub);
  place('powerStation', hub);
  // A second panel is nice when the spring still has room; terrain puzzles may not.
  place('solarPanel', patch('spring'), 0, hubDoor, false);
  place('batteryWorks', hub);
  run(stage === 'campaign' ? 240 : 60);

  const homeShore = [...w.tiles.values()]
    .filter((t) => t.land === 0 && t.height === 0 && w.isShore(t) && !t.occ && !t.patch)
    .sort((a, b) => b.q - a.q);
  const farTiles = [...w.tiles.values()].filter((t) => t.land === 1 && t.height === 0 && !t.patch && !t.occ);
  let done = false;
  for (const s of homeShore) {
    if (done) break;
    for (const f of [...farTiles].sort((a, b) => distance(a, s) - distance(b, s))) {
      if (distance(s, f) > TUNING.cableReach) break;
      if (w.checkSpan(s, f).code !== 'needShoreNode') continue;
      w.placeJunction(s);
      if (!connect(s, hubDoor())) {
        w.demolishAt(s);
        break;
      }
      const err = w.commissionSpan(s, f);
      if (!err) {
        done = true;
        break;
      }
      log(`span: ${gameText(err, w.lands)}`);
    }
  }
  if (!done) {
    log('no span possible');
    return;
  }
  if (stage === 'span') {
    run(180);
    return;
  }
  for (let i = 0; i < 24 && w.project; i++) run(40);
  run(180);

  const spanSeg = [...w.segments.values()].find((s) => s.span);
  if (!spanSeg) return;
  const farEnd = () => w.junctions.get(spanSeg.b)!;
  place('hotspot', farEnd(), 1, farEnd);
  place('recorder', patch('wellspring', 1), 1, farEnd);
  place('editor', farEnd(), 1, farEnd);
  place('streamer', farEnd(), 1, farEnd);
  run(200);

  if (stage !== 'archipelago' && stage !== 'campaign') return;
  // Extend the existing network across the shortest available shore crossings.
  for (const target of w.lands.slice(2)) {
    const shores = [...w.tiles.values()].filter(
      (t) => t.land >= 0 && t.height === 0 && w.isShore(t) && !t.occ && !t.patch,
    );
    const reachedShores = shores.filter((t) => w.lands[t.land].reached);
    const routes = reachedShores
      .flatMap((from) =>
        shores
          .filter((t) => t.land === target.id && distance(from, t) <= TUNING.cableReach)
          .map((to) => ({ from, to, len: distance(from, to) })),
      )
      .sort((a, b) => a.len - b.len);
    let laid = false;
    for (const { from, to } of routes) {
      if (w.project) break;
      const placed = !w.junctionAt(from);
      if (placed && w.placeJunction(from)) continue;
      if (!connect(from, hubDoor())) {
        if (placed) w.demolishAt(from);
        continue;
      }
      const err = w.commissionSpan(from, to);
      if (!err) {
        laid = true;
        break;
      }
    }
    if (!laid && !w.project) return log('no route to ' + target.name);
    // Long crossings need more copper, hardware, and lay time.
    for (let i = 0; i < 160 && w.project; i++) {
      const p = w.project;
      const yard = p && w.cableYardFor(p.from);
      if (stage !== 'campaign' && p && yard) {
        if (p.copper < (p.copperNeed ?? TUNING.spanCopper)) p.copper++;
        if (p.hardware < (p.hardwareNeed ?? TUNING.spanHardware)) p.hardware++;
        // Keep the yard powered when early solar is thinning.
        if (yard.warm < 1) yard.warm = 1;
      }
      run(30);
    }
    if (!target.reached) return log('Failed crossing to ' + target.name);
  }
  run(60);
  if (stage === 'campaign') {
    for (const land of w.lands) {
      place('hotspot', land.center, land.id);
      place('datacenter', land.center, land.id);
    }
  }
}
