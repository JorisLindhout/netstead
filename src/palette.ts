export const PALETTE = {
  sky: 0xe7e1d3,
  cream: 0xefe8d8,
  land: 0xe4d9c4,
  landFar: 0xdbd1bc,
  landHaze: 0xcec9bc,
  landRim: 0xb9aa90,
  shallows: 0xc2bfb3,
  clay: 0x8a6a55,
  clayLight: 0xb7a78f,
  leaf: 0x6a7560,
  leafDark: 0x4e5848,
  ink: 0x1c1a16,
  softInk: 0x5a554c,
  deep: 0x868a84,
  deepDark: 0x6a706a,
  /** Ink, not candy. The scarce color lives on phones and fiber. */
  accent: 0x2a2622,
  dim: 0x9a9488,
} as const;

export const GOOD_COLORS = {
  glow: 0xc4ae52,
  ember: 0xb0563c,
  fiber: 0xc8ba98,
  thread: 0x3ea0a8,
  fittings: 0x757980,
  whisper: 0x8f97a4,
  murmur: 0x736c86,
  comfort: 0xe07078,
  pearl: 0xa56a46,
} as const;

/** Faint paper stains so a chain still reads, without toy-plastic fills. */
export const FAMILY_COLORS = {
  network: 0xddd4c4,
  power: 0xe4d9ae,
  hardware: 0xd0d5d2,
  content: 0xd6d0dc,
  users: 0xe6d4d4,
  cable: 0xdfd0c4,
} as const;

export function css(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}
