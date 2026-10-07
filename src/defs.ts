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

export const GOOD_NAMES: Record<Good, string> = {
  glow: 'Glow',
  ember: 'Ember',
  fiber: 'Fiber',
  thread: 'Thread',
  fittings: 'Fittings',
  whisper: 'Whisper',
  murmur: 'Murmur',
  comfort: 'Comfort',
  pearl: 'Pearlstrand',
};

export type PatchKind = 'spring' | 'grove' | 'wellspring' | 'shell';

export const PATCH_NAMES: Record<PatchKind, string> = {
  spring: 'Spring',
  grove: 'Grove',
  wellspring: 'Wellspring',
  shell: 'Shell bed',
};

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

export const BUILDINGS: Record<BuildingKind, BuildingDef> = {
  nest: {
    name: 'Nest',
    blurb: 'Your starting hub. Holds goods, a little Warmth, and Room for a few Neighbors.',
    cost: 0,
    warmth: 0,
    room: 4,
    storeCap: 60,
    placeable: false,
  },
  store: {
    name: 'Store',
    blurb: 'Keeps spare goods close by and buffers a little Warmth.',
    cost: 3,
    warmth: 0,
    storeCap: 30,
    placeable: true,
  },
  lodging: {
    name: 'Lodging',
    blurb: 'A soft roost. Gives Room for 3 Neighbors.',
    cost: 2,
    warmth: 0,
    room: 3,
    placeable: true,
  },
  gatherer: {
    name: 'Gatherer',
    blurb: 'Scoops Glow from a nearby Spring.',
    cost: 2,
    output: 'glow',
    time: 6,
    patch: 'spring',
    warmth: 1,
    placeable: true,
  },
  kiln: {
    name: 'Kiln',
    blurb: 'Bakes Glow into Ember.',
    cost: 2,
    input: 'glow',
    output: 'ember',
    time: 6,
    warmth: 1,
    placeable: true,
  },
  heart: {
    name: 'Heart',
    blurb: 'Burns Ember and warms everything on its network.',
    cost: 3,
    input: 'ember',
    warmth: 0,
    upgradable: true,
    placeable: true,
  },
  picker: {
    name: 'Picker',
    blurb: 'Picks Fiber from a nearby Grove.',
    cost: 2,
    output: 'fiber',
    time: 6,
    patch: 'grove',
    warmth: 1,
    placeable: true,
  },
  loom: {
    name: 'Loom',
    blurb: 'Spins Fiber into Thread.',
    cost: 2,
    input: 'fiber',
    output: 'thread',
    time: 6,
    warmth: 1,
    placeable: true,
  },
  bench: {
    name: 'Bench',
    blurb: 'Shapes Thread into Fittings for building and upgrading.',
    cost: 2,
    input: 'thread',
    output: 'fittings',
    time: 8,
    warmth: 1,
    upgradable: true,
    placeable: true,
  },
  listener: {
    name: 'Listener',
    blurb: 'Hears Whispers from a nearby Wellspring.',
    cost: 2,
    output: 'whisper',
    time: 5,
    patch: 'wellspring',
    warmth: 1,
    placeable: true,
  },
  weaver: {
    name: 'Weaver',
    blurb: 'Weaves Whispers into Murmur.',
    cost: 2,
    input: 'whisper',
    output: 'murmur',
    time: 6,
    warmth: 1,
    placeable: true,
  },
  hearth: {
    name: 'Hearth',
    blurb: 'Turns Murmur into Comfort for Neighbors.',
    cost: 2,
    input: 'murmur',
    output: 'comfort',
    time: 6,
    warmth: 1,
    placeable: true,
  },
  diver: {
    name: 'Diver',
    blurb: 'Brings up Pearlstrand from a nearby Shell bed.',
    cost: 2,
    output: 'pearl',
    time: 10,
    patch: 'shell',
    warmth: 1,
    placeable: true,
  },
  spanworks: {
    name: 'Spanworks',
    blurb: 'Gathers Pearlstrand and Fittings to raise a Deep Span. Very Warmth-hungry while working.',
    cost: 5,
    warmth: 6,
    placeable: true,
  },
  neighbor: {
    name: 'Neighbor',
    blurb: 'Wants Comfort and a bit of Room.',
    cost: 0,
    warmth: 0,
    placeable: false,
  },
};

export const TUNING = {
  junctionCap: 8,
  outputCap: 3,
  inputCap: 3,
  carrierSpeed: 1.5,
  spanSpeedMult: 3.5,
  spanLoad: 3,
  buildTime: 5,
  upgradeCost: 4,
  upgradeTime: 8,
  tier2Speed: 1.8,
  tier2Warmth: 2,
  nestWarmth: 3,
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
} as const;

export const START_STOCK: Partial<Record<Good, number>> = {
  fittings: 24,
  ember: 4,
};
