import { GROWTH, plans } from '../config/clients';
import { OUTAGE } from './events';
import { WEATHER } from '../config/weather';
import { NETWORK } from '../config/network';
import { productionRate } from './weather';
import { distance, toWorld, type Hex } from '../hex';
import {
  EPS,
  SOURCE,
  type Edge,
  type Graph,
  type Hop,
  type Flow,
  other,
  markResilient,
  shortest,
  queueDelay,
  choose,
  allocate,
} from './bandwidth';
import type { Client } from './living';
import type { World } from './world';
import { recordAchievements, trackReliability } from './achievements';

export { plans };

const ABANDON = NETWORK.patience;
const RETURN = NETWORK.returnDelay;
function stormAt(w: World, h: Hex) {
  const weather = w.living.weather;
  if (!weather) return 0;
  const p = toWorld(h);
  if (Math.hypot(p.x - weather.x, p.z - weather.z) > weather.radius) return 0;
  return WEATHER.bandwidthLoss[weather.kind];
}

// A synthetic source makes server throughput a shared bottleneck, just like
// a link. A powered satellite provides independent, high-latency backhaul.
function network(w: World) {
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
      if (distance(plant, j) <= 3 && w.tile(j)?.land === plant.land) down.add(j.id);
    }
  w.living.links.clear();
  for (const s of w.segments.values()) {
    const hit = stormAt(w, s.path[Math.floor(s.path.length / 2)]);
    const capacity = (s.span ? NETWORK.sea : NETWORK.land) * (s.express ? NETWORK.express : 1) * (1 - hit);
    const stats = { capacity, load: 0, redundant: false };
    w.living.links.set(s.id, stats);
    overhead += s.len * (s.span ? NETWORK.seaCost : NETWORK.landCost) * (s.express ? NETWORK.expressCost : 1);
    if (down.has(s.a) || down.has(s.b) || w.living.faults.has(s.id) || s.foul > 0) {
      stats.capacity = 0;
      continue;
    }
    const ms =
      (1 + s.len * (s.span ? NETWORK.seaMs : NETWORK.landMs)) * (s.express ? NETWORK.expressLatency : 1) * (1 + hit);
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

function prepare(w: World, c: Client): Flow {
  const plan = plans[c.kind];
  const daylight = Math.cos((w.time * Math.PI) / 150);
  const size = 1 + (c.level - 1) * NETWORK.levelIncrease;
  c.population = c.status === 'abandoned' ? 0 : Math.round(plan.people * size);
  c.demand = plan.mbps * size * (1 + plan.peak * daylight) * (w.time < w.living.surgeUntil ? NETWORK.surge : 1);
  c.served = c.income = c.latency = 0;
  c.route = [];
  c.node = null;
  const weight = c.demand * (c.priority ? NETWORK.priority : 1) * (w.living.priority === c.kind ? NETWORK.priority : 1);
  const access: Flow['access'] = [];
  for (const j of w.junctions.values()) {
    const d = distance(c, j);
    if (d <= NETWORK.accessRadius && w.tile(j)?.land === c.land)
      access.push({ node: j.id, ms: NETWORK.accessMs * d ** 2 });
  }
  return { client: c, weight, access, parts: new Map() };
}

function settle(flow: Flow, spare: Map<number, Hop>, dt: number) {
  const c = flow.client;
  const plan = plans[c.kind];
  if (c.status === 'abandoned') {
    // Require enough spare capacity for 20 consecutive seconds before moving
    // back in. Empty buildings never draw bandwidth or pay subscriptions.
    const path = choose(flow, spare);
    const viable =
      path && path.ms <= 1.5 * plan.ms && path.edges.every((e) => e.stats.capacity - e.stats.load >= 0.7 * c.demand);
    c.badTime = viable ? c.badTime - dt : ABANDON;
    if (c.badTime <= ABANDON - RETURN) {
      c.status = 'offline';
      c.satisfaction = 0.5;
      c.badTime = 0;
    }
    return 0;
  }

  let largest = 0;
  for (const { path, mbps } of flow.parts.values()) {
    const ms = path.edges.reduce((sum, edge) => sum + queueDelay(edge), path.ms);
    c.latency += mbps * ms;
    // The inspector follows the dominant route when traffic is split.
    if (mbps > largest) {
      largest = mbps;
      c.node = path.node;
      c.route = path.edges.filter((e) => e.id > 0).map((e) => e.id);
    }
  }
  if (c.served > 0) c.latency /= c.served;
  const delivery = Math.min(1, c.served / c.demand);
  const quality = delivery * Math.min(1, plan.ms / Math.max(1, c.latency));
  c.status = !c.served
    ? 'offline'
    : quality < NETWORK.unstable
      ? 'unstable'
      : quality < NETWORK.slow
        ? 'slow'
        : quality < NETWORK.excellent
          ? 'good'
          : 'excellent';
  c.satisfaction += (quality - c.satisfaction) * (1 - Math.exp(-dt / NETWORK.satisfactionSeconds));
  c.badTime = quality < NETWORK.decline ? c.badTime + dt : 0;
  if (c.badTime >= ABANDON) {
    c.status = 'abandoned';
    c.badTime = ABANDON;
    c.population = 0;
    return 0;
  }
  c.income = plan.rate * (1 + NETWORK.levelIncrease * (c.level - 1)) * quality * (0.5 + 0.5 * c.satisfaction);
  return quality;
}

/**
 * One-second service ledger. The 300s visual day drives each demand curve;
 * subscription and demand scale +60% per additional building level. Service
 * is the delivered share times min(1, latency target / actual latency),
 * averaged by population. Satisfaction follows service with a 25s time
 * constant. Each subscription pays its scaled rate × quality × (½ + ½ joy).
 * Net credits/min deduct upkeep before prorating elapsed seconds.
 */
export function serve(w: World, dt: number): void {
  const l = w.living;
  const { graph, overhead, satellites, wired } = network(w);
  const flows: Flow[] = [];
  for (const c of l.clients.values()) if (c.age >= GROWTH.settledAge) flows.push(prepare(w, c));
  if (wired) {
    // A client can see Nodes in two disconnected components.
    for (const flow of flows) {
      const primary = flow.access.filter((a) => wired.has(a.node));
      if (primary.length) flow.access = primary;
    }
  }
  const spare = allocate(graph, flows);
  const transmitting = satellites.filter((s) => s.stats.load > EPS).length;
  l.satelliteActive = transmitting > 0;
  // Budget the full path, including the shared provider. Keep 20% for peaks
  // and exclude high-latency satellite routes from new development.
  l.headroom.clear();
  for (const [node, hop] of spare) {
    if (node === SOURCE || hop.ms >= NETWORK.satelliteMs) continue;
    let mbps = Infinity;
    for (let id = node; id !== SOURCE;) {
      const edge = spare.get(id)!.edge!;
      mbps = Math.min(mbps, edge.stats.capacity * NETWORK.growthBudget - edge.stats.load);
      id = other(edge, id);
    }
    if (mbps > 0) l.headroom.set(node, { mbps, ms: hop.ms });
  }
  l.available = new Set(spare.keys());
  l.available.delete(SOURCE);

  l.online = l.population = l.latency = l.uptime = 0;
  l.income = -overhead - (l.emergencyOnly ? transmitting * (NETWORK.satelliteActive - NETWORK.satelliteStandby) : 0);
  for (const flow of flows) {
    const quality = settle(flow, spare, dt);
    const c = flow.client;
    l.population += c.population;
    l.uptime += quality * c.population;
    l.income += c.income;
    if (c.served > 0) {
      l.online += c.population;
      l.latency += c.latency * c.population;
    }
  }
  l.residentSeconds += dt * l.population;
  l.onlineSeconds += dt * l.online;
  if (l.online) l.latency /= l.online;
  l.uptime = l.population ? l.uptime / l.population : 1;
  l.balance = Math.max(0, l.balance + (dt / 60) * l.income);
  if (dt > 0) trackReliability(w);
  if (w.time + EPS >= l.nextReport) {
    const { population, online, uptime, income, balance, latency } = l;
    l.history.push({ time: w.time, population, online, uptime, income, balance, latency });
    if (l.history.length > 180) l.history.shift();
    l.nextReport = (Math.floor((w.time + EPS) / 10) + 1) * 10;
    recordAchievements(w);
  }
}
