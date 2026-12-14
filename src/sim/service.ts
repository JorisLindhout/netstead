import { productionRate } from './weather';
import { distance, toWorld, type Hex } from '../hex';
import type { Client, ClientKind, LinkStats } from './living';
import type { World } from './world';
import { recordAchievements, trackReliability } from './achievements';

// Per level-one building: residents, Mbps, tolerable round-trip ms, credits/minute.
// Positive peak follows daylight. Residential/entertainment peaks after sunset.
interface Plan {
  people: number;
  mbps: number;
  ms: number;
  rate: number;
  peak: number;
}
export const plans: Record<ClientKind, Plan> = {
  house: { people: 4, mbps: 3, ms: 85, rate: 3, peak: -0.28 },
  shop: { people: 5, mbps: 4, ms: 65, rate: 5, peak: 0.3 },
  office: { people: 12, mbps: 8, ms: 55, rate: 10, peak: 0.4 },
  gaming: { people: 8, mbps: 9, ms: 30, rate: 14, peak: -0.35 },
  studio: { people: 7, mbps: 14, ms: 75, rate: 15, peak: 0.15 },
  hotel: { people: 18, mbps: 10, ms: 100, rate: 13, peak: -0.3 },
  hospital: { people: 20, mbps: 7, ms: 45, rate: 15, peak: 0 },
  university: { people: 26, mbps: 16, ms: 65, rate: 19, peak: 0.32 },
};

const EPS = 1e-7;
const SOURCE = -1;
const ABANDON = 150;
const RETURN = 20;
interface Edge {
  id: number; // positive world segment, negative virtual uplink
  a: number;
  b: number;
  ms: number;
  stats: LinkStats;
}
type Graph = Map<number, Edge[]>;
interface Hop {
  ms: number;
  edge?: Edge;
}
interface Path {
  node: number;
  ms: number;
  edges: Edge[];
}
interface Flow {
  client: Client;
  access: { node: number; ms: number }[];
  weight: number;
  parts: Map<string, { path: Path; mbps: number }>;
}

function stormAt(w: World, h: Hex) {
  const weather = w.living.weather;
  if (!weather) return 0;
  const p = toWorld(h);
  if (Math.hypot(p.x - weather.x, p.z - weather.z) > weather.radius) return 0;
  return { storm: 0.4, heat: 0.25, rain: 0.15, fog: 0.1 }[weather.kind];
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
  const plant = interruption?.cause === 'Power outage' ? w.buildings.get(interruption.building) : undefined;
  const down = new Set<number>();
  if (w.living.nodeFault) down.add(w.living.nodeFault.node);
  if (plant)
    for (const j of w.junctions.values()) {
      if (distance(plant, j) <= 3 && w.tile(j)?.land === plant.land) down.add(j.id);
    }
  w.living.links.clear();
  for (const s of w.segments.values()) {
    const hit = stormAt(w, s.path[Math.floor(s.path.length / 2)]);
    const capacity = (s.span ? 32 : 16) * (s.express ? 2.5 : 1) * (1 - hit);
    const stats = { capacity, load: 0, redundant: false };
    w.living.links.set(s.id, stats);
    overhead += s.len * (s.span ? 0.12 : 0.045) * (s.express ? 1.6 : 1);
    if (down.has(s.a) || down.has(s.b) || w.living.faults.has(s.id) || s.foul > 0) {
      stats.capacity = 0;
      continue;
    }
    const ms = (1 + s.len * (s.span ? 1.8 : 2.4)) * (s.express ? 0.55 : 1) * (1 + hit);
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
        capacity = 36;
        ms = 6;
        break;
      case 'datacenter':
        capacity = 80 * b.warm * productionRate(w, b);
        ms = 3;
        overhead += 3;
        break;
      case 'streamer':
        capacity = 24 * b.warm * productionRate(w, b);
        ms = 8;
        overhead += 1;
        break;
      case 'satellite':
        if (!b.working) continue;
        capacity = 12 * (1 - stormAt(w, b));
        ms = 130;
        satellites.push({ id: -b.id, a: SOURCE, b: b.door, ms, stats: { capacity, load: 0, redundant: false } });
        overhead += w.living.emergencyOnly ? 0.5 : 2;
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

function other(e: Edge, node: number) {
  return e.a === node ? e.b : e.a;
}

// Low-link bridge search. Only mark live links whose two ends still have
// backhaul when the link is removed. An isolated loop provides no service.
function markResilient(graph: Graph) {
  const seen = new Map<number, number>();
  function visit(node: number, parent?: Edge): number {
    const order = seen.size;
    seen.set(node, order);
    let low = order;
    for (const edge of graph.get(node)!) {
      if (edge === parent) continue;
      const next = other(edge, node);
      const n = seen.get(next);
      if (n !== undefined) {
        low = Math.min(low, n);
        if (n < order) edge.stats.redundant = true;
      } else {
        const child = visit(next, edge);
        edge.stats.redundant = child <= order;
        low = Math.min(low, child);
      }
    }
    return low;
  }
  visit(SOURCE);
}

// One reverse shortest-path tree per allocation round serves all clients.
function shortest(graph: Graph): Map<number, Hop> {
  const tree = new Map<number, Hop>([[SOURCE, { ms: 0 }]]);
  const open = new Set([SOURCE]);
  while (open.size) {
    let node = SOURCE;
    let ms = Infinity;
    for (const id of open) {
      const d = tree.get(id)!.ms;
      if (d < ms) {
        node = id;
        ms = d;
      }
    }
    open.delete(node);
    for (const edge of graph.get(node)!) {
      if (edge.stats.capacity - edge.stats.load < EPS) continue;
      const next = other(edge, node);
      const cost = ms + edge.ms + queueDelay(edge);
      if (cost >= (tree.get(next)?.ms ?? Infinity)) continue;
      tree.set(next, { ms: cost, edge });
      open.add(next);
    }
  }
  return tree;
}

function queueDelay(edge: Edge) {
  return 5 * (edge.stats.load / edge.stats.capacity) ** 4;
}

function choose(flow: Flow, tree: Map<number, Hop>): Path | undefined {
  let best: Path | undefined;
  let cost = Infinity;
  for (const access of flow.access) {
    const hop = tree.get(access.node);
    if (!hop || hop.ms + access.ms >= cost) continue;
    best = { ...access, edges: [] };
    cost = hop.ms + access.ms;
  }
  if (!best) return;
  let node = best.node;
  while (node !== SOURCE) {
    const edge = tree.get(node)!.edge!;
    best.edges.push(edge);
    best.ms += edge.ms;
    node = other(edge, node);
  }
  return best;
}

// Weighted progressive filling: every client receives the same fraction of
// demand per round, multiplied by 2 per priority flag. At each bottleneck a
// link fills or a request finishes. Remaining demand can use another path.
function allocate(graph: Graph, flows: Flow[]) {
  for (;;) {
    const tree = shortest(graph);
    const requested = new Map<Edge, number>();
    const pending: { flow: Flow; path: Path }[] = [];
    let step = Infinity;
    for (const flow of flows) {
      const c = flow.client;
      if (c.demand - c.served < EPS || c.status === 'abandoned') continue;
      const path = choose(flow, tree);
      if (!path) continue;
      pending.push({ flow, path });
      step = Math.min(step, (c.demand - c.served) / flow.weight);
      for (const e of path.edges) requested.set(e, (requested.get(e) ?? 0) + flow.weight);
    }
    if (!pending.length) return tree;
    for (const [edge, rate] of requested) {
      step = Math.min(step, (edge.stats.capacity - edge.stats.load) / rate);
    }
    for (const { flow, path } of pending) {
      const mbps = step * flow.weight;
      flow.client.served += mbps;
      const key = path.edges.map((e) => e.id).join(',');
      const part = flow.parts.get(key);
      if (part) part.mbps += mbps;
      else flow.parts.set(key, { path, mbps });
      for (const e of path.edges) e.stats.load = Math.min(e.stats.capacity, e.stats.load + mbps);
    }
  }
}

function prepare(w: World, c: Client): Flow {
  const plan = plans[c.kind];
  const daylight = Math.cos((w.time * Math.PI) / 150);
  const size = 1 + (c.level - 1) * 0.6;
  c.population = c.status === 'abandoned' ? 0 : Math.round(plan.people * size);
  c.demand = plan.mbps * size * (1 + plan.peak * daylight) * (w.time < w.living.surgeUntil ? 1.6 : 1);
  const event = w.living.demandEvent;
  if (event && event.kind === c.kind && event.until > w.time) c.demand *= 2;
  c.served = c.income = c.latency = 0;
  c.route = [];
  c.node = null;
  const weight = c.demand * (c.priority ? 2 : 1) * (w.living.priority === c.kind ? 2 : 1);
  const access: Flow['access'] = [];
  for (const j of w.junctions.values()) {
    const d = distance(c, j);
    if (d <= 2 && w.tile(j)?.land === c.land) access.push({ node: j.id, ms: 4 * d ** 2 });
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
    : quality < 0.4
      ? 'unstable'
      : quality < 0.75
        ? 'slow'
        : quality < 0.95
          ? 'good'
          : 'excellent';
  c.satisfaction += (quality - c.satisfaction) * (1 - Math.exp(-dt / 25));
  c.badTime = quality < 0.35 ? c.badTime + dt : 0;
  if (c.badTime >= ABANDON) {
    c.status = 'abandoned';
    c.badTime = ABANDON;
    c.population = 0;
    return 0;
  }
  c.income = plan.rate * (1 + 0.6 * (c.level - 1)) * quality * (0.5 + 0.5 * c.satisfaction);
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
  for (const c of l.clients.values()) if (c.age >= 16) flows.push(prepare(w, c));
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
    if (node === SOURCE || hop.ms >= 130) continue;
    let mbps = Infinity;
    for (let id = node; id !== SOURCE;) {
      const edge = spare.get(id)!.edge!;
      mbps = Math.min(mbps, edge.stats.capacity * 0.8 - edge.stats.load);
      id = other(edge, id);
    }
    if (mbps > 0) l.headroom.set(node, { mbps, ms: hop.ms });
  }
  l.available = new Set(spare.keys());
  l.available.delete(SOURCE);

  l.online = l.population = l.latency = l.uptime = 0;
  l.income = -overhead - (l.emergencyOnly ? transmitting * 1.5 : 0);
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
