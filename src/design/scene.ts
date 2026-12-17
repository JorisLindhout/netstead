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
  plateRadius: 0.7,
  hubPlateRadius: 0.95,
  plateHeight: 0.07,
  /** Flat meadow top Y (continuous terrain). */
  groundY: 0,
  /** Per-level rise step; tile center Y is groundY + height * riseLift. */
  riseLift: 0.45,
  /** Underside / coast skirt bottom for the land mesh. */
  terrainBaseY: -0.22,
  /** Shore rim centers. Fixed at sea level whatever the tile height. */
  beachY: -0.14,
  shallowsY: -0.25,
  shadowWidth: 1.2,
  hubShadowWidth: 1.7,
  shadowHeight: 0.075,
  roadHeight: 0.03,
  roadBed: 0.05,
  roadWidth: 0.34,
  denseRoadWidth: 0.28,
  packedRoadWidth: 0.38,
  pavedRoadWidth: 0.42,
  expressRoadWidth: 0.48,
  fiberWidth: 0.065,
  denseFiberWidth: 0.05,
  expressFiberWidth: 0.097,
  fiberLift: 0.089,
  fiberThick: 0.072,
  denseFiberThick: 0.05,
  doorPathY: 0.085,
  doorLightY: 0.123,
  terminalHeight: 0.12,
  cableBase: [0.32, 0.22, 0.32],
  cableCollar: [0.335, 0.335, 0.21],
  cableCap: [0.38, 0.28, 0.38],
  cablePulseLift: 0.16,
  cablePulseFloor: -0.316,
  tablet: [0.334, 0.039, 0.247],
  crewFaceRadius: 0.211,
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
  shedBox: [1.133, 0.11, 0.897],
  shedBody: [1.05, 0.244, 0.822],
  entryStep: [0.36, 0.09, 0.25],
  entryStepY: 0.055,
  doorY: 0.158,
  plug: [0.155, 0.045, 0.04],
  plugY: 0.26,
  roofLift: 0.1,
} as const;

// Client residences share storey height with chimney smoke lift in living.ts.
export const CLIENT = {
  storey: 0.355,
  foundation: [1.167, 0.093, 0.954],
  foundationY: 0.054,
  window: [0.209, 0.189, 0.03],
  pane: [0.163, 0.137, 0.02],
} as const;

export const VIEW = {
  denseRoadThreshold: 40,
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
  // Canvas gradients are CSS colors. Vertex attributes use linear RGB.
  shadowCenter: 'rgba(59,63,74,0.55)',
  shadowEdge: 'rgba(59,63,74,0)',
  pulseTail: [0.015, 0.2, 0.27],
  pulseBody: [0.11, 1, 0.83],
  pulseHead: [0.74, 1, 0.96],
  cable: 0.38,
  cableTerminal: 0.25,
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
