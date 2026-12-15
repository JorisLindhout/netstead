import { GROWTH } from '../config/clients';
import { SCENE_PALETTES } from '../design/pigments';
import { MOTION, ILLUMINATION } from '../design/scene';
import * as THREE from 'three';
import { BUILDINGS, TUNING } from '../defs';
import { toWorld, type Hex } from '../hex';
import type { Segment, World } from '../sim/world';
import { suitability } from '../sim/growth';

const pigment = SCENE_PALETTES.network;

export type Overlay =
  | 'none'
  | 'power'
  | 'traffic'
  | 'joy'
  | 'supply'
  | 'coverage'
  | 'development'
  | 'service'
  | 'resilience'
  | 'maintenance'
  | 'weather'
  | 'bandwidth';

const good = pigment.good;
const warn = pigment.warn;
const highlight = pigment.highlight;
const idle = pigment.idle;
// One tapered, colored strip per active fiber. Local +X points downstream.
export function signalGeometry() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-0.32, 0, 0, 0, 0, -0.049, 0, 0, 0.049, 0.082, 0, 0], 3),
  );
  geo.setAttribute(
    'color',
    new THREE.Float32BufferAttribute(
      [...ILLUMINATION.pulseTail, ...ILLUMINATION.pulseBody, ...ILLUMINATION.pulseBody, ...ILLUMINATION.pulseHead],
      3,
    ),
  );
  geo.setIndex([0, 2, 1, 1, 2, 3]);
  return geo;
}

function status(level: number): number {
  return level < 0.5 ? warn : level < 0.85 ? highlight : good;
}

/** Build a supply map once per refresh, using the simulation's own routing graph. */
function suppliers(world: World, selected: number | null, cargo: number | null) {
  const doors = new Set<number>();
  const segments = new Set<number>();
  const link = (from: number, to: number) => {
    const path = world.junctionPath(from, to);
    if (!path) return;
    for (const door of path) doors.add(door);
    for (let i = 1; i < path.length; i++) {
      const j = world.junctions.get(path[i])!;
      for (const id of j.segs) {
        const s = world.segments.get(id)!;
        if (s.a === path[i - 1] || s.b === path[i - 1]) segments.add(id);
      }
    }
  };
  if (cargo === null)
    for (const dest of world.buildings.values()) {
      const input = dest.state === 'site' || dest.state === 'upgrading' ? 'hardware' : BUILDINGS[dest.kind].input;
      if (!input) continue;
      for (const source of world.buildings.values()) {
        if (selected != null && selected !== source.id && selected !== dest.id) continue;
        const def = BUILDINGS[source.kind];
        if (def.output === input || (def.storeCap && source.inv[input])) link(source.door, dest.door);
      }
    }
  for (const { item, where } of world.allItems()) {
    if (cargo !== null && cargo !== item.id) continue;
    const dest = world.buildings.get(item.dest);
    if (!dest || (selected != null && selected !== dest.id)) continue;
    if ('carrier' in where) {
      segments.add(where.id);
      link(where.carrier.end === 1 ? where.b : where.a, dest.door);
    } else {
      // Respect the dispatched next hop, which may reflect a recent reroute.
      const next = world.segments.get(item.nextSeg);
      if (!next) link(where.id, dest.door);
      else {
        doors.add(where.id);
        segments.add(next.id);
        link(next.a === where.id ? next.b : next.a, dest.door);
      }
    }
  }
  return { doors, segments };
}

/** One draw call per overlay, one for all animated link pulses. */
export class Network {
  private layer: THREE.InstancedMesh;
  private pulses: THREE.InstancedMesh;
  private pose = new THREE.Object3D();
  private color = new THREE.Color();
  private lastKey = '';
  private lastTime = -1;
  constructor(scene: THREE.Scene, capacity: number) {
    this.layer = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(1, 1, 1, 20),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.84, depthWrite: true, depthFunc: THREE.LessDepth }),
      capacity * 3,
    );
    this.pulses = new THREE.InstancedMesh(
      signalGeometry(),
      new THREE.MeshBasicMaterial({ vertexColors: true }),
      capacity * 3,
    );
    for (const mesh of [this.layer, this.pulses]) {
      mesh.count = 0;
      mesh.renderOrder = 2;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(mesh);
    }
  }

  private stamp(color: number, x: number, z: number, y: number, rx: number, rz: number, angle = 0) {
    this.pose.position.set(x, y, z);
    this.pose.rotation.y = angle;
    this.pose.scale.set(rx, 0.024, rz);
    this.pose.updateMatrix();
    this.layer.setMatrixAt(this.layer.count, this.pose.matrix);
    this.layer.setColorAt(this.layer.count++, this.color.setHex(color));
  }

  private mark(h: Hex, color: number, size = 0.88, y = 0.09) {
    const { x, z } = toWorld(h);
    this.stamp(color, x, z, y, size, size);
  }

  private stroke(a: Hex, b: Hex, color: number, width: number, y: number) {
    const p = toWorld(a),
      q = toWorld(b);
    const dx = q.x - p.x,
      dz = q.z - p.z;
    this.stamp(color, (p.x + q.x) / 2, (p.z + q.z) / 2, y, Math.hypot(dx, dz) * 0.5 + 0.18, width, -Math.atan2(dz, dx));
  }

  private trace(s: Segment, color: number, width = 0.33, y = 0.083) {
    // The sea tube goes straight between shores, bypassing the intermediate hex centers.
    if (s.span) this.stroke(s.path[0], s.path[s.path.length - 1], color, width, Math.max(0.11, y));
    else for (let i = 1; i < s.path.length; i++) this.stroke(s.path[i - 1], s.path[i], color, width, y);
  }

  private clientRoute(w: World, id: number) {
    const c = w.living.clients.get(id);
    if (!c) return;
    const node = c.node === null ? undefined : w.junctions.get(c.node);
    const online = node && c.served > 0;
    this.mark(c, online ? highlight : warn, 0.94, 0.125);
    if (!online) return;
    this.stroke(c, node, highlight, 0.16, 0.132);
    this.mark(node, highlight, 0.4, 0.132);
    let at = node.id;
    // The client stores its dominant digital path, starting at the access Node.
    // Stop at a removed or failed Link even between bandwidth allocation ticks.
    for (const sid of c.route) {
      const s = w.segments.get(sid);
      if (!s || (s.a !== at && s.b !== at) || s.foul > 0 || w.living.faults.has(sid)) return;
      this.trace(s, highlight, 0.4, 0.132);
      this.trace(s, pigment.selected, 0.08, 0.139);
      at = at === s.a ? s.b : s.a;
    }
    const source = w.junctions.get(at);
    if (source?.door != null) {
      const station = w.buildings.get(source.door);
      if (station) {
        this.stroke(source, station, highlight, 0.16, 0.132);
        this.mark(station, highlight, 0.93, 0.125);
      }
    }
  }

  private weather(w: World) {
    const f = w.living.weather;
    if (!f) return;
    const tint = { heat: pigment.heat, fog: pigment.fog, rain: pigment.rain, storm: pigment.storm }[f.kind];
    // Front center and radius are already in scene units, including open water.
    const r = f.radius;
    const steps = Math.max(12, Math.ceil((2 * Math.PI * r) / 0.56));
    for (let i = 0; i < steps; i++) {
      const a = (2 * Math.PI * i) / steps;
      this.stamp(tint, f.x + Math.cos(a) * r, f.z + Math.sin(a) * r, 0.112, 0.235, 0.09, Math.PI / 2 - a);
    }
    for (const tile of w.tiles.values()) {
      if (tile.land < 0) continue;
      const p = toWorld(tile);
      if ((p.x - f.x) ** 2 + (p.z - f.z) ** 2 <= r * r) this.mark(tile, tint, 0.52, 0.065);
    }
    for (const s of w.segments.values()) {
      // Match the weather exposure point used by service allocation.
      const p = toWorld(s.path[Math.floor(s.path.length / 2)]);
      if ((p.x - f.x) ** 2 + (p.z - f.z) ** 2 <= r * r) this.trace(s, warn, 0.23, 0.105);
    }
  }

  update(world: World, view: Overlay, focus: number | null, cargo: number | null, clientId: number | null = null) {
    this.pulses.count = 0;
    for (const s of world.segments.values()) {
      const c = s.carrier;
      if (!c.load.length || !c.moving || s.span) continue;
      const progress = (world.time * MOTION.cargo + s.id * 0.45) % s.len;
      const d = c.end ? progress : s.len - progress;
      const i = Math.min(s.len - 1, Math.floor(d));
      const a = toWorld(s.path[i]),
        b = toWorld(s.path[i + 1]);
      const angle = Math.atan2(b.z - a.z, b.x - a.x);
      const offset = s.express ? 0.213 : 0.153;
      const u = d - i;
      this.pose.position.set(
        a.x + (b.x - a.x) * u - Math.sin(angle) * offset,
        0.153,
        a.z + (b.z - a.z) * u + Math.cos(angle) * offset,
      );
      this.pose.rotation.y = -angle + (c.end ? 0 : Math.PI);
      this.pose.scale.setScalar(Math.min(1, u * 5, (1 - u) * 5));
      this.pose.updateMatrix();
      this.pulses.setMatrixAt(this.pulses.count++, this.pose.matrix);
    }
    this.pose.rotation.y = 0;
    if (this.pulses.count) {
      this.pulses.instanceMatrix.clearUpdateRanges();
      this.pulses.instanceMatrix.addUpdateRange(0, this.pulses.count * 16);
      this.pulses.instanceMatrix.needsUpdate = true;
    }

    if (world.lost) clientId = null;
    if (cargo !== null) {
      view = 'supply';
      focus = null;
      clientId = null;
    }
    const key = [view, focus, cargo, clientId, world.version].join('/');
    const staticLayer = clientId === null && (view === 'none' || view === 'coverage');
    const elapsed = world.time - this.lastTime;
    if (key === this.lastKey && elapsed >= 0 && (staticLayer || elapsed < (view === 'development' ? 1 : 0.2))) return;
    this.lastKey = key;
    this.lastTime = world.time;
    this.layer.count = 0;
    const living = world.living;
    if (view === 'development') {
      for (const tile of world.tiles.values()) {
        if (tile.land < 0 || tile.patch || tile.occ || !world.lands[tile.land].reached) continue;
        const score = suitability(world, tile);
        if (score > 0) this.mark(tile, score > 0.65 ? good : score > 0.35 ? highlight : idle, 0.26 + 0.45 * score);
      }
    } else if (view === 'service') {
      for (const c of living.clients.values()) {
        const tint =
          c.age < GROWTH.settledAge
            ? idle
            : c.status === 'excellent' || c.status === 'good'
              ? good
              : c.status === 'slow'
                ? highlight
                : warn;
        this.mark(c, tint);
        const node = c.node === null ? undefined : world.junctions.get(c.node);
        if (node && c.served > 0) this.stroke(c, node, tint, 0.095, 0.097);
      }
    } else if (view === 'weather') {
      this.weather(world);
    } else if (view === 'maintenance') {
      // Dispatch follows the physical graph. A digital cut does not block repair crews.
      const land = new Set<number>(),
        sea = new Set<number>();
      const assigned = new Set(Array.from(living.faults.values(), (fault) => fault.depot));
      for (const b of world.buildings.values()) {
        if (b.kind !== 'depot' && b.kind !== 'cableYard') continue;
        const busy = assigned.has(b.id);
        const ready = !busy && b.state === 'active' && (b.kind === 'depot' ? b.inv.hardware >= 1 : living.balance >= 5);
        this.mark(b, busy ? highlight : ready ? good : idle, 0.92);
        if (ready) (b.kind === 'depot' ? land : sea).add(world.compOf(b.door));
      }
      for (const s of world.segments.values()) {
        const fault = living.faults.get(s.id);
        if (fault) this.trace(s, fault.priority ? highlight : warn, 0.38);
        else this.trace(s, (s.span ? sea : land).has(world.compOf(s.a)) ? good : idle, 0.14);
      }
    } else if (view === 'bandwidth' || view === 'resilience') {
      for (const s of world.segments.values()) {
        const stats = living.links.get(s.id);
        if (living.faults.has(s.id) || s.foul > 0) {
          this.trace(s, warn, 0.41);
        } else if (!stats) {
          this.trace(s, idle, 0.12);
        } else if (view === 'resilience') {
          this.trace(s, stats.redundant ? good : highlight);
        } else {
          const used = stats.capacity > 0 ? Math.min(1, stats.load / stats.capacity) : 0;
          const color = used >= 0.95 ? warn : used >= 0.75 ? highlight : used > 0 ? good : idle;
          this.trace(s, color, 0.13 + 0.26 * used);
        }
      }
    } else if (view === 'coverage') {
      for (const tile of world.tiles.values()) if (!world.canPlace('cache', tile)) this.mark(tile, good, 0.58);
    } else if (view === 'joy') {
      const groups = new Map<number, number[]>();
      for (const worker of world.workers.values()) {
        const id = worker.job ?? worker.home;
        if (!groups.has(id)) groups.set(id, []);
        groups.get(id)!.push(worker.sat);
      }
      for (const [id, group] of groups) {
        const b = world.buildings.get(id);
        if (b) this.mark(b, status(group.reduce((a, b) => a + b, 0) / group.length / TUNING.joySatFull));
      }
    } else if (view === 'power') {
      for (const b of world.buildings.values()) {
        if (b.state !== 'active') this.mark(b, idle);
        else if (b.kind === 'hub' || b.kind === 'powerStation')
          this.mark(b, b.kind === 'hub' || b.working ? highlight : warn);
        else this.mark(b, status(b.warm));
      }
    } else if (view === 'traffic' || view === 'supply') {
      const routes = view === 'supply' ? suppliers(world, focus, cargo) : null;
      if (routes) {
        for (const b of world.buildings.values()) if (routes.doors.has(b.door)) this.mark(b, highlight);
      }
      for (const s of world.segments.values()) {
        if (routes && !routes.segments.has(s.id)) continue;
        const tint = routes ? highlight : s.carrier.blocked > 0 ? warn : s.carrier.moving ? good : idle;
        this.trace(s, tint);
      }
      for (const j of world.junctions.values()) {
        if (routes && !routes.doors.has(j.id)) continue;
        this.mark(j, routes ? highlight : j.items.length >= 4 ? warn : j.items.length ? good : idle, 0.38);
      }
    }
    if (clientId !== null) this.clientRoute(world, clientId);
    if (this.layer.count) {
      for (const attribute of [this.layer.instanceMatrix, this.layer.instanceColor!]) {
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, this.layer.count * attribute.itemSize);
        attribute.needsUpdate = true;
      }
    }
  }
}
