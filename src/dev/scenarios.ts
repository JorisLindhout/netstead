export const townDemos = [
  'village',
  'city',
  'congestion',
  'outage',
  'redundancy',
  'storm',
  'repair',
  'night',
  'metropolis',
] as const;

export const scenarios: readonly string[] = ['guide', 'home', 'wide', 'span', 'archipelago', 'riot', ...townDemos];
