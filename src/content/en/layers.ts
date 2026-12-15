export const layers = {
  none: 'Natural colors',
  power: 'Gold producers · green supplied · red shortage',
  traffic: 'Blue idle · green active · red blocked',
  joy: 'Green content · red struggling',
  supply: 'Follow goods in gold. Inspect a building to focus its routes.',
  coverage: 'Green marks open building space',
  development: 'Find sites where clients can move in.',
  service: 'Compare the service reaching each client.',
  bandwidth: 'Find busy Links and spare capacity.',
  resilience: 'Check which Links have a backup route.',
  maintenance: 'Locate depots and damaged Links.',
  weather: 'See where weather affects your network.',
};

export const modes = { cozy: 'Cozy', standard: 'Standard', challenge: 'Challenge' };
export const layerNames: Record<keyof typeof layers, string> = {
  none: 'Off',
  power: 'Power',
  traffic: 'Traffic',
  joy: 'Joy',
  supply: 'Supply',
  coverage: 'Coverage',
  development: 'Development',
  service: 'Service',
  bandwidth: 'Bandwidth',
  resilience: 'Resilience',
  maintenance: 'Maintenance',
  weather: 'Weather',
};
