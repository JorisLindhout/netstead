export const PALETTE = {
  sky: 0xf3ebdd,
  cream: 0xf6efe2,
  land: 0xeadfc8,
  landFar: 0xe2dcc0,
  landHaze: 0xd9d6cc,
  clay: 0xc97b5a,
  clayLight: 0xdcbc9f,
  leaf: 0x7fa36b,
  leafDark: 0x5e8a5a,
  ink: 0x3b3f4a,
  softInk: 0x6a7282,
  deep: 0xa9bcc0,
  deepDark: 0x93a9ae,
  accent: 0xf2a541,
  dim: 0x9a9a9a,
} as const;

export const GOOD_COLORS = {
  glow: 0xf6d26b,
  ember: 0xe2704a,
  fiber: 0xa8c68f,
  thread: 0x5e8a5a,
  fittings: 0xb9805e,
  whisper: 0xb8c4da,
  murmur: 0x8e86b5,
  comfort: 0xe99a9a,
  pearl: 0xf4f1ea,
} as const;

export function css(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}
