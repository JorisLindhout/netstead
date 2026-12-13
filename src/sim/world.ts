import { components, distances, route, junctionPath } from './routing';
import { tickBuilding } from './production';
import { tickPower } from './power';
import { tickMeters } from './metrics';
import { copy } from '../copy';
import {
  BUILDINGS,
  type BuildingKind,
  type Good,
  GOODS,
  PATCH_NAMES,
  START_STOCK,
  TUNING,
  moodPace,
  needsCrew,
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
  express: boolean;
  priority: Good | null;
  id: number;
  a: number;
  b: number;
  path: Hex[];
  len: number;
  span: boolean;
  carrier: Carrier;
}

export interface Building {
  cached: Good | null;
  priority: boolean;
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
  copper: number;
  hardware: number;
  progress: number;
}

export interface Meters {
  joy: number;
  power: number;
  flow: number;
  capacity: number;
  uptime: number;
}

export type WorldEvent = { type: 'toast'; text: string } | { type: 'landReached'; land: number } | { type: 'riot' };

function emptyGoods(): Record<Good, number> {
  return Object.fromEntries(GOODS.map((g) => [g, 0])) as Record<Good, number>;
}

function nextCargo(current: Good | null): Good | null {
  const goods: Good[] = ['streams', 'battery', 'hardware', 'copper', 'charge', 'silica', 'fiber', 'bits', 'content'];
  return goods[current ? goods.indexOf(current) + 1 : 0] ?? null;
}

function hireScore(kind: BuildingKind): number {
  switch (kind) {
    case 'powerStation':
      return 0;
    case 'solarPanel':
    case 'batteryWorks':
    case 'sifter':
    case 'glassworks':
    case 'workshop':
    case 'diver':
      return 1;
    case 'streamer':
    case 'editor':
    case 'recorder':
      return 2;
    case 'cableYard':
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
  produced = emptyGoods();
  time = 0;
  /** Bumped on every structural change so views can resync static meshes. */
  version = 0;
  meters: Meters = { joy: 1, power: 1, flow: 1, capacity: 1, uptime: 100 };
  workers = new Map<number, Worker>();
  stats = { supply: 0, demand: 0, capacity: 0, neighbors: 0, jobs: 0, staffed: 0, charge: 0 };
  events: WorldEvent[] = [];
  /** Seconds Joy has been under the riot line. */
  riotAge = 0;
  lost = false;
  mode: 'standard' | 'cozy' | 'challenge' = 'standard';
  recoveryCooldown = 0;

  get riotGrace(): number {
    return this.mode === 'cozy' ? Infinity : this.mode === 'challenge' ? TUNING.riotGrace : 90;
  }

  /** Upgrades consume Hardware already banked on this connected network. */
  upgradeLink(s: Segment): string | null {
    if (!this.segments.has(s.id) || s.express) return 'Select a regular Link.';
    const dist = this.distTo(s.a);
    const stores = [...this.buildings.values()]
      .filter((b) => b.state === 'active' && BUILDINGS[b.kind].storeCap && dist.has(b.door))
      .sort((a, b) => dist.get(a.door)! - dist.get(b.door)!);
    if (stores.reduce((total, b) => total + b.inv.hardware, 0) < 2)
      return 'Bank 2 Hardware in a connected Hub or Cache.';
    let cost = 2;
    for (const b of stores) {
      const take = Math.min(cost, b.inv.hardware);
      b.inv.hardware -= take;
      cost -= take;
      if (!cost) break;
    }
    s.express = true;
    this.markDirty();
    return null;
  }

  cycleCargo(s: Segment): void {
    s.priority = nextCargo(s.priority);
  }

  cycleCache(b: Building): void {
    if (b.kind === 'cache') b.cached = nextCargo(b.cached);
  }

  prioritize(b: Building): void {
    b.priority = !b.priority;
  }

  recover(): boolean {
    if (this.lost || this.recoveryCooldown > 0) return false;
    const hub = [...this.buildings.values()].find((b) => b.kind === 'hub')!;
    hub.charge = TUNING.chargeCap;
    for (const good of ['hardware', 'battery', 'streams'] as const) {
      hub.inv[good] += Math.min(4, Math.max(0, this.storeSpace(hub)));
    }
    for (const worker of this.workers.values()) worker.sat = Math.max(0.85, worker.sat);
    this.riotAge = 0;
    this.recoveryCooldown = this.mode === 'challenge' ? 600 : this.mode === 'standard' ? 300 : 60;
    this.events.push({ type: 'toast', text: 'Relief arrived. The crew rested and the Hub recharged.' });
    return true;
  }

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

    const hub = this.makeBuilding('hub', map.hub);
    hub.state = 'active';
    hub.charge = TUNING.chargeCap;
    for (const [g, n] of Object.entries(START_STOCK)) hub.inv[g as Good] = n;

    this.fillBeds(hub);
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
    if (def.advanced && !this.lands.some((l) => l.id !== 0 && l.reached)) {
      return 'Connect another island to unlock advanced buildings.';
    }
    if (!t || t.land < 0) return copy.place.needLand;
    if (!this.lands[t.land].reached) return copy.place.islandOffline;
    if (t.patch) return copy.place.patchHex(PATCH_NAMES[t.patch]);
    if (t.occ) return copy.place.hexTaken;
    const doorHex = add(h, DOOR_DIR);
    const door = this.tile(doorHex);
    if (!door || door.land !== t.land || door.patch) return copy.place.needDoorLand;
    if (door.occ?.kind === 'building') return copy.place.needDoorLand;
    if (door.occ?.kind === 'junction' && this.junctions.get(door.occ.id)?.door != null) return copy.place.doorTaken;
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
    const reach = TUNING.cableReach * (this.support('satellite', sj.id) ? 2 : 1);
    if (path.length - 1 > reach) return { err: 'Sea Cable limit is ' + reach + ' hexes.', path };
    for (let i = 1; i < path.length - 1; i++)
      if ((this.tile(path[i])?.land ?? -1) >= 0) return { err: copy.place.spanOpenSea, path };
    if (et.patch || (et.occ && et.occ.kind !== 'junction')) return { err: copy.place.farEndOpen, path };
    if (this.project) return { err: copy.place.spanBusy, path };
    if (!this.cableYardFor(sj.id)) return { err: copy.place.needSpanworks, path };
    return { err: null, path };
  }

  commissionSpan(from: Hex, to: Hex): string | null {
    const { err, path } = this.checkSpan(from, to);
    if (err) return err;
    this.project = { from: this.junctionAt(from)!.id, to, path, copper: 0, hardware: 0, progress: 0 };
    this.version++;
    return null;
  }

  cableYardFor(junctionId: number): Building | undefined {
    const root = this.compOf(junctionId);
    for (const b of this.buildings.values())
      if (b.kind === 'cableYard' && (b.state === 'active' || b.state === 'empty') && this.compOf(b.door) === root)
        return b;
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

  clearLink(id: number): string | null {
    const link = this.segments.get(id);
    if (!link || link.span) return copy.place.nothingToClear;
    this.removeSegment(link);
    return null;
  }

  demolishAt(h: Hex): string | null {
    const t = this.tile(h);
    if (!t?.occ) return copy.place.nothingToClear;
    if (t.occ.kind === 'building') {
      const b = this.buildings.get(t.occ.id)!;
      if (b.kind === 'hub') return copy.place.hubStays(BUILDINGS[b.kind].name);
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
      if (b && b.kind === 'hub') return copy.place.hubDoor(BUILDINGS[b.kind].name);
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
      cached: null,
      priority: false,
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
    for (const path of [first, second]) {
      const child = this.addSegment(path, false);
      child.express = seg.express;
      child.priority = seg.priority;
    }
    for (const item of load) this.arrive(item, j);
    this.markDirty();
    return j;
  }

  private addSegment(path: Hex[], span: boolean): Segment {
    const a = this.junctionAt(path[0])!;
    const b = this.junctionAt(path[path.length - 1])!;
    const s: Segment = {
      express: false,
      priority: null,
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

  private support(kind: BuildingKind, door: number): Building | undefined {
    for (const b of this.buildings.values()) {
      if (b.kind === kind && b.state === 'active' && b.working && this.compOf(b.door) === this.compOf(door)) return b;
    }
  }

  private removeBuilding(b: Building): void {
    const recycler = this.support('recycler', b.door);
    if (recycler && recycler !== b) {
      const cache = this.nearestStore(b.door);
      const refund = Math.floor((b.state === 'site' ? b.got : BUILDINGS[b.kind].cost) / 2);
      if (cache && refund) {
        const n = Math.min(refund, this.storeSpace(cache));
        for (let i = 0; i < n; ++i) this.spawnItem(recycler, 'hardware', cache);
        this.events.push({ type: 'toast', text: 'Recycled ' + n + ' Hardware.' });
      }
    }
    this.buildings.delete(b.id);
    for (const w of this.workers.values()) {
      if (w.job === b.id) this.sendHome(w);
      if (w.home === b.id) {
        const job = w.job && this.buildings.get(w.job);
        if (job && job.state === 'active') job.state = 'empty';
        this.rehome(w);
      }
    }
    const t = this.tile(b);
    if (t?.occ?.kind === 'building' && t.occ.id === b.id) t.occ = null;
    const door = this.junctions.get(b.door);
    if (door && door.door === b.id) door.door = null;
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
    return b.state === 'active' ? (BUILDINGS[b.kind].capacity ?? 0) : 0;
  }

  occupantsOf(homeId: number): number {
    let n = 0;
    for (const w of this.workers.values()) if (w.home === homeId) n++;
    return n;
  }

  fillBeds(home: Building): void {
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
    this.comp = components(this);
  }

  distTo(target: number): Map<number, number> {
    const cached = this.distCache.get(target);
    if (cached) return cached;
    const dist = distances(this, target);
    this.distCache.set(target, dist);
    return dist;
  }

  private arrive(item: Item, j: Junction): void {
    const b = this.buildings.get(item.dest);
    if (b && b.door === j.id) {
      this.deliver(b, item);
      return;
    }
    item.waited = 0;
    j.items.push(item);
    route(this, item, j);
  }

  private deliver(b: Building, item: Item): void {
    const g = item.good;
    b.incoming[g] = Math.max(0, b.incoming[g] - 1);
    b.pulse = Math.max(b.pulse, 0.5);
    if (b.state !== 'active') {
      if (g === 'hardware') b.got++;
      else b.inv[g]++;
      return;
    }
    if (b.kind === 'cableYard' && this.project && (g === 'copper' || g === 'hardware')) {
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
      return good === 'hardware' ? b.need - b.got - b.incoming.hardware : 0;
    }
    if (b.kind === 'cableYard') {
      const p = this.project;
      if (p && this.cableYardFor(p.from)?.id === b.id) {
        if (good === 'copper') return TUNING.spanCopper - p.copper - b.incoming.copper;
        if (good === 'hardware') return TUNING.spanHardware - p.hardware - b.incoming.hardware;
      }
    }
    if (b.kind === 'cache' && b.cached === good) {
      return Math.min(this.storeSpace(b), 12 - b.inv[good] - b.incoming[good]);
    }
    if (needsCrew(b.kind) && good === 'streams') {
      const queued = b.inv.streams + b.incoming.streams;
      if (queued >= TUNING.crewScrollCap) return 0;
      const sat = this.crewAt(b)?.sat ?? 1;
      if (sat > 0.75) return 0;
      return TUNING.crewScrollCap - queued;
    }
    if (b.kind === 'hotspot' && good === 'streams' && this.occupantsOf(b.id)) {
      const hungry = [...this.workers.values()].some((w) => w.home === b.id && w.state === 'home' && w.sat < 0.65);
      return hungry ? 1 - b.inv.streams - b.incoming.streams : 0;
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
      // Refill selected Caches from producers and Hub surpluses only.
      // Two Caches requesting the same cargo must never trade in a loop.
      if (target.kind === 'cache' && (b.kind === 'cache' || (b.kind === 'hub' && b.inv[good] <= TUNING.storeReserve)))
        continue;
      const def = BUILDINGS[b.kind];
      const has = def.storeCap ? b.inv[good] > 0 : def.output === good && b.out > 0;
      if (!has) continue;
      const d = dist.get(b.door);
      if (d === undefined || !this.doorHasRoom(b)) continue;
      const cost = d + (def.storeCap && b.cached !== good ? 2 : 0);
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
    list.push(...list.splice(0, offset));
    list.sort(
      (a, b) =>
        Number(b.priority) - Number(a.priority) ||
        Number(a.kind === 'cache') - Number(b.kind === 'cache') ||
        a.sat - b.sat,
    );
    for (const b of list) {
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
      const cache = this.nearestStore(b.door, (s) => s.inv[good] + s.incoming[good] < TUNING.storeReserve);
      if (!cache) continue;
      b.out--;
      this.spawnItem(b, def.output, cache);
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
        const cache = this.nearestStore(j.id);
        if (cache) {
          item.dest = cache.id;
          cache.incoming[item.good]++;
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
    if (this.lost) return;
    this.time += dt;
    this.recoveryCooldown = Math.max(0, this.recoveryCooldown - dt);
    this.distAge += dt;
    if (this.distAge > 2) {
      this.distAge = 0;
      this.distCache.clear();
    }

    this.rerouteAge += dt;
    if (this.rerouteAge > 1.5 || this.routedVersion !== this.version) {
      this.rerouteAge = 0;
      this.routedVersion = this.version;
      for (const j of this.junctions.values()) for (const item of j.items) route(this, item, j);
    }

    for (const j of this.junctions.values()) for (const item of j.items) item.waited += dt;

    this.dispatchAge += dt;
    if (this.dispatchAge > 0.4) {
      this.dispatchAge = 0;
      this.dispatch();
    }

    this.tickLogistics(dt);
    tickPower(this, dt);
    for (const b of this.buildings.values()) tickBuilding(this, b, dt);
    this.tickCrew(dt);
    this.tickProject(dt);
    tickMeters(this, dt);
  }

  // All carriers in a component share its crew mood and lab boost.
  private tickLogistics(dt: number): void {
    const moods = new Map<number, { total: number; n: number }>();
    const boosted = new Set<number>();
    for (const b of this.buildings.values()) {
      if (b.kind === 'lab' && b.working) boosted.add(this.compOf(b.door));
    }
    for (const w of this.workers.values()) {
      const home = this.buildings.get(w.home);
      if (!home) continue;
      const root = this.compOf(home.door);
      let mood = moods.get(root);
      if (!mood) moods.set(root, (mood = { total: 0, n: 0 }));
      mood.total += w.sat;
      mood.n++;
    }
    for (const s of this.segments.values()) {
      const root = this.compOf(s.a);
      const mood = moods.get(root);
      this.tickCarrier(s, dt, mood ? mood.total / mood.n : this.meters.joy, boosted.has(root));
    }
  }

  private tickCarrier(s: Segment, dt: number, mood: number, boosted: boolean): void {
    const c = s.carrier;
    c.sat += (mood - c.sat) * Math.min(1, dt * 1.2);
    if (c.load.some((i) => i.good === 'streams')) c.sat = Math.min(1, c.sat + dt * 0.12);
    const speed =
      (TUNING.carrierSpeed * (s.express ? 2 : 1) * moodPace(c.sat) * (s.span ? TUNING.spanSpeedMult : 1)) /
      Math.max(1, s.len);
    const cap = (s.span ? TUNING.spanLoad : boosted ? 2 : 1) + (s.express ? 1 : 0);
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
    // A bounded head start prevents a priority stream from starving older cargo.
    const rank = (i: Item) => i.waited + (i.good === s.priority ? 12 : 0);
    const oldest = (j: Junction) => waitingAt(j).reduce((m, i) => Math.max(m, rank(i)), -1);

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
          .sort((x, y) => rank(y) - rank(x))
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
        const capacity = TUNING.junctionCap - j.items.length;
        if (c.load.length - entering > capacity && c.blocked < 3) {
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

  junctionPath(from: number, to: number) {
    return junctionPath(this, from, to);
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
    empty.sort((a, b) => Number(b.priority) - Number(a.priority) || hireScore(a.kind) - hireScore(b.kind));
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

  private get crewDecay(): number {
    return TUNING.crewDecay * (this.mode === 'cozy' ? 0.5 : this.mode === 'challenge' ? 1.65 : 1);
  }

  private tickCrewJob(w: Worker, dt: number): void {
    const b = this.buildings.get(w.job!);
    if (b?.state === 'upgrading') return;
    if (!b || b.state !== 'active') {
      this.sendHome(w);
      return;
    }
    const def = BUILDINGS[b.kind];
    w.sat = Math.max(0, w.sat - dt * this.crewDecay * (b.working ? 1.2 : 0.45));
    const snack = !b.working || w.sat < 0.45;
    if (snack && w.sat < 0.7 && b.inv.streams > 0) {
      b.inv.streams--;
      w.sat = Math.min(1, w.sat + TUNING.crewScrollGain);
      b.pulse = Math.max(b.pulse, 0.45);
    } else if (def.output === 'streams' && b.working) {
      w.sat = Math.min(1, w.sat + dt * 0.12);
    }
    w.phone = !b.working || w.sat < TUNING.crewPhoneBelow;
    b.sat = w.sat;
  }

  /** Idle crew collect Streams from their nearest home. */
  private tickCrewHome(w: Worker, dt: number): void {
    w.sat = Math.max(0, w.sat - dt * this.crewDecay * 0.45);
    if (w.sat < 0.7) {
      const home = this.buildings.get(w.home);
      if (home && home.inv.streams > 0) {
        home.inv.streams--;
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
      const perk =
        land.specialty === 'Geothermal'
          ? '50% more Power from stations'
          : land.specialty === 'Content'
            ? '50% faster Content chain'
            : land.specialty === 'Solar'
              ? '50% faster Solar Panels'
              : land.specialty;
      this.events.push({ type: 'toast', text: land.name + ' online · ' + perk });
    }
    this.markDirty();
  }
}
