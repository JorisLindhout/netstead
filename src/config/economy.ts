import { WORKFORCE } from './workforce';
import { RESOURCES } from './resources';
import type { Good } from '../defs';

export const TUNING = {
  autosaveSeconds: 20,
  standardRiotGrace: 90,
  recyclerRefund: 0.5,
  expressSpeed: 2,
  expressSlots: 1,
  expressHardware: 2,
  crewHouseCapacity: 3,
  cableYardPower: 6,
  datacenterPower: 4,
  datacenterBatch: 3,
  coolerMultiplier: 1.35,
  labDuration: 30,
  labLoad: 2,
  specialtyMultiplier: 1.5,
  junctionCap: 8,
  outputCap: 3,
  inputCap: 3,
  carrierSpeed: 1.05,
  spanSpeedMult: 1.5,
  spanLoad: 3,
  buildTime: 21,
  tiers: {
    1: { upgradeCost: 4, speed: 1, powerDraw: 1, stationPower: 8, burnTime: 24 },
    2: { upgradeCost: 6, speed: 1.8, powerDraw: 2, stationPower: 14, burnTime: 18 },
    3: { upgradeCost: 0, speed: 2.6, powerDraw: 3, stationPower: 20, burnTime: 14 },
  },
  upgradeTime: 15,
  hubPower: 2,
  chargeCap: 20,
  cableReach: 28,
  minSpanCopper: 4,
  minSpanHardware: 6,
  minSpanWork: 28,
  firstNeighborDelay: 4,
  stationBase: 0.65,
  stationMorale: 0.35,
  storageEfficiency: 0.5,
  operationalPower: 0.8,
  minPower: 0.12,
  strikeFraction: 0.5,
  strikeRate: 0.7,
  workRate: 2 / 3,
  spanCopper: 6,
  spanHardware: 8,
  spanWork: 40,
  /** Extra copper / hardware / lay seconds per hex beyond a short Bin Key crossing. */
  spanCopperPerHex: 0.55,
  spanHardwarePerHex: 0.7,
  spanWorkPerHex: 4,
  /** Hexes treated as the short-crossing baseline for span material costs. */
  spanBaseLen: 6,
  /** Chance per second that a span fouls, scaled by length past the baseline. */
  spanFoulRate: 0.012,
  spanFoulTime: 5,
  /** Buildings must be at least this far apart (axial). */
  buildingClearance: 2,
  storeReserve: 6,
  neighborDecay: 1 / 200,
  neighborComfortGain: 0.35,
  neighborComfortCap: 2,
  neighborSpawnEvery: 18,
  harvestReach: 2,
  /** Wealth lost per second while a harvester is working the patch. */
  patchDrain: RESOURCES.drain,
  ...WORKFORCE,
  /** Joy % below this starts a riot countdown. Uptime can still look fine. */
  riotJoy: 50,
  /** Seconds Joy must stay under `riotJoy` before the crew walk off. */
  riotGrace: 24,
  /** Average crew sat that reads as 100% Joy. */
  joySatFull: 0.6,
  /** Uptime weights. Joy owns the number; the rest are waste checks. */
  uptimeJoy: 0.5,
  uptimePower: 0.2,
  uptimeFlow: 0.15,
  uptimeCapacity: 0.15,
} as const;

export const START_STOCK: Partial<Record<Good, number>> = {
  hardware: 24,
  battery: 4,
  streams: 10,
};
