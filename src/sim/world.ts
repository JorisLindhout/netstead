import { feedback, perks, messages } from '../content/en/simulation';
import { tickLogistics } from './carriers';
import { arrive, vanish, spawnItem, nearestStore, storeSpace, doorHasRoom, dispatch } from './logistics';
import { sendHome, rehome, segmentBetween, tickCrew } from './workforce';
import { newLiving } from './living';
import { tickTown, reclaim } from './growth';
import { components, distances, route, junctionPath } from './routing';
import { tickBuilding } from './production';
import { tickPower } from './power';
import { tickMeters } from './metrics';
import { copy } from '../copy';
import { BUILDINGS, type BuildingKind, type Good, GOODS, PATCH_NAMES, START_STOCK, TUNING, needsCrew } from '../defs';
import { type Hex, DOOR_DIR, add, adjacent, distance, eq, hkey, line, neighbors } from '../hex';
import { SPECIALTY, specialtyLabel, generateMap, type Land, type Tile } from './mapgen';

import type { WorldEvent } from './events';
export type { Land, Tile, WorldEvent };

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
  /** Seconds remaining while a span is fouled and the carrier waits. */
  foul: number;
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

export interface SpanProject {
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

/** Materials and lay time for a Sea Cable of the given length. */
export function spanNeeds(len: number): { copperNeed: number; hardwareNeed: number; workNeed: number } {
  const extra = Math.max(0, len - TUNING.spanBaseLen);
  return {
    copperNeed: Math.max(4, Math.round(TUNING.spanCopper + extra * TUNING.spanCopperPerHex)),
    hardwareNeed: Math.max(6, Math.round(TUNING.spanHardware + extra * TUNING.spanHardwarePerHex)),
    workNeed: Math.max(28, Math.round(TUNING.spanWork + extra * TUNING.spanWorkPerHex)),
  };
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
    if (!this.segments.has(s.id) || s.express) return feedback.regular;
    const dist = this.distTo(s.a);
    const stores = [...this.buildings.values()]
      .filter((b) => b.state === 'active' && BUILDINGS[b.kind].storeCap && dist.has(b.door))
      .sort((a, b) => dist.get(a.door)! - dist.get(b.door)!);
    if (stores.reduce((total, b) => total + b.inv.hardware, 0) < 2) return feedback.hardware;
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
      hub.inv[good] += Math.min(4, Math.max(0, storeSpace(hub)));
    }
    for (const worker of this.workers.values()) worker.sat = Math.max(0.85, worker.sat);
    this.riotAge = 0;
    this.recoveryCooldown = this.mode === 'challenge' ? 600 : this.mode === 'standard' ? 300 : 60;
    this.events.push({ type: 'toast', text: feedback.relief });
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
      return feedback.advanced;
    }
    if (!t || t.land < 0) return copy.place.needLand;
    if (!this.lands[t.land].reached) return copy.place.islandOffline;
    if (t.patch) return copy.place.patchHex(PATCH_NAMES[t.patch]);
    if (t.occ) return copy.place.hexTaken;
    for (const b of this.buildings.values()) {
      if (distance(b, h) < TUNING.buildingClearance) return copy.place.tooClose;
    }
    const doorHex = add(h, DOOR_DIR);
    const door = this.tile(doorHex);
    if (!door || door.land !== t.land || door.patch) return copy.place.needDoorLand;
    if (door.occ?.kind === 'client' || door.occ?.kind === 'building') return copy.place.needDoorLand;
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

  checkSpan(from: Hex, to: Hex): { err: string | null; path: Hex[]; code?: 'landOnIsland' | 'needShoreNode' } {
    const sj = this.junctionAt(from);
    if (!sj) return { err: copy.place.needShoreNode, code: 'needShoreNode', path: [from] };
    if (!this.isShore(from)) return { err: copy.place.notShore, path: [from] };
    if (this.project) return { err: copy.place.spanBusy, path: [from] };
    if (!this.cableYardFor(sj.id)) return { err: copy.place.needSpanworks, path: [from] };

    const st = this.tile(from)!;
    const et = this.tile(to);
    const reach = TUNING.cableReach;

    // Still over water: show a sea route toward the cursor in the accent color.
    if (!et || et.land < 0) {
      const path = this.seaPathToward(from, to, reach);
      return { err: copy.place.landOnIsland, code: 'landOnIsland', path };
    }
    if (et.land === st.land) return { err: copy.place.mustCrossSea, path: [from] };

    const landing = this.spanLanding(et.land, to);
    if (!landing) return { err: copy.place.farEndOpen, path: [from] };

    const path = this.seaRoute(from, landing, reach);
    if (!path) {
      const stretch = line(from, landing);
      if (stretch.length - 1 > reach) return { err: copy.place.spanTooFar, path: stretch };
      return { err: copy.place.spanOpenSea, path: stretch };
    }
    return { err: null, path };
  }

  /** Open shore hex on `landId`, preferring the one closest to the cursor. */
  private spanLanding(landId: number, prefer: Hex): Hex | null {
    let best: Hex | null = null;
    let bestD = Infinity;
    for (const t of this.tiles.values()) {
      if (t.land !== landId || !this.isShore(t) || t.patch) continue;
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
  private seaRoute(from: Hex, landing: Hex, reach: number): Hex[] | null {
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
        const t = this.tile(n);
        const sea = !t || t.land < 0;
        if (k === goal) {
          prev.set(k, hkey(cur.q, cur.r));
          return this.reconstructPath(prev, from, landing);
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
  private seaPathToward(from: Hex, toward: Hex, reach: number): Hex[] {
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
        const t = this.tile(n);
        if (t && t.land >= 0) continue;
        prev.set(k, hkey(cur.q, cur.r));
        dist.set(k, cd + 1);
        queue.push(n);
      }
    }
    return this.reconstructPath(prev, from, best);
  }

  private reconstructPath(prev: Map<number, number | null>, from: Hex, to: Hex): Hex[] {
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

  commissionSpan(from: Hex, to: Hex): string | null {
    const { err, path } = this.checkSpan(from, to);
    if (err) return err;
    const needs = spanNeeds(path.length - 1);
    this.project = {
      from: this.junctionAt(from)!.id,
      to: path[path.length - 1],
      path,
      copper: 0,
      hardware: 0,
      progress: 0,
      ...needs,
    };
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
    return BUILDINGS[b.kind].upgradable === true && b.tier < 3 && b.state === 'active';
  }

  upgrade(b: Building): string | null {
    if (!this.canUpgrade(b)) return copy.place.cantUpgrade;
    const cost = TUNING.tiers[b.tier].upgradeCost;
    // A Hardware Factory cannot produce its own missing materials while shut down.
    // Reserve them now, dispatching real cargo from connected stores.
    const local = b.kind === 'workshop' ? Math.min(cost, b.out) : 0;
    const stores: Building[] = [];
    const available = (s: Building) =>
      Math.min(s.inv.hardware, TUNING.junctionCap - this.junctions.get(s.door)!.items.length);
    if (b.kind === 'workshop') {
      const dist = this.distTo(b.door);
      for (const s of this.buildings.values()) {
        if (
          s.state === 'active' &&
          BUILDINGS[s.kind].storeCap &&
          s.inv.hardware > 0 &&
          dist.has(s.door) &&
          doorHasRoom(this, s)
        )
          stores.push(s);
      }
      stores.sort((a, b) => dist.get(a.door)! - dist.get(b.door)!);
      if (local + stores.reduce((n, s) => n + available(s), 0) < cost) return messages.upgrade(cost);
    }
    b.state = 'upgrading';
    b.need = cost;
    b.out -= local;
    b.got = local;
    for (const s of stores) {
      while (available(s) > 0 && b.got + b.incoming.hardware < cost) {
        s.inv.hardware--;
        spawnItem(this, s, 'hardware', b);
      }
    }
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
    if (t.occ.kind === 'client') return reclaim(this, t);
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

  id(): number {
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
      if (dropAt) arrive(this, item, dropAt);
      else vanish(this, item);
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
        if (other) arrive(this, item, other);
        else vanish(this, item);
      }
    }
    for (const item of j.items) vanish(this, item);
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

  support(kind: BuildingKind, door: number): Building | undefined {
    for (const b of this.buildings.values()) {
      if (b.kind === kind && b.state === 'active' && b.working && this.compOf(b.door) === this.compOf(door)) return b;
    }
  }

  private removeBuilding(b: Building): void {
    const recycler = this.support('recycler', b.door);
    if (recycler && recycler !== b) {
      const cache = nearestStore(this, b.door);
      const refund = Math.floor((b.state === 'site' ? b.got : BUILDINGS[b.kind].cost) / 2);
      if (cache && refund) {
        const n = Math.min(refund, storeSpace(cache));
        for (let i = 0; i < n; ++i) spawnItem(this, recycler, 'hardware', cache);
        this.events.push({ type: 'toast', text: messages.recycled(n) });
      }
    }
    this.buildings.delete(b.id);
    for (const w of this.workers.values()) {
      if (w.job === b.id) sendHome(this, w);
      if (w.home === b.id) {
        const job = w.job && this.buildings.get(w.job);
        if (job && job.state === 'active') job.state = 'empty';
        rehome(this, w);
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
        land.specialty === SPECIALTY.geothermal
          ? perks.geothermal
          : land.specialty === SPECIALTY.content
            ? perks.content
            : land.specialty === SPECIALTY.solar
              ? perks.solar
              : specialtyLabel(land.specialty);
      this.events.push({ type: 'toast', text: messages.online(land.name, perk) });
    }
    this.markDirty();
  }
}
