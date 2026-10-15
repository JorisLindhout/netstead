import { copy } from '../copy';
import {
  BUILDINGS,
  type BuildingKind,
  type Good,
  GOODS,
  type PatchKind,
  PATCH_NAMES,
  PATCH_WEALTH_FLOOR,
  START_STOCK,
  TUNING,
  moodPace,
  needsCrew,
  patchYield,
} from '../defs';
import { type Hex, DOOR_DIR, add, adjacent, distance, eq, hkey, line, neighbors } from '../hex';
import { generateMap, type Land, type Tile } from './mapgen';

export type { Land, Tile };

export interface Item {
  id: number;
  good: Good;
  /** Destination building id, or -1 when orphaned. */
  dest: number;
  nextSeg: number;
  waited: number;
}

export interface Junction {
  id: number;
  q: number;
  r: number;
  segs: number[];
  items: Item[];
  door: number | null;
}

export interface Carrier {
  /** 0 at junction a, 1 at junction b. */
  pos: number;
  state: 'idle' | 'fetch' | 'carry';
  end: 0 | 1;
  load: Item[];
  blocked: number;
  moving: boolean;
  sat: number;
  phone: boolean;
}

export interface Segment {
  id: number;
  a: number;
  b: number;
  path: Hex[];
  len: number;
  span: boolean;
  carrier: Carrier;
}

export interface Building {
  id: number;
  kind: BuildingKind;
  q: number;
  r: number;
  land: number;
  door: number;
  tier: 1 | 2;
  state: 'site' | 'empty' | 'active' | 'upgrading';
  need: number;
  got: number;
  buildProgress: number;
  inv: Record<Good, number>;
  incoming: Record<Good, number>;
  out: number;
  progress: number;
  busy: boolean;
  wantWork: boolean;
  working: boolean;
  warm: number;
  pulse: number;
  burn: number;
  charge: number;
  sat: number;
  starved: number;
}

export interface Worker {
  id: number;
  home: number;
  job: number | null;
  sat: number;
  state: 'home' | 'walk' | 'job';
  phone: boolean;
  /** Junction ids from current position toward the destination. */
  path: number[];
  pathI: number;
  along: number;
}

export interface SpanProject {
  from: number;
  to: Hex;
  path: Hex[];
  pearl: number;
  fittings: number;
  progress: number;
}

export interface Meters {
  comfort: number;
  warmth: number;
  flow: number;
  room: number;
  balance: number;
}

export type WorldEvent = { type: 'toast'; text: string } | { type: 'landReached'; land: number } | { type: 'riot' };

function emptyGoods(): Record<Good, number> {
  return Object.fromEntries(GOODS.map((g) => [g, 0])) as Record<Good, number>;
}

const HARVESTERS = new Set<BuildingKind>(['gatherer', 'picker', 'listener', 'diver']);

function hireScore(kind: BuildingKind): number {
  switch (kind) {
    case 'heart':
      return 0;
    case 'gatherer':
    case 'kiln':
    case 'picker':
    case 'loom':
    case 'bench':
    case 'diver':
      return 1;
    case 'hearth':
    case 'weaver':
    case 'listener':
      return 2;
    case 'spanworks':
      return 3;
    default:
      return 4;
  }
}

export const NEED_SHORE_NODE = copy.place.needShoreNode;

export class World {
  readonly seed: number;
  tiles: Map<number, Tile>;
  lands: Land[];
  readonly patchTiles: Tile[];
  junctions = new Map<number, Junction>();
  segments = new Map<number, Segment>();
  buildings = new Map<number, Building>();
  project: SpanProject | null = null;
  time = 0;
  /** Bumped on every structural change so views can resync static meshes. */
  version = 0;
  meters: Meters = { comfort: 1, warmth: 1, flow: 1, room: 1, balance: 100 };
  workers = new Map<number, Worker>();
  stats = { supply: 0, demand: 0, room: 0, neighbors: 0, jobs: 0, staffed: 0, charge: 0 };
  events: WorldEvent[] = [];
  /** Seconds Joy has been under the riot line. */
  riotAge = 0;
  lost = false;

  private nextId = 1;
  private comp = new Map<number, number>();
  private compDirty = true;
  private distCache = new Map<number, Map<number, number>>();
  private distAge = 0;
  private rerouteAge = 0;
  private dispatchAge = 0;
  private routedVersion = -1;

  constructor(seed: number) {
    this.seed = seed;
    const map = generateMap(seed);
    this.tiles = map.tiles;
    this.lands = map.lands;
    this.patchTiles = [...this.tiles.values()].filter((t) => t.patch);

    const nest = this.makeBuilding('nest', map.nest);
    nest.state = 'active';
    nest.charge = TUNING.chargeCap;
    for (const [g, n] of Object.entries(START_STOCK)) nest.inv[g as Good] = n;

    this.fillBeds(nest);
  }

  // ---------------------------------------------------------------- queries

  tile(h: Hex): Tile | undefined {
    return this.tiles.get(hkey(h.q, h.r));
  }

  isShore(h: Hex): boolean {
    return neighbors(h).some((n) => (this.tile(n)?.land ?? -1) < 0);
  }

  private isFreeLand(h: Hex, needReached = true): boolean {
    const t = this.tile(h);
    if (!t || t.land < 0 || t.patch || t.occ) return false;
    return !needReached || this.lands[t.land].reached;
  }

  /** How a path being drawn may use this hex: walk through it, end on it, or not at all. */
  pathStep(h: Hex): 'open' | 'end' | 'blocked' {
    const t = this.tile(h);
    if (!t || t.land < 0 || !this.lands[t.land].reached) return 'blocked';
    if (t.occ?.kind === 'junction') return 'end';
    if (t.occ?.kind === 'road') return this.segments.get(t.occ.id)?.span ? 'blocked' : 'end';
    return t.occ || t.patch ? 'blocked' : 'open';
  }

  junctionAt(h: Hex): Junction | undefined {
    const occ = this.tile(h)?.occ;
    return occ?.kind === 'junction' ? this.junctions.get(occ.id) : undefined;
  }

  buildingAt(h: Hex): Building | undefined {
    const occ = this.tile(h)?.occ;
    return occ?.kind === 'building' ? this.buildings.get(occ.id) : undefined;
  }

  segmentAt(h: Hex): Segment | undefined {
    const occ = this.tile(h)?.occ;
    return occ?.kind === 'road' ? this.segments.get(occ.id) : undefined;
  }

  allItems(): { item: Item; where: Junction | Segment }[] {
    const out: { item: Item; where: Junction | Segment }[] = [];
    for (const j of this.junctions.values()) for (const item of j.items) out.push({ item, where: j });
    for (const s of this.segments.values()) for (const item of s.carrier.load) out.push({ item, where: s });
    return out;
  }

  stock(good: Good): number {
    let n = 0;
    for (const b of this.buildings.values()) if (BUILDINGS[b.kind].storeCap && b.state === 'active') n += b.inv[good];
    return n;
  }

  compOf(junctionId: number): number {
    this.ensureComp();
    return this.comp.get(junctionId) ?? junctionId;
  }

  // ------------------------------------------------------------ placement

  canPlace(kind: BuildingKind, h: Hex): string | null {
    const def = BUILDINGS[kind];
    const t = this.tile(h);
    if (!def.placeable) return copy.place.cantPlace;
    if (!t || t.land < 0) return copy.place.needLand;
    if (!this.lands[t.land].reached) return copy.place.islandOffline;
    if (t.patch) return copy.place.patchHex(PATCH_NAMES[t.patch]);
    if (t.occ) return copy.place.hexTaken;
    const doorHex = add(h, DOOR_DIR);
    const door = this.tile(doorHex);
    if (!door || door.land !== t.land || door.patch) return copy.place.needDoorLand;
    if (door.occ?.kind === 'building') return copy.place.needDoorLand;
    if (door.occ?.kind === 'junction' && this.junctions.get(door.occ.id)?.door != null)
      return copy.place.doorTaken;
    if (door.occ?.kind === 'road' && this.segments.get(door.occ.id)?.span) return copy.place.doorOnSpan;
    if (def.patch) {
      const near = this.patchTiles.some((p) => p.patch === def.patch && distance(p, h) <= TUNING.harvestReach);
      if (!near) return copy.place.needPatch(PATCH_NAMES[def.patch], TUNING.harvestReach);
    }
    return null;
  }

  placeBuilding(kind: BuildingKind, h: Hex): string | null {
    const err = this.canPlace(kind, h);
    if (err) return err;
    const b = this.makeBuilding(kind, h);
    b.need = BUILDINGS[kind].cost;
    if (b.need === 0) b.state = 'active';
    return null;
  }

  canJunction(h: Hex): string | null {
    const t = this.tile(h);
    if (!t || t.land < 0 || !this.lands[t.land].reached) return copy.place.nodesNeedLand;
    if (t.occ?.kind === 'junction') return copy.place.nodeExists;
    if (t.occ?.kind === 'road') {
      const s = this.segments.get(t.occ.id);
      if (s?.span) return copy.place.cantSplitSpan;
      return null;
    }
    if (t.occ || t.patch) return copy.place.hexTaken;
    return null;
  }

  placeJunction(h: Hex): string | null {
    const err = this.canJunction(h);
    if (err) return err;
    this.ensureJunction(h);
    return null;
  }

  /** Validates a drawn path. Interior hexes must be open; ends may be junctions, paths, or open land. */
  checkPath(path: Hex[]): string | null {
    if (path.length < 2) return copy.place.dragFurther;
    for (let i = 1; i < path.length; i++) if (!adjacent(path[i - 1], path[i])) return copy.place.linksStep;
    const keys = new Set(path.map((h) => hkey(h.q, h.r)));
    if (keys.size !== path.length) return copy.place.linksNoLoop;
    const endOk = (h: Hex) => {
      const t = this.tile(h);
      if (!t || t.land < 0 || !this.lands[t.land].reached) return false;
      if (t.occ?.kind === 'junction') return true;
      if (t.occ?.kind === 'road') return !this.segments.get(t.occ.id)?.span;
      return !t.occ && !t.patch;
    };
    if (!endOk(path[0]) || !endOk(path[path.length - 1])) return copy.place.linksNeedEnds;
    for (let i = 1; i < path.length - 1; i++) if (!this.isFreeLand(path[i])) return copy.place.linkBlocked;
    const a = this.junctionAt(path[0]);
    const b = this.junctionAt(path[path.length - 1]);
    if (a && b && a.id === b.id) return copy.place.linkLoops;
    return null;
  }

  buildPath(path: Hex[]): string | null {
    const err = this.checkPath(path);
    if (err) return err;
    this.ensureJunction(path[0]);
    this.ensureJunction(path[path.length - 1]);
    this.addSegment(path, false);
    return null;
  }

  checkSpan(from: Hex, to: Hex): { err: string | null; path: Hex[] } {
    const path = line(from, to);
    const sj = this.junctionAt(from);
    if (!sj) return { err: NEED_SHORE_NODE, path };
    if (!this.isShore(from)) return { err: copy.place.notShore, path };
    const st = this.tile(from)!;
    const et = this.tile(to);
    if (!et || et.land < 0) return { err: copy.place.landOnIsland, path };
    if (et.land === st.land) return { err: copy.place.mustCrossSea, path };
    if (path.length - 1 > TUNING.spanworksMaxReach) return { err: copy.place.spanTooFar, path };
    for (let i = 1; i < path.length - 1; i++)
      if ((this.tile(path[i])?.land ?? -1) >= 0) return { err: copy.place.spanOpenSea, path };
    if (et.patch || (et.occ && et.occ.kind !== 'junction')) return { err: copy.place.farEndOpen, path };
    if (this.project) return { err: copy.place.spanBusy, path };
    if (!this.spanworksFor(sj.id)) return { err: copy.place.needSpanworks, path };
    return { err: null, path };
  }

  commissionSpan(from: Hex, to: Hex): string | null {
    const { err, path } = this.checkSpan(from, to);
    if (err) return err;
    this.project = { from: this.junctionAt(from)!.id, to, path, pearl: 0, fittings: 0, progress: 0 };
    this.version++;
    return null;
  }

  spanworksFor(junctionId: number): Building | undefined {
    const root = this.compOf(junctionId);
    for (const b of this.buildings.values())
      if (b.kind === 'spanworks' && (b.state === 'active' || b.state === 'empty') && this.compOf(b.door) === root) return b;
    return undefined;
  }

  canUpgrade(b: Building): boolean {
    return BUILDINGS[b.kind].upgradable === true && b.tier === 1 && b.state === 'active';
  }

  upgrade(b: Building): string | null {
    if (!this.canUpgrade(b)) return copy.place.cantUpgrade;
    b.state = 'upgrading';
    b.need = TUNING.upgradeCost;
    b.got = 0;
    b.buildProgress = 0;
    b.working = false;
    this.version++;
    return null;
  }

  demolishAt(h: Hex): string | null {
    const t = this.tile(h);
    if (!t?.occ) return copy.place.nothingToClear;
    if (t.occ.kind === 'building') {
      const b = this.buildings.get(t.occ.id)!;
      if (b.kind === 'nest') return copy.place.hubStays(BUILDINGS[b.kind].name);
      this.removeBuilding(b);
      return null;
    }
    if (t.occ.kind === 'road') {
      this.removeSegment(this.segments.get(t.occ.id)!);
      return null;
    }
    const j = this.junctions.get(t.occ.id)!;
    if (j.door != null) {
      const b = this.buildings.get(j.door);
      if (b && b.kind === 'nest') return copy.place.hubDoor(BUILDINGS[b.kind].name);
    }
    if (this.project?.from === j.id) this.project = null;
    this.removeJunction(j);
    return null;
  }

  demolishBuilding(b: Building): string | null {
    return this.demolishAt(b);
  }

  // -------------------------------------------------------- graph editing

  private id(): number {
    return this.nextId++;
  }

  private markDirty(): void {
    this.compDirty = true;
    this.distCache.clear();
    this.version++;
  }

  private makeBuilding(kind: BuildingKind, h: Hex): Building {
    const t = this.tile(h)!;
    const door = this.ensureJunction(add(h, DOOR_DIR));
    const b: Building = {
      id: this.id(),
      kind,
      q: h.q,
      r: h.r,
      land: t.land,
      door: door.id,
      tier: 1,
      state: 'site',
      need: 0,
      got: 0,
      buildProgress: 0,
      inv: emptyGoods(),
      incoming: emptyGoods(),
      out: 0,
      progress: 0,
      busy: false,
      wantWork: false,
      working: false,
      warm: 1,
      pulse: 0,
      burn: 0,
      charge: 0,
      sat: 1,
      starved: 0,
    };
    door.door = b.id;
    t.occ = { kind: 'building', id: b.id };
    this.buildings.set(b.id, b);
    this.markDirty();
    return b;
  }

  private ensureJunction(h: Hex): Junction {
    const t = this.tile(h)!;
    if (t.occ?.kind === 'junction') return this.junctions.get(t.occ.id)!;
    if (t.occ?.kind === 'road') return this.splitSegment(this.segments.get(t.occ.id)!, h);
    const j: Junction = { id: this.id(), q: h.q, r: h.r, segs: [], items: [], door: null };
    this.junctions.set(j.id, j);
    t.occ = { kind: 'junction', id: j.id };
    this.markDirty();
    return j;
  }

  private splitSegment(seg: Segment, h: Hex): Junction {
    const idx = seg.path.findIndex((p) => eq(p, h));
    const first = seg.path.slice(0, idx + 1);
    const second = seg.path.slice(idx);
    const load = seg.carrier.load;
    seg.carrier.load = [];
    this.removeSegment(seg);
    const j: Junction = { id: this.id(), q: h.q, r: h.r, segs: [], items: [], door: null };
    this.junctions.set(j.id, j);
    this.tile(h)!.occ = { kind: 'junction', id: j.id };
    this.addSegment(first, false);
    this.addSegment(second, false);
    for (const item of load) this.arrive(item, j);
    this.markDirty();
    return j;
  }

  private addSegment(path: Hex[], span: boolean): Segment {
    const a = this.junctionAt(path[0])!;
    const b = this.junctionAt(path[path.length - 1])!;
    const s: Segment = {
      id: this.id(),
      a: a.id,
      b: b.id,
      path: path.map((p) => ({ q: p.q, r: p.r })),
      len: path.length - 1,
      span,
      carrier: { pos: 0.5, state: 'idle', end: 0, load: [], blocked: 0, moving: false, sat: 1, phone: true },
    };
    if (!span) for (let i = 1; i < path.length - 1; i++) this.tile(path[i])!.occ = { kind: 'road', id: s.id };
    a.segs.push(s.id);
    b.segs.push(s.id);
    this.segments.set(s.id, s);
    this.markDirty();
    return s;
  }

  private removeSegment(s: Segment): void {
    const a = this.junctions.get(s.a);
    const b = this.junctions.get(s.b);
    if (a) a.segs = a.segs.filter((id) => id !== s.id);
    if (b) b.segs = b.segs.filter((id) => id !== s.id);
    if (!s.span)
      for (let i = 1; i < s.path.length - 1; i++) {
        const t = this.tile(s.path[i]);
        if (t?.occ?.kind === 'road' && t.occ.id === s.id) t.occ = null;
      }
    this.segments.delete(s.id);
    const dropAt = s.carrier.pos < 0.5 ? a : b;
    for (const item of s.carrier.load) {
      if (dropAt) this.arrive(item, dropAt);
      else this.vanish(item);
    }
    s.carrier.load = [];
    this.markDirty();
  }

  private removeJunction(j: Junction): void {
    for (const sid of [...j.segs]) {
      const s = this.segments.get(sid);
      if (!s) continue;
      const load = s.carrier.load;
      s.carrier.load = [];
      this.removeSegment(s);
      const other = this.junctions.get(s.a === j.id ? s.b : s.a);
      for (const item of load) {
        if (other) this.arrive(item, other);
        else this.vanish(item);
      }
    }
    for (const item of j.items) this.vanish(item);
    j.items = [];
    if (j.door != null) {
      const b = this.buildings.get(j.door);
      if (b) this.removeBuilding(b);
    }
    const t = this.tile(j);
    if (t?.occ?.kind === 'junction' && t.occ.id === j.id) t.occ = null;
    this.junctions.delete(j.id);
    this.markDirty();
  }

  private removeBuilding(b: Building): void {
    for (const w of this.workers.values()) {
      if (w.job === b.id) this.sendHome(w);
      if (w.home === b.id) this.rehome(w);
    }
    const t = this.tile(b);
    if (t?.occ?.kind === 'building' && t.occ.id === b.id) t.occ = null;
    const door = this.junctions.get(b.door);
    if (door && door.door === b.id) door.door = null;
    this.buildings.delete(b.id);
    this.markDirty();
  }

  crewAt(b: Building): Worker | undefined {
    for (const w of this.workers.values()) if (w.job === b.id && w.state === 'job') return w;
  }

  /** Skip construction wait. Autobuild uses this so the headless sim can still finish. */
  rushBuild(b: Building): void {
    b.got = b.need;
    b.buildProgress = 1;
    if (needsCrew(b.kind)) b.state = 'empty';
    else {
      b.state = 'active';
      this.fillBeds(b);
    }
    this.version++;
  }

  private bedsOf(b: Building): number {
    return b.state === 'active' ? (BUILDINGS[b.kind].room ?? 0) : 0;
  }

  private occupantsOf(homeId: number): number {
    let n = 0;
    for (const w of this.workers.values()) if (w.home === homeId) n++;
    return n;
  }

  private fillBeds(home: Building): void {
    const cap = this.bedsOf(home);
    while (this.occupantsOf(home.id) < cap) this.spawnWorker(home);
  }

  private spawnWorker(home: Building): Worker {
    const w: Worker = {
      id: this.id(),
      home: home.id,
      job: null,
      sat: 1,
      state: 'home',
      phone: false,
      path: [],
      pathI: 0,
      along: 0,
    };
    this.workers.set(w.id, w);
    return w;
  }

  private sendHome(w: Worker): void {
    const jobDoor = w.job != null ? this.buildings.get(w.job)?.door : undefined;
    w.job = null;
    const home = this.buildings.get(w.home);
    if (!home) {
      this.rehome(w);
      return;
    }
    if (jobDoor && w.state === 'job') {
      w.state = 'walk';
      w.path = [jobDoor];
      w.pathI = 0;
      w.along = 0;
    }
    this.startWalk(w, home.door);
  }

  private rehome(w: Worker): void {
    for (const b of this.buildings.values()) {
      if (!this.bedsOf(b) || this.occupantsOf(b.id) >= this.bedsOf(b)) continue;
      w.home = b.id;
      this.sendHome(w);
      return;
    }
    this.workers.delete(w.id);
  }

  // ---------------------------------------------------------------- routing

  private ensureComp(): void {
    if (!this.compDirty) return;
    this.compDirty = false;
    const parent = new Map<number, number>();
    const find = (x: number): number => {
      let p = parent.get(x) ?? x;
      while (p !== (parent.get(p) ?? p)) p = parent.get(p) ?? p;
      parent.set(x, p);
      return p;
    };
    for (const j of this.junctions.values()) parent.set(j.id, j.id);
    for (const s of this.segments.values()) {
      const ra = find(s.a);
      const rb = find(s.b);
      if (ra !== rb) parent.set(ra, rb);
    }
    this.comp.clear();
    for (const j of this.junctions.values()) this.comp.set(j.id, find(j.id));
  }

  private segCost(s: Segment, toward: Junction | undefined): number {
    const base = s.span ? s.len * 0.3 : s.len;
    return base + (toward ? toward.items.length * 0.35 : 0) + (s.carrier.load.length > 0 ? 0.5 : 0);
  }

  distTo(target: number): Map<number, number> {
    const cached = this.distCache.get(target);
    if (cached) return cached;
    const dist = new Map<number, number>([[target, 0]]);
    const done = new Set<number>();
    const open = [target];
    while (open.length) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (dist.get(open[i])! < dist.get(open[bi])!) bi = i;
      const cur = open.splice(bi, 1)[0];
      if (done.has(cur)) continue;
      done.add(cur);
      const j = this.junctions.get(cur);
      if (!j) continue;
      const d = dist.get(cur)!;
      for (const sid of j.segs) {
        const s = this.segments.get(sid)!;
        const other = s.a === cur ? s.b : s.a;
        const nd = d + this.segCost(s, j);
        if (nd < (dist.get(other) ?? Infinity)) {
          dist.set(other, nd);
          open.push(other);
        }
      }
    }
    this.distCache.set(target, dist);
    return dist;
  }

  private route(item: Item, j: Junction): void {
    const b = this.buildings.get(item.dest);
    if (!b) {
      item.dest = -1;
      item.nextSeg = -1;
      return;
    }
    const dist = this.distTo(b.door);
    let best = -1;
    let bestCost = Infinity;
    for (const sid of j.segs) {
      const s = this.segments.get(sid)!;
      const other = s.a === j.id ? s.b : s.a;
      const d = dist.get(other);
      if (d === undefined) continue;
      const cost = d + this.segCost(s, this.junctions.get(other));
      if (cost < bestCost) {
        bestCost = cost;
        best = sid;
      }
    }
    item.nextSeg = best;
  }

  private arrive(item: Item, j: Junction): void {
    const b = this.buildings.get(item.dest);
    if (b && b.door === j.id) {
      this.deliver(b, item);
      return;
    }
    item.waited = 0;
    j.items.push(item);
    this.route(item, j);
  }

  private deliver(b: Building, item: Item): void {
    const g = item.good;
    b.incoming[g] = Math.max(0, b.incoming[g] - 1);
    b.pulse = Math.max(b.pulse, 0.5);
    if (b.state !== 'active') {
      if (g === 'fittings') b.got++;
      else b.inv[g]++;
      return;
    }
    if (b.kind === 'spanworks' && this.project && (g === 'pearl' || g === 'fittings')) {
      this.project[g]++;
      return;
    }
    b.inv[g]++;
  }

  private vanish(item: Item): void {
    const b = this.buildings.get(item.dest);
    if (b) b.incoming[item.good] = Math.max(0, b.incoming[item.good] - 1);
  }

  private spawnItem(src: Building, good: Good, dest: Building): void {
    const j = this.junctions.get(src.door)!;
    dest.incoming[good]++;
    const item: Item = { id: this.id(), good, dest: dest.id, nextSeg: -1, waited: 0 };
    src.pulse = 1;
    this.arrive(item, j);
  }

  // ------------------------------------------------------------- dispatch

  private demandOf(b: Building, good: Good): number {
    const def = BUILDINGS[b.kind];
    if (b.state !== 'active') {
      return good === 'fittings' ? b.need - b.got - b.incoming.fittings : 0;
    }
    if (b.kind === 'spanworks') {
      const p = this.project;
      if (p && this.spanworksFor(p.from)?.id === b.id) {
        if (good === 'pearl') return TUNING.spanPearl - p.pearl - b.incoming.pearl;
        if (good === 'fittings') return TUNING.spanFittings - p.fittings - b.incoming.fittings;
      }
    }
    if (needsCrew(b.kind) && good === 'comfort') {
      const queued = b.inv.comfort + b.incoming.comfort;
      if (queued >= TUNING.crewScrollCap) return 0;
      const sat = this.crewAt(b)?.sat ?? 1;
      if (sat > 0.75 && queued >= 1) return 0;
      return TUNING.crewScrollCap - queued;
    }
    if (def.input === good) return TUNING.inputCap - b.inv[good] - b.incoming[good];
    return 0;
  }

  private doorHasRoom(b: Building): boolean {
    const j = this.junctions.get(b.door);
    return !!j && j.items.length < TUNING.junctionCap;
  }

  private findSupply(good: Good, target: Building): Building | undefined {
    const dist = this.distTo(target.door);
    let best: Building | undefined;
    let bestCost = Infinity;
    for (const b of this.buildings.values()) {
      if (b === target || b.state !== 'active') continue;
      const def = BUILDINGS[b.kind];
      const has = def.storeCap ? b.inv[good] > 0 : def.output === good && b.out > 0;
      if (!has) continue;
      const d = dist.get(b.door);
      if (d === undefined || !this.doorHasRoom(b)) continue;
      const cost = d + (def.storeCap ? 2 : 0);
      if (cost < bestCost) {
        bestCost = cost;
        best = b;
      }
    }
    return best;
  }

  private storeSpace(b: Building): number {
    const cap = BUILDINGS[b.kind].storeCap ?? 0;
    let used = 0;
    for (const g of GOODS) used += b.inv[g] + b.incoming[g];
    return cap - used;
  }

  private nearestStore(fromDoor: number, accept?: (b: Building) => boolean): Building | undefined {
    const dist = this.distTo(fromDoor);
    let best: Building | undefined;
    let bestD = Infinity;
    for (const b of this.buildings.values()) {
      if (!BUILDINGS[b.kind].storeCap || b.state !== 'active' || this.storeSpace(b) <= 0) continue;
      if (accept && !accept(b)) continue;
      const d = dist.get(b.door);
      if (d !== undefined && d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  private dispatch(): void {
    const list = [...this.buildings.values()];
    const offset = Math.floor(this.time * 7) % Math.max(1, list.length);
    for (let i = 0; i < list.length; i++) {
      const b = list[(i + offset) % list.length];
      for (const good of GOODS) {
        let want = Math.min(2, this.demandOf(b, good));
        while (want-- > 0) {
          const src = this.findSupply(good, b);
          if (!src) break;
          if (BUILDINGS[src.kind].storeCap) src.inv[good]--;
          else src.out--;
          this.spawnItem(src, good, b);
        }
      }
    }

    // Unwanted output drifts to the nearest Store, Settlers-style, until the Store has a small reserve.
    for (const b of list) {
      const def = BUILDINGS[b.kind];
      if (b.state !== 'active' || def.storeCap || !def.output || b.out < TUNING.outputCap) continue;
      if (!this.doorHasRoom(b)) continue;
      const good = def.output;
      const store = this.nearestStore(b.door, (s) => s.inv[good] + s.incoming[good] < TUNING.storeReserve);
      if (!store) continue;
      b.out--;
      this.spawnItem(b, def.output, store);
    }

    // Orphans look for a Store; stuck ones eventually fade.
    for (const j of this.junctions.values()) {
      for (const item of [...j.items]) {
        if (item.dest !== -1 && item.nextSeg !== -1) continue;
        if (item.dest !== -1 && item.waited < 10) continue;
        if (item.dest !== -1) {
          this.vanish(item);
          item.dest = -1;
        }
        const store = this.nearestStore(j.id);
        if (store) {
          item.dest = store.id;
          store.incoming[item.good]++;
          j.items.splice(j.items.indexOf(item), 1);
          this.arrive(item, j);
        } else if (item.waited > 8) {
          j.items.splice(j.items.indexOf(item), 1);
        }
      }
    }
  }

  // ----------------------------------------------------------------- tick

  tick(dt: number): void {
    this.time += dt;
    this.distAge += dt;
    if (this.distAge > 2) {
      this.distAge = 0;
      this.distCache.clear();
    }

    this.rerouteAge += dt;
    if (this.rerouteAge > 1.5 || this.routedVersion !== this.version) {
      this.rerouteAge = 0;
      this.routedVersion = this.version;
      for (const j of this.junctions.values()) for (const item of j.items) this.route(item, j);
    }

    for (const j of this.junctions.values()) for (const item of j.items) item.waited += dt;

    this.dispatchAge += dt;
    if (this.dispatchAge > 0.4) {
      this.dispatchAge = 0;
      this.dispatch();
    }

    for (const s of [...this.segments.values()]) this.tickCarrier(s, dt);
    this.tickWarmth(dt);
    for (const b of this.buildings.values()) this.tickBuilding(b, dt);
    this.tickCrew(dt);
    this.tickProject(dt);
    this.tickMeters(dt);
  }

  private networkMood(junctionId: number): number {
    const root = this.compOf(junctionId);
    let sum = 0;
    let n = 0;
    for (const w of this.workers.values()) {
      const home = this.buildings.get(w.home);
      if (!home || this.compOf(home.door) !== root) continue;
      sum += w.sat;
      n++;
    }
    return n ? sum / n : this.meters.comfort;
  }

  private tickCarrier(s: Segment, dt: number): void {
    const c = s.carrier;
    c.sat += (this.networkMood(s.a) - c.sat) * Math.min(1, dt * 1.2);
    if (c.load.some((i) => i.good === 'comfort')) c.sat = Math.min(1, c.sat + dt * 0.12);
    const speed = (TUNING.carrierSpeed * moodPace(c.sat) * (s.span ? TUNING.spanSpeedMult : 1)) / Math.max(1, s.len);
    const cap = s.span ? TUNING.spanLoad : 1;
    const ends = [this.junctions.get(s.a)!, this.junctions.get(s.b)!];
    c.moving = false;

    const moveTo = (target: number): boolean => {
      const d = target - c.pos;
      const step = speed * dt;
      if (Math.abs(d) <= step) {
        c.pos = target;
        return true;
      }
      c.pos += Math.sign(d) * step;
      c.moving = true;
      return false;
    };

    const waitingAt = (j: Junction) => j.items.filter((i) => i.nextSeg === s.id);
    const oldest = (j: Junction) => waitingAt(j).reduce((m, i) => Math.max(m, i.waited), -1);

    try {
      if (c.state === 'idle') {
        const wa = oldest(ends[0]);
        const wb = oldest(ends[1]);
        if (wa >= 0 || wb >= 0) {
          c.state = 'fetch';
          c.end = wa >= wb ? 0 : 1;
        } else {
          moveTo(0.5);
          return;
        }
      }

      if (c.state === 'fetch') {
        if (!moveTo(c.end)) return;
        const j = ends[c.end];
        const take = waitingAt(j)
          .sort((x, y) => y.waited - x.waited)
          .slice(0, cap);
        if (take.length === 0) {
          c.state = 'idle';
          return;
        }
        j.items = j.items.filter((i) => !take.includes(i));
        c.load = take;
        c.state = 'carry';
        c.end = c.end === 0 ? 1 : 0;
        return;
      }

      if (c.state === 'carry') {
        if (!moveTo(c.end)) return;
        const j = ends[c.end];
        const entering = c.load.filter((i) => this.buildings.get(i.dest)?.door === j.id).length;
        const room = TUNING.junctionCap - j.items.length;
        if (c.load.length - entering > room && c.blocked < 3) {
          c.blocked += dt;
          return;
        }
        c.blocked = 0;
        const load = c.load;
        c.load = [];
        for (const item of load) this.arrive(item, j);
        c.state = waitingAt(j).length > 0 ? 'fetch' : 'idle';
      }
    } finally {
      c.phone = c.state === 'idle' || c.blocked > 0 || c.sat < TUNING.crewPhoneBelow;
    }
  }

  private tickWarmth(dt: number): void {
    interface Net {
      supply: number;
      demand: number;
      stores: Building[];
      members: Building[];
    }
    const nets = new Map<number, Net>();
    let charge = 0;
    for (const b of this.buildings.values()) {
      if (b.state !== 'active') continue;
      const root = this.compOf(b.door);
      let n = nets.get(root);
      if (!n) nets.set(root, (n = { supply: 0, demand: 0, stores: [], members: [] }));
      n.members.push(b);
      if (b.kind === 'nest') n.supply += TUNING.nestWarmth;
      if (b.kind === 'heart') {
        if (b.burn <= 0 && b.inv.ember > 0) {
          b.inv.ember--;
          b.burn = b.tier === 2 ? TUNING.heartBurnT2 : TUNING.heartBurn;
          b.pulse = 1;
        }
        b.working = b.burn > 0;
        b.wantWork = b.working;
        if (b.burn > 0) {
          const pace = 0.65 + 0.35 * (this.crewAt(b)?.sat ?? 0);
          n.supply += (b.tier === 2 ? TUNING.heartWarmthT2 : TUNING.heartWarmth) * pace;
          b.burn -= dt;
        }
      }
      if (BUILDINGS[b.kind].storeCap) {
        n.stores.push(b);
        charge += b.charge;
      }
      if (b.wantWork) n.demand += BUILDINGS[b.kind].warmth * (b.tier === 2 ? TUNING.tier2Warmth : 1);
    }

    let S = 0;
    let D = 0;
    for (const n of nets.values()) {
      S += n.supply;
      D += n.demand;
      let ratio = 1;
      if (n.supply >= n.demand) {
        let surplus = (n.supply - n.demand) * dt * 0.5;
        for (const st of n.stores) {
          const add = Math.min(surplus, TUNING.chargeCap - st.charge);
          st.charge += add;
          surplus -= add;
        }
      } else {
        let deficit = (n.demand - n.supply) * dt;
        for (const st of n.stores) {
          const take = Math.min(deficit, st.charge);
          st.charge -= take;
          deficit -= take;
        }
        if (deficit > 1e-9) ratio = Math.max(0, 1 - deficit / (n.demand * dt));
      }
      for (const b of n.members) b.warm = ratio;
    }
    this.stats.supply = S;
    this.stats.demand = D;
    this.stats.charge = charge;
  }

  private tickBuilding(b: Building, dt: number): void {
    b.pulse = Math.max(0, b.pulse - dt * 2.5);
    const def = BUILDINGS[b.kind];

    if (b.state === 'site' || b.state === 'upgrading') {
      b.wantWork = false;
      b.working = false;
      if (b.got >= b.need) {
        const time = b.state === 'site' ? TUNING.buildTime : TUNING.upgradeTime;
        b.buildProgress += dt / time;
        if (b.buildProgress >= 1) {
          if (b.state === 'upgrading') {
            b.tier = 2;
            b.state = 'active';
          } else if (needsCrew(b.kind)) b.state = 'empty';
          else {
            b.state = 'active';
            this.fillBeds(b);
            if (b.kind === 'lodging') {
              const n = this.occupantsOf(b.id);
              if (n) this.events.push({ type: 'toast', text: copy.toast.crewMovedIn(n) });
            }
          }
          b.buildProgress = 0;
          b.pulse = 1;
          this.version++;
        }
      }
      return;
    }

    if (b.state === 'empty') {
      b.wantWork = false;
      b.working = false;
      return;
    }

    const w = this.workPace(b);
    const speed = b.tier === 2 ? TUNING.tier2Speed : 1;

    switch (b.kind) {
      case 'nest':
      case 'store':
      case 'lodging':
      case 'heart':
        return;
      case 'neighbor':
        return;
      case 'spanworks': {
        const p = this.project;
        const mine = p && this.spanworksFor(p.from)?.id === b.id;
        const mat = p ? Math.min(p.pearl / TUNING.spanPearl, p.fittings / TUNING.spanFittings) : 0;
        b.wantWork = !!mine && p!.progress < mat;
        b.working = b.wantWork && w > 0;
        if (b.working) p!.progress = Math.min(mat, p!.progress + (dt * w) / TUNING.spanWork);
        return;
      }
    }

    if (def.input) {
      if (!b.busy && b.inv[def.input] > 0 && b.out < TUNING.outputCap) {
        b.inv[def.input]--;
        b.busy = true;
      }
      b.wantWork = b.busy;
      b.starved = !b.busy && b.inv[def.input] === 0 && b.out < TUNING.outputCap ? b.starved + dt : 0;
    } else {
      b.wantWork = b.out < TUNING.outputCap;
    }
    const source = def.patch ? this.nearestPatch(b, def.patch) : null;
    if (def.patch && !source) b.wantWork = false;
    b.working = b.wantWork && w > 0;
    const yieldMul = source ? patchYield(source.wealth) : 1;
    if (b.working && def.time) {
      b.progress += (dt * w * speed * yieldMul) / def.time;
      if (source) source.wealth = Math.max(PATCH_WEALTH_FLOOR, source.wealth - dt * TUNING.patchDrain);
      if (b.progress >= 1) {
        b.progress = 0;
        b.out++;
        b.busy = false;
        b.pulse = 1;
      }
    }
  }

  /** Closest matching patch in harvest range; ties go to the fatter one. */
  private nearestPatch(h: Hex, kind: PatchKind): Tile | null {
    let best: Tile | null = null;
    let bestD = Infinity;
    let bestW = -1;
    for (const p of this.patchTiles) {
      if (p.patch !== kind) continue;
      const d = distance(p, h);
      if (d > TUNING.harvestReach) continue;
      if (d < bestD || (d === bestD && p.wealth > bestW)) {
        best = p;
        bestD = d;
        bestW = p.wealth;
      }
    }
    return best;
  }

  private workPace(b: Building): number {
    const w = b.warm < 0.12 ? 0 : b.warm;
    const sat = this.crewAt(b)?.sat ?? 0;
    return w * moodPace(sat);
  }

  private startWalk(w: Worker, destDoor: number): void {
    const from =
      w.state === 'walk' && w.path[w.pathI]
        ? w.path[w.pathI]
        : w.state === 'job' && w.job
          ? (this.buildings.get(w.job)?.door ?? destDoor)
          : (this.buildings.get(w.home)?.door ?? destDoor);
    const path = this.junctionPath(from, destDoor);
    if (!path) {
      w.path = [];
      w.pathI = 0;
      w.along = 0;
      if (w.job && destDoor !== this.buildings.get(w.home)?.door) {
        w.job = null;
      }
      w.state = 'home';
      return;
    }
    if (path.length === 1) {
      w.path = path;
      w.pathI = 0;
      w.along = 0;
      this.arriveCrew(w);
      return;
    }
    w.path = path;
    w.pathI = 0;
    w.along = 0;
    w.state = 'walk';
  }

  private junctionPath(from: number, to: number): number[] | null {
    if (from === to) return [from];
    const dist = this.distTo(to);
    if (!dist.has(from)) return null;
    const path = [from];
    let cur = from;
    while (cur !== to) {
      const j = this.junctions.get(cur);
      if (!j) return null;
      let best: number | undefined;
      let bestD = Infinity;
      for (const sid of j.segs) {
        const s = this.segments.get(sid)!;
        const other = s.a === cur ? s.b : s.a;
        const d = dist.get(other);
        if (d !== undefined && d < bestD) {
          bestD = d;
          best = other;
        }
      }
      if (best === undefined) return null;
      path.push(best);
      cur = best;
      if (path.length > 80) return null;
    }
    return path;
  }

  private segmentBetween(a: number, b: number): Segment | undefined {
    const j = this.junctions.get(a);
    if (!j) return;
    for (const sid of j.segs) {
      const s = this.segments.get(sid)!;
      if ((s.a === a && s.b === b) || (s.a === b && s.b === a)) return s;
    }
  }

  private arriveCrew(w: Worker): void {
    if (w.job) {
      const job = this.buildings.get(w.job);
      if (job?.state === 'empty') {
        job.state = 'active';
        job.pulse = 1;
        w.state = 'job';
        this.version++;
        return;
      }
      w.job = null;
    }
    w.state = 'home';
    w.path = [];
  }

  private tickCrew(dt: number): void {
    const empty = [...this.buildings.values()].filter((b) => b.state === 'empty' && needsCrew(b.kind));
    empty.sort((a, b) => hireScore(a.kind) - hireScore(b.kind));
    for (const b of empty) {
      let claimed = false;
      for (const w of this.workers.values()) if (w.job === b.id) claimed = true;
      if (claimed) continue;
      const dest = this.junctions.get(b.door);
      if (!dest || dest.segs.length === 0) continue;
      const root = this.compOf(b.door);
      let hire: Worker | undefined;
      for (const w of this.workers.values()) {
        if (w.state !== 'home' || w.job) continue;
        const home = this.buildings.get(w.home);
        if (!home || this.compOf(home.door) !== root) continue;
        hire = w;
        break;
      }
      if (!hire) {
        for (const w of this.workers.values()) {
          if (!this.canPullCrew(w, root, b.kind)) continue;
          hire = w;
          break;
        }
      }
      if (!hire) continue;
      this.assignJob(hire, b);
    }

    for (const w of this.workers.values()) {
      if (w.state === 'walk') {
        this.stepWalk(w, dt);
        w.phone = w.sat < TUNING.crewPhoneBelow;
      } else if (w.state === 'job') this.tickCrewJob(w, dt);
      else this.tickCrewHome(w, dt);
    }
  }

  /** Idle at a piled-up lower-priority job? Pull them to something more important. */
  private canPullCrew(w: Worker, root: number, emptyKind: BuildingKind): boolean {
    if (w.state !== 'job' || w.job == null) return false;
    const job = this.buildings.get(w.job);
    if (!job || job.wantWork || job.working) return false;
    const def = BUILDINGS[job.kind];
    if (!def.output || job.out < TUNING.outputCap) return false;
    if (this.compOf(job.door) !== root) return false;
    return hireScore(emptyKind) < hireScore(job.kind);
  }

  private assignJob(w: Worker, dest: Building): void {
    const prev = w.job != null ? this.buildings.get(w.job) : undefined;
    if (w.state === 'job' && prev) {
      w.state = 'walk';
      w.path = [prev.door];
      w.pathI = 0;
      w.along = 0;
      if (prev !== dest && prev.state === 'active' && needsCrew(prev.kind)) {
        prev.state = 'empty';
        this.version++;
      }
    }
    w.job = dest.id;
    this.startWalk(w, dest.door);
  }

  private stepWalk(w: Worker, dt: number): void {
    if (w.pathI >= w.path.length - 1) {
      this.arriveCrew(w);
      return;
    }
    const a = w.path[w.pathI];
    const b = w.path[w.pathI + 1];
    const seg = this.segmentBetween(a, b);
    if (!seg) {
      if (w.job) this.startWalk(w, this.buildings.get(w.job)?.door ?? a);
      else this.sendHome(w);
      return;
    }
    w.along += ((TUNING.workerSpeed * moodPace(w.sat)) / Math.max(1, seg.len)) * dt;
    if (w.along >= 1) {
      w.pathI++;
      w.along = 0;
      if (w.pathI >= w.path.length - 1) this.arriveCrew(w);
    }
  }

  /** 0–1 along a segment while walking, for the renderer. */
  crewSegPos(w: Worker): { seg: Segment; t: number } | null {
    if (w.state !== 'walk' || w.pathI >= w.path.length - 1) return null;
    const a = w.path[w.pathI];
    const b = w.path[w.pathI + 1];
    const seg = this.segmentBetween(a, b);
    if (!seg) return null;
    const t = seg.a === a ? w.along : 1 - w.along;
    return { seg, t };
  }

  private tickCrewJob(w: Worker, dt: number): void {
    const b = this.buildings.get(w.job!);
    if (!b || b.state !== 'active') {
      this.sendHome(w);
      return;
    }
    const def = BUILDINGS[b.kind];
    w.sat = Math.max(0, w.sat - dt * TUNING.crewDecay * (b.working ? 1.2 : 0.45));
    const snack = !b.working || w.sat < 0.45;
    if (snack && w.sat < 0.7 && b.inv.comfort > 0) {
      b.inv.comfort--;
      w.sat = Math.min(1, w.sat + TUNING.crewScrollGain);
      b.pulse = Math.max(b.pulse, 0.45);
    } else if (def.output === 'comfort' && b.working) {
      w.sat = Math.min(1, w.sat + dt * 0.12);
    }
    w.phone = !b.working || w.sat < TUNING.crewPhoneBelow;
    b.sat = w.sat;
  }

  /** Idle crew still need Streams, but they only snack on stock above the warehouse reserve. */
  private tickCrewHome(w: Worker, dt: number): void {
    w.sat = Math.max(0, w.sat - dt * TUNING.crewDecay * 0.45);
    if (w.sat < 0.7) {
      const home = this.buildings.get(w.home);
      if (home && home.inv.comfort > TUNING.storeReserve) {
        home.inv.comfort--;
        w.sat = Math.min(1, w.sat + TUNING.crewScrollGain);
      }
    }
    w.phone = true;
  }

  private tickProject(_dt: number): void {
    const p = this.project;
    if (!p) return;
    if (!this.junctions.has(p.from)) {
      this.project = null;
      this.version++;
      return;
    }
    if (p.progress < 1 - 1e-6) return;
    const toTile = this.tile(p.to)!;
    if (toTile.occ && toTile.occ.kind !== 'junction') {
      this.project = null;
      this.events.push({ type: 'toast', text: copy.toast.spanLandingLost });
      this.version++;
      return;
    }
    if (toTile.occ?.kind !== 'junction') {
      const j: Junction = { id: this.id(), q: p.to.q, r: p.to.r, segs: [], items: [], door: null };
      this.junctions.set(j.id, j);
      toTile.occ = { kind: 'junction', id: j.id };
    }
    this.addSegment(p.path, true);
    this.project = null;
    const land = this.lands[toTile.land];
    if (!land.reached) {
      land.reached = true;
      land.timer = TUNING.neighborSpawnEvery - 4;
      this.events.push({ type: 'landReached', land: land.id });
      this.events.push({ type: 'toast', text: copy.toast.spanLive });
    }
    this.markDirty();
  }

  private tickMeters(dt: number): void {
    let bunks = 0;
    let satSum = 0;
    let processors = 0;
    let starved = 0;
    let jobs = 0;
    let staffed = 0;
    let workplaces = 0;
    let warmSum = 0;
    let idleHome = 0;
    for (const b of this.buildings.values()) {
      const def = BUILDINGS[b.kind];
      if (def.room && (b.state === 'active' || b.kind === 'nest')) bunks += def.room;
      if (needsCrew(b.kind) && (b.state === 'empty' || b.state === 'active')) {
        jobs++;
        if (b.state === 'active') staffed++;
      }
      if ((b.state === 'empty' || b.state === 'active') && def.warmth > 0) {
        if (b.kind !== 'spanworks' || b.wantWork) {
          workplaces++;
          warmSum += b.warm;
        }
      }
      if (b.state !== 'active') continue;
      if (def.input && b.kind !== 'heart' && !HARVESTERS.has(b.kind)) {
        processors++;
        if (b.starved > 8) starved++;
      }
    }
    for (const w of this.workers.values()) {
      satSum += w.sat;
      if (w.state === 'home') idleHome++;
    }
    const crewN = this.workers.size;
    this.stats.room = bunks;
    this.stats.neighbors = crewN;
    this.stats.jobs = jobs;
    this.stats.staffed = staffed;

    let longWait = 0;
    for (const j of this.junctions.values()) for (const i of j.items) if (i.waited > 6) longWait++;

    let roadN = 0;
    let idleRoads = 0;
    let roadLen = 0;
    for (const s of this.segments.values()) {
      if (s.span) continue;
      roadN++;
      roadLen += s.len;
      if (s.carrier.state === 'idle' && s.carrier.load.length === 0) idleRoads++;
    }
    const busyNetwork = processors > 0 || staffed > 0 || this.allItems().length > 0;
    const unusedRoads = busyNetwork && roadN > 0 ? idleRoads / roadN : 0;
    const meanLen = roadN ? roadLen / roadN : 0;
    const longRoads = Math.max(0, Math.min(1, (meanLen - 4) / 8));

    const { supply, demand } = this.stats;
    const powerNeed = Math.max(demand, workplaces * 0.6);
    const served = workplaces ? warmSum / workplaces : 1;
    const coverage = powerNeed > 0 ? Math.min(1, supply / powerNeed) : supply > TUNING.nestWarmth + 0.5 ? 0.7 : 1;
    let warmthRaw = Math.max(0, Math.min(1, served * coverage));
    if (powerNeed > 0 && supply / powerNeed > 2) {
      warmthRaw *= 1 - 0.2 * Math.min(1, (supply / powerNeed - 2) / 3);
    }

    const comfortRaw = crewN ? Math.min(1, satSum / crewN / TUNING.joySatFull) : jobs ? 0.35 : 1;
    const emptyJobs = jobs ? 1 - staffed / jobs : 0;
    const idleCrew = crewN ? idleHome / crewN : 0;
    const emptyBunks = bunks > 0 ? Math.max(0, (bunks - crewN) / bunks) : 0;
    const roomRaw = Math.max(0, 1 - 0.45 * emptyJobs - 0.35 * idleCrew - 0.2 * emptyBunks);

    const congestion = Math.min(1, longWait / (3 + this.junctions.size * 0.5));
    const starve = processors ? starved / processors : 0;
    const flowRaw = Math.max(0, 1 - 0.35 * congestion - 0.25 * starve - 0.25 * unusedRoads - 0.15 * longRoads);

    const k = Math.min(1, dt * 0.8);
    const m = this.meters;
    m.comfort += (comfortRaw - m.comfort) * k;
    m.warmth += (warmthRaw - m.warmth) * k;
    m.flow += (flowRaw - m.flow) * k;
    m.room += (roomRaw - m.room) * k;
    m.balance = Math.round(
      (m.comfort * TUNING.uptimeJoy +
        m.warmth * TUNING.uptimePower +
        m.flow * TUNING.uptimeFlow +
        m.room * TUNING.uptimeCapacity) *
        100,
    );

    if (this.lost) return;
    if (m.comfort * 100 < TUNING.riotJoy) {
      if (this.riotAge === 0) {
        this.events.push({ type: 'toast', text: copy.toast.riotWarning(TUNING.riotJoy) });
      }
      this.riotAge += dt;
      if (this.riotAge >= TUNING.riotGrace) {
        this.lost = true;
        this.events.push({ type: 'riot' });
      }
    } else {
      this.riotAge = Math.max(0, this.riotAge - dt * 1.5);
    }
  }
}
