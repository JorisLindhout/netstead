import { copy } from './copy';

export type Good = 'charge' | 'battery' | 'silica' | 'fiber' | 'hardware' | 'bits' | 'content' | 'streams' | 'copper';

export const GOODS: readonly Good[] = [
  'charge',
  'battery',
  'silica',
  'fiber',
  'hardware',
  'bits',
  'content',
  'streams',
  'copper',
];

export const GOOD_NAMES: Record<Good, string> = copy.goods;

export type PatchKind = 'spring' | 'grove' | 'wellspring' | 'shell';

export const PATCH_NAMES: Record<PatchKind, string> = copy.patches;

export type BuildingKind =
  | 'hub'
  | 'cache'
  | 'hotspot'
  | 'solarPanel'
  | 'batteryWorks'
  | 'powerStation'
  | 'sifter'
  | 'glassworks'
  | 'workshop'
  | 'recorder'
  | 'editor'
  | 'streamer'
  | 'depot'
  | 'diver'
  | 'cableYard'
  | 'datacenter'
  | 'cooler'
  | 'recycler'
  | 'lab'
  | 'satellite'
  | 'fiberworks'
  | 'neighbor';

export interface BuildingDef {
  name: string;
  blurb: string;
  cost: number;
  input?: Good;
  output?: Good;
  /** Seconds per output at tier 1, full Warmth. */
  time?: number;
  patch?: PatchKind;
  /** Warmth drawn while working. */
  power: number;
  capacity?: number;
  storeCap?: number;
  upgradable?: boolean;
  placeable: boolean;
  advanced?: boolean;
  batch?: number;
}

function named(kind: BuildingKind, rest: Omit<BuildingDef, 'name' | 'blurb'>): BuildingDef {
  const { name, blurb } = copy.buildings[kind];
  return { name, blurb, ...rest };
}

export const BUILDINGS: Record<BuildingKind, BuildingDef> = {
  hub: named('hub', { cost: 0, power: 0, capacity: 4, storeCap: 60, placeable: false }),
  cache: named('cache', { cost: 3, power: 0, storeCap: 30, placeable: true }),
  hotspot: named('hotspot', { cost: 2, power: 0, capacity: 3, placeable: true }),
  solarPanel: named('solarPanel', { cost: 2, output: 'charge', time: 6, patch: 'spring', power: 1, placeable: true }),
  batteryWorks: named('batteryWorks', {
    cost: 2,
    input: 'charge',
    output: 'battery',
    time: 6,
    power: 1,
    placeable: true,
  }),
  powerStation: named('powerStation', { cost: 3, input: 'battery', power: 0, upgradable: true, placeable: true }),
  sifter: named('sifter', { cost: 2, output: 'silica', time: 6, patch: 'grove', power: 1, placeable: true }),
  glassworks: named('glassworks', { cost: 2, input: 'silica', output: 'fiber', time: 6, power: 1, placeable: true }),
  workshop: named('workshop', {
    cost: 2,
    input: 'fiber',
    output: 'hardware',
    time: 8,
    power: 1,
    upgradable: true,
    placeable: true,
  }),
  recorder: named('recorder', { cost: 2, output: 'bits', time: 5, patch: 'wellspring', power: 1, placeable: true }),
  editor: named('editor', { cost: 2, input: 'bits', output: 'content', time: 6, power: 1, placeable: true }),
  streamer: named('streamer', { cost: 2, input: 'content', output: 'streams', time: 6, power: 1, placeable: true }),
  depot: named('depot', { cost: 3, power: 1, placeable: true }),
  diver: named('diver', { cost: 2, output: 'copper', time: 10, patch: 'shell', power: 1, placeable: true }),
  cableYard: named('cableYard', { cost: 5, power: 6, placeable: true }),
  datacenter: named('datacenter', {
    cost: 6,
    input: 'content',
    output: 'streams',
    time: 9,
    batch: 3,
    power: 4,
    placeable: true,
    advanced: true,
  }),
  cooler: named('cooler', { cost: 4, power: 2, placeable: true, advanced: true }),
  lab: named('lab', { cost: 5, input: 'content', time: 30, power: 2, placeable: true, advanced: true }),
  recycler: named('recycler', { cost: 3, power: 1, placeable: true, advanced: true }),
  satellite: named('satellite', { cost: 6, power: 5, placeable: true, advanced: true }),
  fiberworks: named('fiberworks', {
    cost: 4,
    input: 'copper',
    output: 'fiber',
    time: 5,
    power: 1,
    placeable: true,
    advanced: true,
  }),
  neighbor: named('neighbor', { cost: 0, power: 0, placeable: false }),
};

export type Family = 'network' | 'power' | 'hardware' | 'content' | 'users' | 'cable';

export const BUILDING_FAMILY: Record<BuildingKind, Family> = {
  hub: 'network',
  cache: 'network',
  hotspot: 'users',
  neighbor: 'users',
  datacenter: 'content',
  cooler: 'power',
  lab: 'network',
  recycler: 'hardware',
  satellite: 'cable',
  fiberworks: 'hardware',
  solarPanel: 'power',
  batteryWorks: 'power',
  powerStation: 'power',
  sifter: 'hardware',
  glassworks: 'hardware',
  workshop: 'hardware',
  recorder: 'content',
  editor: 'content',
  streamer: 'content',
  depot: 'network',
  diver: 'cable',
  cableYard: 'cable',
};

export const PATCH_FAMILY: Record<PatchKind, Family> = {
  spring: 'power',
  grove: 'hardware',
  wellspring: 'content',
  shell: 'cable',
};

export const PATCH_HARVESTER: Record<PatchKind, BuildingKind> = {
  spring: 'solarPanel',
  grove: 'sifter',
  wellspring: 'recorder',
  shell: 'diver',
};

/** Lowest wealth a patch will shrink to — still a trickle, never a hole. */
export const PATCH_WEALTH_FLOOR = 0.22;

export type PatchGrade = 'thin' | 'okay' | 'rich';

export function patchGrade(wealth: number): PatchGrade {
  if (wealth >= 0.7) return 'rich';
  if (wealth >= 0.4) return 'okay';
  return 'thin';
}

export const PATCH_GRADE_NAMES: Record<PatchGrade, string> = copy.patchGrades;

/** Settlers-style yield names: fat patch = stream, skinny = trickle. */
export const PATCH_FLOW_NAMES: Record<PatchGrade, string> = copy.patchFlows;

/** Harvest speed: trickle ~0.4 at the floor, stream ~1.75 at full. */
export function patchYield(wealth: number): number {
  const t = (wealth - PATCH_WEALTH_FLOOR) / (1 - PATCH_WEALTH_FLOOR);
  return 0.4 + Math.max(0, Math.min(1, t)) * 1.35;
}

export const TUNING = {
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
  patchDrain: 0.00042,
  crewDecay: 1 / 265,
  crewScrollGain: 0.55,
  crewScrollCap: 1,
  workerSpeed: 1.15,
  /** Fraction of walk/haul speed when sat is 0. */
  crewSpeedFloor: 0.58,
  /** Pull the phone out while walking or hauling below this sat. */
  crewPhoneBelow: 0.45,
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

/** Walk, haul, and work speed scale with sat. 1 when happy, `crewSpeedFloor` when miserable. */
export function moodPace(sat: number): number {
  const s = Math.max(0, Math.min(1, sat));
  return TUNING.crewSpeedFloor + (1 - TUNING.crewSpeedFloor) * s;
}

/** Workplaces that sit dark until a crew member walks in. Hub, Warehouse, and Crew House do not. */
export function needsCrew(kind: BuildingKind): boolean {
  return kind !== 'hub' && kind !== 'cache' && kind !== 'hotspot' && kind !== 'neighbor';
}

export const START_STOCK: Partial<Record<Good, number>> = {
  hardware: 24,
  battery: 4,
  streams: 10,
};
