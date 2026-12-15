// Default names are written into each settlement. Restores retain the saved names.
export const islands = ['Boot Key', 'Bin Key', 'Lumen Key', 'Codec Key', 'Gain Key'] as const;

// Axial hexes. Changing the shape, spacing or draw order affects future seeds.
export const ARCHIPELAGO = {
  home: { q: 0, r: 0 },
  crossing: { q: 19, r: -3, variation: 2 },
  outer: [
    { q: 10, r: -26 },
    { q: 4, r: 22 },
    { q: 42, r: 10 },
  ],
  homeRadius: 6,
  crossingRadius: 6.6,
  outerRadius: 5.6,
  minGap: 5,
  homeClearance: 3,
  outerClearance: 1,
  reservation: 1,
  bounds: { top: -36, bottom: 30, left: -22, right: 56 },
  coast: [
    { k: 2, base: 0.06, range: 0.05 },
    { k: 3, base: 0.05, range: 0.05 },
    { k: 5, base: 0.02, range: 0.03 },
  ],
} as const;
