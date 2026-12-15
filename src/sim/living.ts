import { INCIDENTS } from '../config/incidents';
import { GROWTH } from '../config/clients';
import type { Damage, Outage } from './events';
import { MAINTENANCE, NETWORK } from '../config/network';
import type { Hex } from '../hex';
export type ClientKind = 'house' | 'shop' | 'office' | 'gaming' | 'studio' | 'hotel' | 'hospital' | 'university';
export interface Client extends Hex {
  annex?: Hex;
  id: number;
  kind: ClientKind;
  land: number;
  level: number; // 1-3
  age: number; // seconds, survey 0-5, construction 5-16, occupied >=16
  population: number;
  node: number | null;
  route: number[]; // segment ids
  demand: number;
  served: number;
  latency: number; // ms
  satisfaction: number; // 0..1
  status: 'excellent' | 'good' | 'slow' | 'unstable' | 'offline' | 'abandoned';
  priority: boolean;
  income: number;
  badTime: number; // consecutive poor seconds
}
export interface Front {
  kind: 'storm' | 'rain' | 'heat' | 'fog';
  land: number;
  x: number;
  z: number;
  radius: number;
  remaining: number;
  duration: number;
} // world units
export interface Fault {
  segment: number;
  remaining: number;
  duration: number;
  cause: Damage;
  depot: number | null;
  priority: boolean;
} // depot building id
export interface LinkStats {
  load: number;
  capacity: number;
  redundant: boolean;
}
export interface Report {
  time: number;
  population: number;
  online: number;
  uptime: number;
  income: number;
  balance: number;
  latency: number;
} // uptime 0..1, income net per minute
interface Living {
  guideStep?: number;
  available: Set<number>;
  headroom: Map<number, { mbps: number; ms: number }>;
  emergencyOnly: boolean;
  satelliteActive: boolean;
  weatherResearch: boolean;
  protectedUntil: number;
  blackout?: { building: number; remaining: number; cause: Outage };
  nodeFault?: { node: number; remaining: number };
  warning?: { land: number; at: number; kind: Front['kind'] };
  qualitySeconds: number;
  availability: { residents: number; offline: number }[];
  stormTrial?: { land: number; damaged: boolean };
  achievements: Record<string, number>;
  clients: Map<number, Client>;
  nextId: number;
  faults: Map<number, Fault>;
  links: Map<number, LinkStats>;
  weather: Front | null;
  nextWeather: number;
  nextFault: number;
  surgeUntil: number;
  population: number;
  online: number;
  residentSeconds: number;
  onlineSeconds: number;
  /** Demand served adjusted for latency. Retain the original save key. */
  uptime: number;
  income: number;
  balance: number;
  latency: number;
  history: Report[];
  priority: ClientKind | null;
  repairs: number;
  storms: number;
  clock: number;
  nextGrowth: number;
  nextReport: number;
}
export function newLiving(): Living {
  return {
    available: new Set(),
    headroom: new Map(),
    emergencyOnly: false,
    satelliteActive: false,
    weatherResearch: false,
    protectedUntil: 0,
    achievements: {},
    qualitySeconds: 0,
    availability: [],
    clients: new Map(),
    nextId: 1,
    faults: new Map(),
    links: new Map(),
    weather: null,
    nextWeather: INCIDENTS.firstWeather,
    nextFault: INCIDENTS.firstFault,
    surgeUntil: 0,
    population: 0,
    online: 0,
    residentSeconds: 0,
    onlineSeconds: 0,
    uptime: 1,
    income: 0,
    balance: GROWTH.startingCredits,
    latency: 0,
    history: [],
    priority: null,
    repairs: 0,
    storms: 0,
    clock: 0,
    nextGrowth: GROWTH.firstPlot,
    nextReport: NETWORK.reportInterval,
  };
}

// Size contracts in blocks so small population changes don't move the price every second.
export function protectionCost(l: Living) {
  return Math.max(MAINTENANCE.minimum, Math.ceil(l.population / MAINTENANCE.residents) * MAINTENANCE.blockCost);
}
