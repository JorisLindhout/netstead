import { GROWTH } from '../config/clients';
import { NETWORK } from '../config/network';
import { network } from './serviceGraph';
import { prepare, settle } from './serviceQuality';
import { EPS, SOURCE, type Flow, other, allocate } from './bandwidth';
import type { World } from './world';
import { recordAchievements, trackReliability } from './achievements';
import { tickDigitalWear } from './wear';
export { plans } from '../config/clients';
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
  if (dt > 0) {
    trackReliability(w);
    tickDigitalWear(w, dt);
  }
  if (w.time + EPS >= l.nextReport) {
    const { population, online, uptime, income, balance, latency } = l;
    l.history.push({ time: w.time, population, online, uptime, income, balance, latency });
    if (l.history.length > NETWORK.reportHistory) l.history.shift();
    l.nextReport = (Math.floor((w.time + EPS) / NETWORK.reportInterval) + 1) * NETWORK.reportInterval;
    recordAchievements(w);
  }
}
