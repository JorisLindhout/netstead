import type { BuildingKind } from '../defs';
export const WORKFORCE = {
  crewDecay: 1 / 265,
  crewScrollGain: 0.55,
  crewScrollCap: 1,
  workerSpeed: 1.15,
  /** Fraction of walk/haul speed when sat is 0. */
  crewSpeedFloor: 0.58,
  /** Pull the phone out while walking or hauling below this sat. */
  crewPhoneBelow: 0.45,
  workingDecay: 1.2,
  idleDecay: 0.45,
  breakThreshold: 0.45,
  streamThreshold: 0.7,
  restGain: 0.12,
  reliefMorale: 0.85,
  reliefUnits: 4,
} as const;

// Lower scores staff first within an equal player priority.
export const HIRING: Partial<Record<BuildingKind, number>> = {
  powerStation: 0,
  solarPanel: 1,
  batteryWorks: 1,
  sifter: 1,
  glassworks: 1,
  workshop: 1,
  diver: 1,
  streamer: 2,
  editor: 2,
  recorder: 2,
  cableYard: 3,
};
export const DEFAULT_HIRE_SCORE = 4;
