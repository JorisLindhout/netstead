// sRGB material pigments, independent of unlit DOM colors and world map colors.
export const MODEL_COLORS = {
  ink: 0x193445,
  milk: 0xffefd0,
  coral: 0xf2603e,
  brass: 0xffbb32,
  mint: 0x41d7b3,
  teal: 0x207d86,
  plum: 0x654499,
  lilac: 0xba96ff,
  blue: 0x397ec0,
  wood: 0xb9673e,
} as const;

export const LIGHTING = {
  sunlight: 0xfff2d7,
  daylight: 0xfff9ee,
  bounce: 0xd8afa4,
  twilight: 0x6b75c4,
  daySky: 0xefe8d6,
  nightSky: 0x1a2438,
  dayFog: 0x89c7d6,
  nightFog: 0x24314a,
} as const;

export const DIMENSIONS = {
  crewScale: 0.68,
  crewBob: 0.06,
  roundedEdge: 0.14,
  cableRadius: 0.16,
  residentWalkRadius: 0.49,
  residentBob: 0.012,
  signalRadius: 0.068,
} as const;

// Rates in simulation time. Visual motion never drives production or travel.
export const MOTION = {
  gaitRadians: 10,
  regularStride: 9,
  expressStride: 5,
  residentPace: 0.51,
  residentVariation: 0.07,
  lastMile: 0.72,
  link: 0.82,
  express: 1.15,
  cargo: 0.78,
  cable: 0.07,
  expressCable: 0.14,
} as const;

// Only use an immutable seed to vary cadence. Multiplying clock time by
// mutable satisfaction or weather teleports an actor when the rate changes.
export function walkPhase(seconds: number, seed: number) {
  return seconds * (MOTION.residentPace + MOTION.residentVariation * Math.sin(seed)) + seed;
}

export function crewStride(seconds: number, id: number) {
  return Math.sin(seconds * MOTION.gaitRadians + id);
}
