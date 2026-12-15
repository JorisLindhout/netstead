import { NETWORK } from '../config/network';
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
  signalGlow: 0x278e80,
  sunGlow: 0x814100,
  ideaGlow: 0x504020,
  wood: 0xb9673e,
} as const;

export const LIGHTING = {
  galleryKey: 0xfff0df,
  galleryFill: 0xfffaff,
  galleryBounce: 0xffdfc5,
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
  resourceBase: 0.68,
  resourceGrowth: 0.39,
  resourceRich: 1.16,
  resourceThin: 0.9,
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

// All lengths are in hex circumradii. These profiles apply to the shared shell,
// before adding the named rooftop machinery and the entrance assembly.
export const SHELL = {
  radius: { hub: 0.68, compact: 0.438, round: 0.52 },
  height: { hub: 0.55, pier: 0.18, shed: 0.28, house: 0.21, round: 0.32 },
  foundation: 0.12,
  fascia: 0.086,
  door: [0.21, 0.245, 0.068],
  window: { width: 0.15, heightRatio: 0.47, depth: 0.043 },
} as const;

export const VIEW = {
  closest: 7,
  widest: 80,
  initialHeight: 23,
  initialWidth: 21,
  // Tessellate large silhouettes more finely than small attached details.
  detailSphere: [14, 10],
  silhouetteSphere: [24, 16],
  detailCylinder: 18,
  silhouetteCylinder: 24,
} as const;

export const ILLUMINATION = {
  lamp: 0.33,
  standby: 0.08,
  nightBoost: 0.65,
  sun: 1.65,
  sky: 1.75,
  sunDrop: 1.35,
  skyDrop: 0.95,
  gallerySky: 1.78,
  halfDay: NETWORK.daySeconds / 2,
  orbitRadius: 11,
  ember: 1.4,
  flame: 1.1,
} as const;
