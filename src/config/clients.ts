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
  settledAge: 16,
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
