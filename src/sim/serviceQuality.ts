import { plans } from '../config/clients';
import { NETWORK } from '../config/network';
import { distance } from '../hex';
import { type Hop, type Flow, queueDelay, choose } from './bandwidth';
import type { Client } from './living';
import { cos, exp, power } from './numeric';
import type { World } from './world';
const ABANDON = NETWORK.patience;
const RETURN = NETWORK.returnDelay;
export function prepare(w: World, c: Client): Flow {
  const plan = plans[c.kind];
  const daylight = cos((w.time * Math.PI) / (NETWORK.daySeconds / 2));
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
      access.push({ node: j.id, ms: NETWORK.accessMs * power(d, NETWORK.accessExponent) });
  }
  return { client: c, weight, access, parts: new Map() };
}

export function settle(flow: Flow, spare: Map<number, Hop>, dt: number) {
  const c = flow.client;
  const plan = plans[c.kind];
  if (c.status === 'abandoned') {
    // Require enough spare capacity for 20 consecutive seconds before moving
    // back in. Empty buildings never draw bandwidth or pay subscriptions.
    const path = choose(flow, spare);
    const viable =
      path &&
      path.ms <= NETWORK.returnLatency * plan.ms &&
      path.edges.every((e) => e.stats.capacity - e.stats.load >= NETWORK.returnSpare * c.demand);
    c.badTime = viable ? c.badTime - dt : ABANDON;
    if (c.badTime <= ABANDON - RETURN) {
      c.status = 'offline';
      c.satisfaction = NETWORK.returnSatisfaction;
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
  c.satisfaction += (quality - c.satisfaction) * (1 - exp(-dt / NETWORK.satisfactionSeconds));
  c.badTime = quality < NETWORK.decline ? c.badTime + dt : 0;
  if (c.badTime >= ABANDON) {
    c.status = 'abandoned';
    c.badTime = ABANDON;
    c.population = 0;
    return 0;
  }
  c.income =
    plan.rate *
    (1 + NETWORK.levelIncrease * (c.level - 1)) *
    quality *
    (NETWORK.baseIncome + NETWORK.satisfactionIncome * c.satisfaction);
  return quality;
}
