import { copy } from '../copy';
import { BUILDINGS, type BuildingKind, type Family } from '../defs';
export type ToolId = 'look' | 'path' | 'junction' | 'clear' | 'span' | BuildingKind;

const TRAY_LABEL: Partial<Record<BuildingKind, string>> = {
  depot: copy.shortDepot,
};

export function toolInfo(id: ToolId): { label: string; cost?: number } {
  if (id in copy.tools) return { label: copy.tools[id as keyof typeof copy.tools] };
  const def = BUILDINGS[id as BuildingKind];
  return { label: TRAY_LABEL[id as BuildingKind] ?? def.name, cost: def.cost };
}

export const GROUPS: { id: keyof typeof copy.groups; label: string; family: Family; tools: ToolId[] }[] = [
  { id: 'ways', label: copy.groups.ways, family: 'network', tools: ['path', 'junction', 'cache', 'depot', 'clear'] },
  { id: 'power', label: copy.groups.power, family: 'power', tools: ['solarPanel', 'batteryWorks', 'powerStation'] },
  { id: 'soft', label: copy.groups.soft, family: 'hardware', tools: ['sifter', 'glassworks', 'workshop'] },
  {
    id: 'neighbors',
    label: copy.groups.neighbors,
    family: 'users',
    tools: ['recorder', 'editor', 'streamer', 'hotspot'],
  },
  { id: 'span', label: copy.groups.span, family: 'cable', tools: ['diver', 'cableYard', 'span'] },
];

export const ADVANCED: Partial<Record<Family, ToolId[]>> = {
  network: ['lab'],
  power: ['cooler'],
  hardware: ['fiberworks', 'recycler'],
  users: ['datacenter'],
  cable: ['satellite'],
};
