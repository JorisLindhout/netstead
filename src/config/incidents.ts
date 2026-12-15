import { NETWORK } from '../config/network';
// Durations use simulated seconds. Selection thresholds are cumulative.
export const INCIDENTS = {
  firstWeather: 200,
  firstFault: 155,
  repair: { sea: 65, land: 46, lengthCap: 30, perHex: 2 },
  exposure: { utilization: 2, sea: 3, express: 0.55 },
  failure: { node: 0.25, power: 0.4, provider: 0.6, opening: 0.5, minimumLinks: 3, jitter: 100 },
  front: { stormRadius: 9, radius: 7, travel: 24, sway: 1.5, jitter: 60, strikeRemaining: 0.6, challengeStrike: 15 },
  peak: { period: NETWORK.daySeconds, at: 120, residents: 10 },
} as const;
