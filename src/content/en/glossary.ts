import type { Client } from '../../sim/living';
import type { Building } from '../../sim/world';

export const clientStatus: Record<Client['status'] | 'survey' | 'building', string> = {
  survey: 'survey',
  building: 'building',
  excellent: 'excellent',
  good: 'good',
  slow: 'slow',
  unstable: 'unstable',
  offline: 'offline',
  abandoned: 'abandoned',
};
export const buildingStatus: Record<Building['state'], string> = {
  active: 'active',
  empty: 'empty',
  site: 'site',
  upgrading: 'upgrading',
};
