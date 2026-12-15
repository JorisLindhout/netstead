import { SCENE_PALETTES } from '../design/pigments';
import * as T from 'three';
import { type Hex, toWorld } from '../hex';
import type { Segment, World } from '../sim/world';
import type { Fault } from '../sim/living';
import { type Instances } from './instances';
import { batchTemplate } from './batch';
import { box, drum, piece, brass, coral, milk, teal, ink, half } from './kit';
import { launch } from './props';

const pigment = SCENE_PALETTES.repairs;

type Point = { x: number; z: number };

function truck(boat: boolean) {
  const body = boat ? launch() : new T.Group();
  if (!boat) {
    box(body, ink, 0, 0.101, 0, 0.428, 0.147, 0.682);
    for (const side of [-1, 1])
      for (const end of [-1, 1]) {
        piece(body, 'cyl', ink, side * 0.222, 0.079, end * 0.236, 0.083, 0.076, 0.083, 0, 0, half);
        piece(body, 'cyl', milk, side * 0.258, 0.079, end * 0.236, 0.041, 0.023, 0.041, 0, 0, half);
      }
  }
  const deck = boat ? 0.011 : 0.148;
  box(body, brass, 0, deck + 0.092, 0, 0.447, 0.181, 0.679);
  box(body, teal, 0, deck + 0.196, 0.134, 0.39, 0.258, 0.327);
  box(body, milk, 0, deck + 0.336, 0.134, 0.431, 0.065, 0.366);
  for (const s of [-1, 1]) {
    drum(body, coral, s * 0.121, deck + 0.224, -0.169, 0.083, 0.097);
    box(body, milk, s * 0.143, deck + 0.08, 0.344, 0.094, 0.063, 0.026);
    box(body, ink, s * 0.12, deck + 0.249, 0.305, 0.024, 0.192, 0.018);
  }
  batchTemplate(body);
  return body;
}

const van = truck(false),
  skiff = truck(true);
const technician = new T.Group();
box(technician, teal, 0, 0.19, 0, 0.241, 0.277, 0.194);
piece(technician, 'ball', pigment.technician, 0, 0.394, 0, 0.153, 0.154, 0.151);
for (const s of [-1, 1]) {
  box(technician, ink, s * 0.079, 0.053, 0.026, 0.097, 0.115, 0.146);
  box(technician, ink, s * 0.056, 0.392, 0.141, 0.037, 0.049, 0.021);
  box(technician, brass, s * 0.071, 0.207, 0.102, 0.04, 0.235, 0.024);
}
drum(technician, brass, 0, 0.457, 0.015, 0.178, 0.054);
piece(technician, 'dome', brass, 0, 0.479, 0, 0.151, 0.106, 0.154);
box(technician, ink, 0.143, 0.213, 0.123, 0.078, 0.21, 0.065).rotation.z = -0.5;
batchTemplate(technician);
const stripe = new T.Group();
for (const s of [-1, 1]) drum(stripe, ink, 0.231 * s, 0.28, 0, 0.035, 0.57);
box(stripe, coral, 0, 0.442, 0, 0.77, 0.253, 0.083);
for (const x of [-0.25, 0, 0.25]) box(stripe, milk, x, 0.442, 0.045, 0.112, 0.251, 0.02).rotation.z = -0.45;
batchTemplate(stripe);

export function onLink(s: Segment, u: number): Point {
  const i = Math.min(s.len - 1, Math.floor(u * s.len));
  const a = toWorld(s.path[s.span ? 0 : i]);
  const b = toWorld(s.path[s.span ? s.len : i + 1]);
  const f = s.span ? u : u * s.len - i;
  return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f };
}

/** Path sample with heading so fiber bolts can ride the shoulder. */
export function onLinkPose(s: Segment, u: number): Point & { angle: number } {
  const i = Math.min(s.len - 1, Math.floor(u * s.len));
  const a = toWorld(s.path[s.span ? 0 : i]);
  const b = toWorld(s.path[s.span ? s.len : i + 1]);
  const f = s.span ? u : u * s.len - i;
  return {
    x: a.x + (b.x - a.x) * f,
    z: a.z + (b.z - a.z) * f,
    angle: Math.atan2(b.z - a.z, b.x - a.x),
  };
}

// Find the nearest accessible side without touching delivery caches in the simulation.
function approach(w: World, door: number | undefined, target: Segment) {
  if (door !== undefined) {
    const queue = [door],
      via = new Map<number, Segment>();
    for (let i = 0; i < queue.length; i++) {
      let j = queue[i];
      if (j === target.a || j === target.b) {
        const fromA = j === target.a;
        const path: Hex[] = [];
        while (j !== door) {
          const s = via.get(j)!;
          const route = s.a === j ? s.path : [...s.path].reverse();
          path.push(...route.slice(0, -1));
          j = s.a === j ? s.b : s.a;
        }
        const origin = w.junctions.get(door)!;
        return { start: [origin, ...path.reverse()], fromA };
      }
      for (const id of w.junctions.get(j)?.segs ?? []) {
        const s = w.segments.get(id)!;
        const next = s.a === j ? s.b : s.a;
        if (s.span || next === door || via.has(next)) continue;
        via.set(next, s);
        queue.push(next);
      }
    }
  }
  return { start: [target.path[0]], fromA: true };
}

export class RepairView {
  readonly root = new T.Group();
  private readonly marker = stripe.clone();
  private readonly mechanic = technician.clone();
  private readonly truck = van.clone();
  private readonly boat = skiff.clone();
  private version = -1;
  private depot: number | null = null;
  private route: Point[] = [];
  private launchAt = 0;

  constructor() {
    this.root.add(this.marker, this.truck, this.boat, this.mechanic);
  }

  update(w: World, s: Segment, f: Fault, t: number, lights: Instances) {
    const site = onLink(s, 0.5);
    this.marker.position.set(site.x, s.span ? -0.15 : 0.089, site.z);
    this.marker.rotation.y = Math.sin(t * 1.6) * 0.06;
    const progress = T.MathUtils.clamp(1 - f.remaining / Math.max(f.duration, 0.01), 0, 1);
    const strobe = 0.072 + 0.03 * Math.sin(t * 6);
    for (const side of [-1, 1]) {
      lights.add(
        f.priority ? pigment.priority : brass,
        site.x + side * 0.24,
        this.marker.position.y + 0.648,
        site.z,
        strobe,
        strobe,
        strobe,
      );
    }
    // A dispatched crew follows the existing roads and switches to a launch at the shore.
    if (this.version !== w.version || this.depot !== f.depot) {
      this.version = w.version;
      this.depot = f.depot;
      const base = f.depot == null ? undefined : w.buildings.get(f.depot);
      const { start, fromA } = approach(w, base?.door, s);
      this.route = start.map(toWorld);
      this.launchAt = this.route.length - 1;
      for (let i = 1; i < s.len / 2; i++) {
        this.route.push(onLink(s, fromA ? i / s.len : 1 - i / s.len));
      }
      this.route.push(site);
    }
    const step = Math.min(1, progress / 0.46) * (this.route.length - 1);
    const i = Math.min(this.route.length - 2, Math.floor(step)),
      fwd = step - i;
    const a = this.route[i],
      b = this.route[i + 1];
    const atSea = s.span && i >= this.launchAt;
    const vehicle = atSea ? this.boat : this.truck;
    this.boat.visible = atSea;
    this.truck.visible = !atSea && f.depot !== null;
    const standOff = 0.43 * Math.min(1, step);
    const x = a.x + (b.x - a.x) * fwd + standOff;
    const z = a.z + (b.z - a.z) * fwd - 0.25;
    vehicle.position.set(x, atSea ? -0.134 + 0.054 * Math.sin(t * 3.2) : 0.086, z);
    vehicle.rotation.set(0, Math.atan2(b.x - a.x, b.z - a.z), atSea ? 0.105 * Math.sin(t * 2.15) : 0);
    if (vehicle.visible) {
      lights.add(
        pigment.beacon,
        x + 0.13 * Math.sin(vehicle.rotation.y),
        vehicle.position.y + (atSea ? 0.423 : 0.556),
        z + 0.13 * Math.cos(vehicle.rotation.y),
        strobe,
        strobe,
        strobe,
      );
    }
    this.mechanic.visible = (progress > 0.46 || f.depot === null) && !s.span;
    this.mechanic.position.set(site.x - 0.349, 0.075, site.z + 0.252);
    this.mechanic.rotation.set(-0.19, 1.78, Math.sin(t * 5) * 0.23);
    if (progress > 0.46) {
      for (let j = 0; j < 4; j++) {
        const d = (t * 2 + j * 0.27) % 1;
        lights.add(
          j % 2 ? pigment.spark : pigment.sparkCore,
          site.x + d * (j - 1.5) * 0.24,
          this.marker.position.y + 0.1 + 0.235 * Math.sin(d * Math.PI),
          site.z + 0.198,
          0.022,
          0.04,
          0.022,
        );
      }
    }
  }
}
