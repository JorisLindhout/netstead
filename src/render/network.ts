import * as THREE from 'three';
import { BUILDINGS, TUNING } from '../defs';
import { toWorld, type Hex } from '../hex';
import type { World } from '../sim/world';

export type Overlay = 'none' | 'power' | 'traffic' | 'joy' | 'supply' | 'coverage';

const good = 0x25bb87;
const warn = 0xff664a;
const highlight = 0xffcb43;
const idle = 0x4789ce;
// One tapered, colored strip per active fiber. Local +X points downstream.
export function signalGeometry() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-0.32, 0, 0, 0, 0, -0.049, 0, 0, 0.049, 0.082, 0, 0], 3),
  );
  geo.setAttribute(
    'color',
    new THREE.Float32BufferAttribute([0.015, 0.2, 0.27, 0.11, 1, 0.83, 0.11, 1, 0.83, 0.74, 1, 0.96], 3),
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

  private mark(h: Hex, color: number, size = 0.88) {
    const { x, z } = toWorld(h);
    this.pose.position.set(x, 0.09, z);
    this.pose.scale.set(size, 0.018, size);
    this.pose.updateMatrix();
    this.layer.setMatrixAt(this.layer.count, this.pose.matrix);
    this.layer.setColorAt(this.layer.count++, this.color.setHex(color));
  }

  update(world: World, view: Overlay, focus: number | null, cargo: number | null) {
    this.pulses.count = 0;
    for (const s of world.segments.values()) {
      const c = s.carrier;
      if (!c.load.length || !c.moving || s.span) continue;
      const progress = (world.time * 1.6 + s.id * 0.45) % s.len;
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
    this.pulses.instanceMatrix.needsUpdate = true;

    if (cargo !== null) {
      view = 'supply';
      focus = null;
    }
    const key = [view, focus, cargo, world.version].join('/');
    if (key === this.lastKey && (view === 'none' || view === 'coverage' || world.time - this.lastTime < 0.2)) return;
    this.lastKey = key;
    this.lastTime = world.time;
    this.layer.count = 0;
    if (view === 'coverage') {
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
        for (let i = 1; i < s.path.length; i++) {
          const a = toWorld(s.path[i - 1]),
            b = toWorld(s.path[i]);
          this.pose.position.set((a.x + b.x) / 2, s.span ? 0.11 : 0.067, (a.z + b.z) / 2);
          this.pose.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
          this.pose.scale.set(1.04, 0.035, 0.33);
          this.pose.updateMatrix();
          this.layer.setMatrixAt(this.layer.count, this.pose.matrix);
          this.layer.setColorAt(this.layer.count++, this.color.setHex(tint));
        }
      }
      this.pose.rotation.y = 0;
      for (const j of world.junctions.values()) {
        if (routes && !routes.doors.has(j.id)) continue;
        this.mark(j, routes ? highlight : j.items.length >= 4 ? warn : j.items.length ? good : idle, 0.38);
      }
    }
    this.layer.instanceMatrix.needsUpdate = true;
    if (this.layer.instanceColor) this.layer.instanceColor.needsUpdate = true;
  }
}
