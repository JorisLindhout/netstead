import { NETWORK } from '../config/network';
// Deterministic service routing. This layer knows only graph edges and client
// flows. Building eligibility, demand and the credit ledger belong to service.
import type { Client, LinkStats } from './living';
import { power } from './numeric';

export const EPS = 1e-7;
export const SOURCE = -1;
export interface Edge {
  id: number; // positive world segment, negative virtual uplink
  a: number;
  b: number;
  ms: number;
  stats: LinkStats;
}
export type Graph = Map<number, Edge[]>;
export interface Hop {
  ms: number;
  edge?: Edge;
}
interface Path {
  node: number;
  ms: number;
  edges: Edge[];
}
export interface Flow {
  client: Client;
  access: { node: number; ms: number }[];
  weight: number;
  parts: Map<string, { path: Path; mbps: number }>;
}

export function other(e: Edge, node: number) {
  return e.a === node ? e.b : e.a;
}

// Low-link bridge search. Only mark live links whose two ends still have
// backhaul when the link is removed. An isolated loop provides no service.
export function markResilient(graph: Graph) {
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
export function shortest(graph: Graph): Map<number, Hop> {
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

export function queueDelay(edge: Edge) {
  return NETWORK.queueMs * power(edge.stats.load / edge.stats.capacity, NETWORK.queueExponent);
}

export function choose(flow: Flow, tree: Map<number, Hop>): Path | undefined {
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
export function allocate(graph: Graph, flows: Flow[]) {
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
