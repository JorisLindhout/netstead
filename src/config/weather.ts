export const WEATHER = {
  bandwidthLoss: { storm: 0.4, heat: 0.25, rain: 0.15, fog: 0.1 },
  solarRate: { rain: 0.75, storm: 0.55, fog: 0.85, heat: 1 },
  heatRate: 0.75,
  coolingRadius: 3,
  fogRate: 0.65,
  research: 180,
  lead: 45,
  extendedLead: 100,
  firstWarning: 25,
} as const;
