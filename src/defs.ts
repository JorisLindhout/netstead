import { copy } from './copy';

export type Good =
  | 'glow'
  | 'ember'
  | 'fiber'
  | 'thread'
  | 'fittings'
  | 'whisper'
  | 'murmur'
  | 'comfort'
  | 'pearl';

export const GOODS: readonly Good[] = [
  'glow',
  'ember',
  'fiber',
  'thread',
  'fittings',
  'whisper',
  'murmur',
  'comfort',
  'pearl',
];

export const GOOD_NAMES: Record<Good, string> = copy.goods;

export type PatchKind = 'spring' | 'grove' | 'wellspring' | 'shell';

export const PATCH_NAMES: Record<PatchKind, string> = copy.patches;

export type BuildingKind =
  | 'nest'
  | 'store'
  | 'lodging'
  | 'gatherer'
  | 'kiln'
  | 'heart'
  | 'picker'
  | 'loom'
  | 'bench'
  | 'listener'
  | 'weaver'
  | 'hearth'
  | 'diver'
  | 'spanworks'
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
  warmth: number;
  room?: number;
  storeCap?: number;
  upgradable?: boolean;
  placeable: boolean;
}

function named(kind: BuildingKind, rest: Omit<BuildingDef, 'name' | 'blurb'>): BuildingDef {
  const { name, blurb } = copy.buildings[kind];
  return { name, blurb, ...rest };
}

export const BUILDINGS: Record<BuildingKind, BuildingDef> = {
  nest: named('nest', { cost: 0, warmth: 0, room: 4, storeCap: 60, placeable: false }),
  store: named('store', { cost: 3, warmth: 0, storeCap: 30, placeable: true }),
  lodging: named('lodging', { cost: 2, warmth: 0, room: 3, placeable: true }),
  gatherer: named('gatherer', { cost: 2, output: 'glow', time: 6, patch: 'spring', warmth: 1, placeable: true }),
  kiln: named('kiln', { cost: 2, input: 'glow', output: 'ember', time: 6, warmth: 1, placeable: true }),
  heart: named('heart', { cost: 3, input: 'ember', warmth: 0, upgradable: true, placeable: true }),
  picker: named('picker', { cost: 2, output: 'fiber', time: 6, patch: 'grove', warmth: 1, placeable: true }),
  loom: named('loom', { cost: 2, input: 'fiber', output: 'thread', time: 6, warmth: 1, placeable: true }),
  bench: named('bench', { cost: 2, input: 'thread', output: 'fittings', time: 8, warmth: 1, upgradable: true, placeable: true }),
  listener: named('listener', { cost: 2, output: 'whisper', time: 5, patch: 'wellspring', warmth: 1, placeable: true }),
  weaver: named('weaver', { cost: 2, input: 'whisper', output: 'murmur', time: 6, warmth: 1, placeable: true }),
  hearth: named('hearth', { cost: 2, input: 'murmur', output: 'comfort', time: 6, warmth: 1, placeable: true }),
  diver: named('diver', { cost: 2, output: 'pearl', time: 10, patch: 'shell', warmth: 1, placeable: true }),
  spanworks: named('spanworks', { cost: 5, warmth: 6, placeable: true }),
  neighbor: named('neighbor', { cost: 0, warmth: 0, placeable: false }),
};

export type Family = 'network' | 'power' | 'hardware' | 'content' | 'users' | 'cable';

export const BUILDING_FAMILY: Record<BuildingKind, Family> = {
  nest: 'network',
  store: 'network',
  lodging: 'users',
  neighbor: 'users',
  gatherer: 'power',
  kiln: 'power',
  heart: 'power',
  picker: 'hardware',
  loom: 'hardware',
  bench: 'hardware',
  listener: 'content',
  weaver: 'content',
  hearth: 'content',
  diver: 'cable',
  spanworks: 'cable',
};

export const PATCH_FAMILY: Record<PatchKind, Family> = {
  spring: 'power',
  grove: 'hardware',
  wellspring: 'content',
  shell: 'cable',
};

export const PATCH_HARVESTER: Record<PatchKind, BuildingKind> = {
  spring: 'gatherer',
  grove: 'picker',
  wellspring: 'listener',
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
  carrierSpeed: 1.5,
  spanSpeedMult: 3.5,
  spanLoad: 3,
  buildTime: 14,
  upgradeCost: 4,
  upgradeTime: 10,
  tier2Speed: 1.8,
  tier2Warmth: 2,
  /** Hub trickle — enough to boot the first chain, not to run a settlement. */
  nestWarmth: 2,
  heartWarmth: 6,
  heartWarmthT2: 11,
  heartBurn: 15,
  heartBurnT2: 11,
  chargeCap: 20,
  spanworksMaxReach: 10,
  spanPearl: 6,
  spanFittings: 8,
  spanWork: 40,
  storeReserve: 6,
  neighborDecay: 1 / 200,
  neighborComfortGain: 0.35,
  neighborComfortCap: 2,
  neighborSpawnEvery: 18,
  harvestReach: 2,
  /** Wealth lost per second while a harvester is working the patch. */
  patchDrain: 0.0015,
  crewDecay: 1 / 110,
  crewScrollGain: 0.55,
  crewScrollCap: 1,
  workerSpeed: 2.2,
  /** Fraction of walk/haul speed when sat is 0. */
  crewSpeedFloor: 0.35,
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

/** Workplaces that sit dark until a crew member walks in. Hub, Cache, and Hotspot do not. */
export function needsCrew(kind: BuildingKind): boolean {
  return kind !== 'nest' && kind !== 'store' && kind !== 'lodging' && kind !== 'neighbor';
}

export const START_STOCK: Partial<Record<Good, number>> = {
  fittings: 24,
  ember: 4,
  comfort: 10,
};
