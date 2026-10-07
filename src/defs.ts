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
  glow: 'Charge',
  ember: 'Battery',
  fiber: 'Silica',
  thread: 'Fiber',
  fittings: 'Hardware',
  whisper: 'Bits',
  murmur: 'Content',
  comfort: 'Streams',
  pearl: 'Copper',
};

export type PatchKind = 'spring' | 'grove' | 'wellspring' | 'shell';

export const PATCH_NAMES: Record<PatchKind, string> = {
  spring: 'Sunspot',
  grove: 'Sand dune',
  wellspring: 'Idea pool',
  shell: 'Copper reef',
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
    name: 'Hub',
    blurb: 'Your home base. Caches goods, keeps a little Power, and has Capacity for a few Users.',
    cost: 0,
    warmth: 0,
    room: 4,
    storeCap: 60,
    placeable: false,
  },
  store: {
    name: 'Cache',
    blurb: 'Keeps spare goods close by and banks a little spare Power.',
    cost: 3,
    warmth: 0,
    storeCap: 30,
    placeable: true,
  },
  lodging: {
    name: 'Hotspot',
    blurb: 'Gives Capacity for 3 more Users.',
    cost: 2,
    warmth: 0,
    room: 3,
    placeable: true,
  },
  gatherer: {
    name: 'Solar Panel',
    blurb: 'Soaks up Charge from a nearby Sunspot.',
    cost: 2,
    output: 'glow',
    time: 6,
    patch: 'spring',
    warmth: 1,
    placeable: true,
  },
  kiln: {
    name: 'Battery Works',
    blurb: 'Packs Charge into Batteries.',
    cost: 2,
    input: 'glow',
    output: 'ember',
    time: 6,
    warmth: 1,
    placeable: true,
  },
  heart: {
    name: 'Power Station',
    blurb: 'Drains Batteries to power everything on its network.',
    cost: 3,
    input: 'ember',
    warmth: 0,
    upgradable: true,
    placeable: true,
  },
  picker: {
    name: 'Sifter',
    blurb: 'Sifts Silica from a nearby Sand dune.',
    cost: 2,
    output: 'fiber',
    time: 6,
    patch: 'grove',
    warmth: 1,
    placeable: true,
  },
  loom: {
    name: 'Glassworks',
    blurb: 'Draws Silica into glass Fiber.',
    cost: 2,
    input: 'fiber',
    output: 'thread',
    time: 6,
    warmth: 1,
    placeable: true,
  },
  bench: {
    name: 'Workshop',
    blurb: 'Turns Fiber into Hardware for building and upgrading.',
    cost: 2,
    input: 'thread',
    output: 'fittings',
    time: 8,
    warmth: 1,
    upgradable: true,
    placeable: true,
  },
  listener: {
    name: 'Recorder',
    blurb: 'Captures Bits from a nearby Idea pool.',
    cost: 2,
    output: 'whisper',
    time: 5,
    patch: 'wellspring',
    warmth: 1,
    placeable: true,
  },
  weaver: {
    name: 'Editor',
    blurb: 'Edits Bits into Content.',
    cost: 2,
    input: 'whisper',
    output: 'murmur',
    time: 6,
    warmth: 1,
    placeable: true,
  },
  hearth: {
    name: 'Streamer',
    blurb: 'Turns Content into Streams for Users.',
    cost: 2,
    input: 'murmur',
    output: 'comfort',
    time: 6,
    warmth: 1,
    placeable: true,
  },
  diver: {
    name: 'Diver',
    blurb: 'Brings up Copper from a nearby Copper reef.',
    cost: 2,
    output: 'pearl',
    time: 10,
    patch: 'shell',
    warmth: 1,
    placeable: true,
  },
  spanworks: {
    name: 'Cable Yard',
    blurb: 'Gathers Copper and Hardware to lay a Sea Cable. Very Power-hungry while working.',
    cost: 5,
    warmth: 6,
    placeable: true,
  },
  neighbor: {
    name: 'User',
    blurb: 'Wants Streams and a bit of Capacity.',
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
