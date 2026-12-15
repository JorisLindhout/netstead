import type { GameMessage } from './messages';
import { LOGISTICS } from '../config/logistics';
import { clearLink, demolishAt, removeSegment } from './demolition';
import { checkSpan, commissionSpan } from './seaRoutes';
import { DIFFICULTY } from '../config/difficulty';
import { startUpgrade } from './construction';
import * as placement from './placement';
import { tickLogistics } from './carriers';
import { arrive, storeSpace, dispatch } from './logistics';
import { segmentBetween, tickCrew } from './workforce';
import { newLiving } from './living';
import { tickTown } from './growth';
import { components, distances, route, junctionPath } from './routing';
import { tickBuilding } from './production';
import { tickPower } from './power';
import { tickMeters } from './metrics';
import { BUILDINGS, type BuildingKind, type Good, GOODS, START_STOCK, TUNING, needsCrew } from '../defs';
import { type Hex, DOOR_DIR, add, eq, hkey, neighbors } from '../hex';
import { generateMap, type Land, type Tile } from './mapgen';

import type { WorldEvent } from './events';
export type { Tile };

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

interface Carrier {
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
  /** Seconds remaining while a span is fouled and the carrier waits. */
  foul: number;
  /** Sustained digital utilization toward fiber grade. */
  digitalWear: number;
  /** Sustained cargo use toward road surface grade. */
  roadWear: number;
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
  tier: 1 | 2 | 3;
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

interface SpanProject {
  from: number;
  to: Hex;
  path: Hex[];
  copper: number;
  hardware: number;
  progress: number;
  copperNeed: number;
  hardwareNeed: number;
  workNeed: number;
}

export interface Meters {
  joy: number;
  power: number;
  flow: number;
  capacity: number;
  uptime: number;
}

function emptyGoods(): Record<Good, number> {
  return Object.fromEntries(GOODS.map((g) => [g, 0])) as Record<Good, number>;
}

function nextCargo(current: Good | null): Good | null {
  const goods: Good[] = ['streams', 'battery', 'hardware', 'copper', 'charge', 'silica', 'fiber', 'bits', 'content'];
  return goods[current ? goods.indexOf(current) + 1 : 0] ?? null;
}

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
  living = newLiving();
  /** Bumped on every structural change so views can resync static meshes. */
  version = 0;
  /** Bumped when organic Link grades change; does not invalidate routing. */
  wearVersion = 0;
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
    return this.mode === 'cozy' ? Infinity : this.mode === 'challenge' ? TUNING.riotGrace : TUNING.standardRiotGrace;
  }

  /** Upgrades consume Hardware already banked on this connected network. */
  upgradeLink(s: Segment): GameMessage | null {
    if (!this.segments.has(s.id) || s.express) return 'regular';
    const dist = this.distTo(s.a);
    const stores = [...this.buildings.values()]
      .filter((b) => b.state === 'active' && BUILDINGS[b.kind].storeCap && dist.has(b.door))
      .sort((a, b) => dist.get(a.door)! - dist.get(b.door)!);
    if (stores.reduce((total, b) => total + b.inv.hardware, 0) < TUNING.expressHardware) return 'hardware';
    let cost: number = TUNING.expressHardware;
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
      hub.inv[good] += Math.min(TUNING.reliefUnits, Math.max(0, storeSpace(hub)));
    }
    for (const worker of this.workers.values()) worker.sat = Math.max(TUNING.reliefMorale, worker.sat);
    this.riotAge = 0;
    this.recoveryCooldown = DIFFICULTY[this.mode].recoveryCooldown;
    this.events.push({ type: 'toast', message: 'relief' });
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

  /** How a path being drawn may use this hex: walk through it, end on it, or not at all. */
  pathStep(h: Hex): 'open' | 'end' | 'blocked' {
    const t = this.tile(h);
    if (!t || t.land < 0 || t.height > 0 || !this.lands[t.land].reached) return 'blocked';
    if (t.occ?.kind === 'junction') return 'end';
    if (t.occ?.kind === 'road') return this.segments.get(t.occ.id)?.span ? 'blocked' : 'end';
    return t.occ || t.patch ? 'blocked' : 'open';
  }

  /** Drop exhausted resource outcrops from the harvest index. */
  clearExhaustedPatch(tile: Tile): void {
    if (tile.wealth > 0 || !tile.patch) return;
    tile.patch = null;
    tile.wealth = 0;
    const i = this.patchTiles.indexOf(tile);
    if (i >= 0) this.patchTiles.splice(i, 1);
    this.version++;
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

  canPlace(kind: BuildingKind, h: Hex): GameMessage | null {
    return placement.canPlace(this, kind, h);
  }

  placeBuilding(kind: BuildingKind, h: Hex): GameMessage | null {
    const err = this.canPlace(kind, h);
    if (err) return err;
    const b = this.makeBuilding(kind, h);
    b.need = BUILDINGS[kind].cost;
    if (b.need === 0) b.state = 'active';
    return null;
  }

  canJunction(h: Hex): GameMessage | null {
    return placement.canJunction(this, h);
  }

  placeJunction(h: Hex): GameMessage | null {
    const err = this.canJunction(h);
    if (err) return err;
    this.ensureJunction(h);
    return null;
  }

  /** Validates a drawn path. Interior hexes must be open; ends may be junctions, paths, or open land. */
  checkPath(path: Hex[]): GameMessage | null {
    return placement.checkPath(this, path);
  }

  buildPath(path: Hex[]): GameMessage | null {
    const err = this.checkPath(path);
    if (err) return err;
    this.ensureJunction(path[0]);
    this.ensureJunction(path[path.length - 1]);
    this.addSegment(path, false);
    return null;
  }

  checkSpan(from: Hex, to: Hex) {
    return checkSpan(this, from, to);
  }

  commissionSpan(from: Hex, to: Hex): GameMessage | null {
    return commissionSpan(this, from, to);
  }

  cableYardFor(junctionId: number): Building | undefined {
    const root = this.compOf(junctionId);
    for (const b of this.buildings.values())
      if (b.kind === 'cableYard' && (b.state === 'active' || b.state === 'empty') && this.compOf(b.door) === root)
        return b;
    return undefined;
  }

  canUpgrade(b: Building): boolean {
    return BUILDINGS[b.kind].upgradable === true && b.tier < 3 && b.state === 'active';
  }

  upgrade(b: Building): GameMessage | null {
    return startUpgrade(this, b);
  }

  clearLink(id: number): GameMessage | null {
    return clearLink(this, id);
  }

  demolishAt(h: Hex): GameMessage | null {
    return demolishAt(this, h);
  }

  demolishBuilding(b: Building): GameMessage | null {
    return this.demolishAt(b);
  }

  // -------------------------------------------------------- graph editing

  id(): number {
    return this.nextId++;
  }

  /** Invalidate connectivity and cached distances after a graph mutation. */
  markDirty(): void {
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
    removeSegment(this, seg);
    const j: Junction = { id: this.id(), q: h.q, r: h.r, segs: [], items: [], door: null };
    this.junctions.set(j.id, j);
    this.tile(h)!.occ = { kind: 'junction', id: j.id };
    for (const path of [first, second]) {
      const child = this.addSegment(path, false);
      child.express = seg.express;
      child.priority = seg.priority;
      child.digitalWear = seg.digitalWear;
      child.roadWear = seg.roadWear;
    }
    for (const item of load) arrive(this, item, j);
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
      foul: 0,
      digitalWear: 0,
      roadWear: 0,
      carrier: { pos: 0.5, state: 'idle', end: 0, load: [], blocked: 0, moving: false, sat: 1, phone: true },
    };
    if (!span) for (let i = 1; i < path.length - 1; i++) this.tile(path[i])!.occ = { kind: 'road', id: s.id };
    a.segs.push(s.id);
    b.segs.push(s.id);
    this.segments.set(s.id, s);
    this.markDirty();
    return s;
  }

  support(kind: BuildingKind, door: number): Building | undefined {
    for (const b of this.buildings.values()) {
      if (b.kind === kind && b.state === 'active' && b.working && this.compOf(b.door) === this.compOf(door)) return b;
    }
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

  bedsOf(b: Building): number {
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

  // ----------------------------------------------------------------- tick

  tick(dt: number): void {
    if (this.lost) return;
    this.time += dt;
    this.recoveryCooldown = Math.max(0, this.recoveryCooldown - dt);
    this.distAge += dt;
    if (this.distAge > LOGISTICS.distanceCacheSeconds) {
      this.distAge = 0;
      this.distCache.clear();
    }

    this.rerouteAge += dt;
    if (this.rerouteAge > LOGISTICS.rerouteSeconds || this.routedVersion !== this.version) {
      this.rerouteAge = 0;
      this.routedVersion = this.version;
      for (const j of this.junctions.values()) for (const item of j.items) route(this, item, j);
    }

    for (const j of this.junctions.values()) for (const item of j.items) item.waited += dt;

    this.dispatchAge += dt;
    if (this.dispatchAge > LOGISTICS.dispatchSeconds) {
      this.dispatchAge = 0;
      dispatch(this);
    }

    tickLogistics(this, dt);
    tickPower(this, dt);
    for (const b of this.buildings.values()) tickBuilding(this, b, dt);
    tickCrew(this, dt);
    this.tickProject(dt);
    tickMeters(this, dt);
    if (!this.lost) tickTown(this, dt);
  }

  junctionPath(from: number, to: number) {
    return junctionPath(this, from, to);
  }

  /** 0–1 along a segment while walking, for the renderer. */
  crewSegPos(w: Worker): { seg: Segment; t: number } | null {
    if (w.state !== 'walk' || w.pathI >= w.path.length - 1) return null;
    const a = w.path[w.pathI];
    const b = w.path[w.pathI + 1];
    const seg = segmentBetween(this, a, b);
    if (!seg) return null;
    const t = seg.a === a ? w.along : 1 - w.along;
    return { seg, t };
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
      this.events.push({ type: 'toast', message: 'spanLandingLost' });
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
      land.timer = TUNING.neighborSpawnEvery - TUNING.firstNeighborDelay;
      this.events.push({ type: 'landReached', land: land.id });
      this.events.push({ type: 'toast', message: { id: 'online', land: land.id } });
    }
    this.markDirty();
  }
}
