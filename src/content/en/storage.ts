export const storageText = {
  maintenanceActive: 'Maintenance already active.',
  maintenanceCost: (price: number) => 'Need ' + price + ' credits for preventive maintenance.',
  missingClient: 'Client unavailable',
  repairComplete: 'Repair complete',
  recharging: 'Emergency supplies are recharging.',
  missingLink: 'Link unavailable',
  missingBuilding: 'Building unavailable',
  leave: 'Save failed. Leave this island anyway?',
  restart: 'Restart this island and erase its progress?',
  newIsland: 'Start a new island? Your current island will keep its last save.',
  recovered: 'Restored the last working backup of this island.',
} as const;
