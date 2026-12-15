import { RESOURCES } from './config/resources';
import { TUNING } from './config/economy';
export { TUNING, START_STOCK } from './config/economy';
export { BUILDINGS } from './config/buildings';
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

/** Wealth at or below this reads as a thin trickle before the outcrop is exhausted. */
export const PATCH_WEALTH_FLOOR = RESOURCES.floor;

export type PatchGrade = 'thin' | 'okay' | 'rich';

export function patchGrade(wealth: number): PatchGrade {
  if (wealth >= RESOURCES.rich) return 'rich';
  if (wealth >= RESOURCES.okay) return 'okay';
  return 'thin';
}

export const PATCH_GRADE_NAMES: Record<PatchGrade, string> = copy.patchGrades;

/** Settlers-style yield names: fat patch = stream, skinny = trickle. */
export const PATCH_FLOW_NAMES: Record<PatchGrade, string> = copy.patchFlows;

/** Harvest speed: nothing at 0, trickle near the floor, stream near full. */
export function patchYield(wealth: number): number {
  if (wealth <= 0) return 0;
  if (wealth < PATCH_WEALTH_FLOOR) return RESOURCES.minimumRate * (wealth / PATCH_WEALTH_FLOOR);
  const t = (wealth - PATCH_WEALTH_FLOOR) / (1 - PATCH_WEALTH_FLOOR);
  return RESOURCES.minimumRate + Math.max(0, Math.min(1, t)) * RESOURCES.rateRange;
}

/** Walk, haul, and work speed scale with sat. 1 when happy, `crewSpeedFloor` when miserable. */
export function moodPace(sat: number): number {
  const s = Math.max(0, Math.min(1, sat));
  return TUNING.crewSpeedFloor + (1 - TUNING.crewSpeedFloor) * s;
}

/** Workplaces that sit dark until a crew member walks in. Hub, Warehouse, and Crew House do not. */
export function needsCrew(kind: BuildingKind): boolean {
  return kind !== 'hub' && kind !== 'cache' && kind !== 'hotspot' && kind !== 'neighbor';
}
