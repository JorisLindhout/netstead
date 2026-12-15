// Organic Link wear. Durations are simulation seconds of sustained use.
export const WEAR = {
  digital: {
    mediumUtil: 0.45,
    highUtil: 0.75,
    conditionedAt: 48,
    hardenedAt: 140,
    gain: 1,
    highGain: 1.55,
    decay: 0.4,
    cap: 200,
  },
  road: {
    packedAt: 55,
    pavedAt: 150,
    gain: 1,
    highGain: 1.45,
    decay: 0.38,
    cap: 220,
  },
  digitalEffects: {
    0: { capacity: 1, latency: 1, exposure: 1 },
    1: { capacity: 1.08, latency: 0.9, exposure: 0.88 },
    2: { capacity: 1.14, latency: 0.8, exposure: 0.72 },
  },
  roadEffects: {
    0: { speed: 1, cost: 1, blockedPatience: 1 },
    1: { speed: 1.12, cost: 0.9, blockedPatience: 1.15 },
    2: { speed: 1.25, cost: 0.78, blockedPatience: 1.3 },
  },
  boltDensity: { 0: 1, 1: 1.25, 2: 1.45 },
} as const;

export type WearGrade = 0 | 1 | 2;
