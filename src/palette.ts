export const PALETTE = {
  sky: 0xe7e1d3,
  cream: 0xefe8d8,
  land: 0xbbd892,
  landFar: 0xaed9ac,
  landHaze: 0x98bcad,
  landRim: 0xffdfa2,
  shallows: 0x9af3dd,
  clay: 0xcf6742,
  clayLight: 0xffd29a,
  leaf: 0x6a7560,
  leafDark: 0x4e5848,
  ink: 0x1f3845,
  softInk: 0x394e5c,
  deep: 0x868a84,
  deepDark: 0x6a706a,
  accent: 0x1cb7cc,
  dim: 0x9a9488,
} as const;

export const GOOD_COLORS = {
  charge: 0xffb622,
  battery: 0xf0832b,
  silica: 0xedb872,
  fiber: 0x2ea8ae,
  hardware: 0xbd5633,
  bits: 0xb093f7,
  content: 0x7751bc,
  streams: 0x31b28a,
  copper: 0xc95c36,
} as const;

/** Each plate shares the color of its source family. */
export const FAMILY_COLORS = {
  network: 0x88d5e5,
  power: 0xffda65,
  hardware: 0xf5a076,
  content: 0xb7a0f5,
  users: 0x85e4b5,
  cable: 0x79d5e3,
} as const;

export function css(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}
