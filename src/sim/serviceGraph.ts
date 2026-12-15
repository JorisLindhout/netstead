import { OUTAGE } from './events';
import { WEATHER } from '../config/weather';
import { NETWORK } from '../config/network';
import { productionRate } from './weather';
import { distance, toWorld, type Hex } from '../hex';
import { EPS, SOURCE, type Edge, type Graph, markResilient, shortest } from './bandwidth';
import type { World } from './world';
import { digitalEffects } from './wear';
function stormAt(w: World, h: Hex) {
  const weather = w.living.weather;
  if (!weather) return 0;
  const p = toWorld(h);
  if (Math.hypot(p.x - weather.x, p.z - weather.z) > weather.radius) return 0;
  return WEATHER.bandwidthLoss[weather.kind];
}

// A synthetic source makes server throughput a shared bottleneck, just like
// a link. A powered satellite provides independent, high-latency backhaul.
export function network(w: World) {
  const graph: Graph = new Map([[SOURCE, []]]);
  const satellites: Edge[] = [];
  let overhead = 0;
  function add(edge: Edge) {
    for (const node of [edge.a, edge.b]) {
      if (!graph.has(node)) graph.set(node, []);
      graph.get(node)!.push(edge);
    }
  }
  const interruption = w.living.blackout;
  const plant = interruption?.cause === OUTAGE.power ? w.buildings.get(interruption.building) : undefined;
  const down = new Set<number>();
  if (w.living.nodeFault) down.add(w.living.nodeFault.node);
  if (plant)
    for (const j of w.junctions.values()) {
      if (distance(plant, j) <= NETWORK.outageRadius && w.tile(j)?.land === plant.land) down.add(j.id);
    }
  w.living.links.clear();
  for (const s of w.segments.values()) {
    const hit = stormAt(w, s.path[Math.floor(s.path.length / 2)]);
    const fiber = digitalEffects(s);
    const capacity =
      (s.span ? NETWORK.sea : NETWORK.land) * (s.express ? NETWORK.express : 1) * fiber.capacity * (1 - hit);
    const stats = { capacity, load: 0, redundant: false };
    w.living.links.set(s.id, stats);
    overhead += s.len * (s.span ? NETWORK.seaCost : NETWORK.landCost) * (s.express ? NETWORK.expressCost : 1);
    if (down.has(s.a) || down.has(s.b) || w.living.faults.has(s.id) || s.foul > 0) {
      stats.capacity = 0;
      continue;
    }
    const ms =
      (1 + s.len * (s.span ? NETWORK.seaMs : NETWORK.landMs)) *
      (s.express ? NETWORK.expressLatency : 1) *
      fiber.latency *
      (1 + hit);
    add({ id: s.id, a: s.a, b: s.b, ms, stats });
  }
  // An idle factory's current Power ratio can be 1 even on an island
  // without generation (zero draw). Check for an actual live grid too.
  const grids = new Set<number>();
  for (const b of w.buildings.values()) {
    if (b.state === 'active' && (b.kind === 'hub' || b.charge > 0 || (b.kind === 'powerStation' && b.working)))
      grids.add(w.compOf(b.door));
  }
  for (const b of w.buildings.values()) {
    if (!grids.has(w.compOf(b.door)) || down.has(b.door) || interruption?.building === b.id) continue;
    if (b.state !== 'active') continue;
    let capacity: number;
    let ms: number;
    switch (b.kind) {
      case 'hub':
        capacity = NETWORK.hub;
        ms = NETWORK.hubMs;
        break;
      case 'datacenter':
        capacity = NETWORK.datacenter * b.warm * productionRate(w, b);
        ms = NETWORK.datacenterMs;
        overhead += NETWORK.datacenterCost;
        break;
      case 'streamer':
        capacity = NETWORK.streamer * b.warm * productionRate(w, b);
        ms = NETWORK.streamerMs;
        overhead += NETWORK.streamerCost;
        break;
      case 'satellite':
        if (!b.working) continue;
        capacity = NETWORK.satellite * (1 - stormAt(w, b));
        ms = NETWORK.satelliteMs;
        satellites.push({ id: -b.id, a: SOURCE, b: b.door, ms, stats: { capacity, load: 0, redundant: false } });
        overhead += w.living.emergencyOnly ? NETWORK.satelliteStandby : NETWORK.satelliteActive;
        continue;
      default:
        continue;
    }
    if (capacity > EPS)
      add({
        id: -b.id,
        a: SOURCE,
        b: b.door,
        ms,
        stats: { capacity, load: 0, redundant: false },
      });
  }
  // Check reachability before capacity allocation. A congested cable still
  // counts as a terrestrial connection in emergency-only mode.
  const wired = w.living.emergencyOnly && satellites.length ? shortest(graph) : undefined;
  for (const satellite of satellites) if (!wired?.has(satellite.b)) add(satellite);
  markResilient(graph);
  return { graph, overhead, satellites, wired };
}
