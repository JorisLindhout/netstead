import type { PatchKind } from '../defs';
export const RESOURCES = {
  floor: 0.22,
  rich: 0.7,
  okay: 0.4,
  minimumRate: 0.4,
  rateRange: 1.35,
  // ~0.6 wealth lasts about an hour under one harvester; relocate before it hits 0.
  drain: 0.00015,
} as const;
// Generation order consumes the seeded random stream. Keep island order and repeated patches intact.
export const deposits = [
  { island: 0, neighbors: 3 },
  { island: 0, kind: 'shell', shore: true, wealth: [0.46], facing: 'farCenter' },
  { island: 0, kind: 'spring', shore: false, wealth: [0.6, 0.34] },
  { island: 0, kind: 'grove', shore: false, wealth: [0.62, 0.32] },
  { island: 0, kind: 'wellspring', shore: false, wealth: [0.58, 0.36] },
  { island: 1, neighbors: 6 },
  { island: 1, kind: 'shell', shore: true, wealth: [0.96], facing: 'homeCenter' },
  { island: 1, kind: 'shell', shore: true, wealth: [0.84] },
  { island: 1, kind: 'spring', shore: false, wealth: [0.92, 0.76] },
  { island: 1, kind: 'grove', shore: false, wealth: [0.95, 0.88, 0.7] },
  { island: 1, kind: 'wellspring', shore: false, wealth: [0.98, 0.86, 0.72] },
  { island: 2, kind: 'spring', shore: false, wealth: [1, 1, 0.95] },
  { island: 2, kind: 'shell', shore: true, wealth: [0.9] },
  { island: 3, kind: 'wellspring', shore: false, wealth: [1, 1, 0.95] },
  { island: 3, kind: 'grove', shore: false, wealth: [0.9] },
  { island: 4, kind: 'grove', shore: false, wealth: [1, 0.95] },
  { island: 4, kind: 'shell', shore: true, wealth: [1, 0.95] },
] as const satisfies readonly (
  | { island: number; neighbors: number }
  | { island: number; kind: PatchKind; shore: boolean; wealth: readonly number[]; facing?: 'homeCenter' | 'farCenter' }
)[];
