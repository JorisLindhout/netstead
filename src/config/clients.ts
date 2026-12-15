import type { BuildingKind } from '../defs';
import type { ClientKind } from '../sim/living';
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

// Time is measured in simulation seconds and prices in credits.
export const GROWTH = {
  firstPlot: 25,
  interval: 20,
  surveyUntil: 5,
  excavationUntil: 9,
  settledAge: 16,
  warningBadTime: 15,
  initialSatisfaction: 0.8,
  minJoy: 0.45,
  maxLevel: 3,
  minLevelAge: 150,
  upgradeInterval: 30,
  upgradeSatisfaction: 0.92,
  relocationPerLevel: 5,
  relocationPenalty: 0.1,
  unhappy: 0.45,
  minHeadroom: 3.84,
  maxLatency: 100,
  minSpare: 0.05,
  startingCredits: 150,
} as const;

// Candidate scoring is deterministic. Keep the order of the weight table
// in growth.ts stable because it determines the sequence of random draws.
export const PLOTS = {
  noisyBuildings: [
    'powerStation',
    'workshop',
    'diver',
    'glassworks',
    'recycler',
    'batteryWorks',
  ] as readonly BuildingKind[],
  relocationRadius: 2,
  neighborhoodRadius: 2,
  marketRadius: 3,
  base: 0.37,
  spare: 0.31,
  adjacent: 0.1,
  redundant: 0.12,
  neighbors: 0.09,
  industry: 0.24,
  campusPlots: 5,
  homeRepeat: 0.12,
  otherRepeat: 0.9,
  randomBase: 0.85,
  randomRange: 0.3,
  house: { quiet: 1, noisy: 0.5 },
  shop: { homes: 2, weight: 1.55 },
  office: { plots: 3, quiet: 1, noisy: 1.4 },
  gaming: { homes: 2, weight: 1.15 },
  studio: { plots: 4, preferredIsland: 3, preferred: 1.7, other: 1 },
  hotel: { plots: 3, weight: 1.6 },
  hospital: { homes: 1, weight: 1.8 },
  university: { plots: 7, weight: 1.8 },
} as const;
