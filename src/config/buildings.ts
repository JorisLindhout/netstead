import type { BuildingKind, BuildingDef } from '../defs';
import { TUNING } from './economy';
import { copy } from '../copy';

function named(kind: BuildingKind, rest: Omit<BuildingDef, 'name' | 'blurb'>): BuildingDef {
  const { name, blurb } = copy.buildings[kind];
  return { name, blurb, ...rest };
}

export const BUILDINGS: Record<BuildingKind, BuildingDef> = {
  hub: named('hub', { cost: 0, power: 0, capacity: 4, storeCap: 60, placeable: false }),
  cache: named('cache', { cost: 3, power: 0, storeCap: 30, placeable: true }),
  hotspot: named('hotspot', { cost: 2, power: 0, capacity: TUNING.crewHouseCapacity, placeable: true }),
  solarPanel: named('solarPanel', { cost: 2, output: 'charge', time: 6, patch: 'spring', power: 1, placeable: true }),
  batteryWorks: named('batteryWorks', {
    cost: 2,
    input: 'charge',
    output: 'battery',
    time: 6,
    power: 1,
    placeable: true,
  }),
  powerStation: named('powerStation', { cost: 3, input: 'battery', power: 0, upgradable: true, placeable: true }),
  sifter: named('sifter', { cost: 2, output: 'silica', time: 6, patch: 'grove', power: 1, placeable: true }),
  glassworks: named('glassworks', { cost: 2, input: 'silica', output: 'fiber', time: 6, power: 1, placeable: true }),
  workshop: named('workshop', {
    cost: 2,
    input: 'fiber',
    output: 'hardware',
    time: 8,
    power: 1,
    upgradable: true,
    placeable: true,
  }),
  recorder: named('recorder', { cost: 2, output: 'bits', time: 5, patch: 'wellspring', power: 1, placeable: true }),
  editor: named('editor', { cost: 2, input: 'bits', output: 'content', time: 6, power: 1, placeable: true }),
  streamer: named('streamer', { cost: 2, input: 'content', output: 'streams', time: 6, power: 1, placeable: true }),
  depot: named('depot', { cost: 3, power: 1, placeable: true }),
  diver: named('diver', { cost: 2, output: 'copper', time: 10, patch: 'shell', power: 1, placeable: true }),
  cableYard: named('cableYard', { cost: 5, power: TUNING.cableYardPower, placeable: true }),
  datacenter: named('datacenter', {
    cost: 6,
    input: 'content',
    output: 'streams',
    time: 9,
    batch: TUNING.datacenterBatch,
    power: TUNING.datacenterPower,
    placeable: true,
    advanced: true,
  }),
  cooler: named('cooler', { cost: 4, power: 2, placeable: true, advanced: true }),
  lab: named('lab', { cost: 5, input: 'content', time: TUNING.labDuration, power: 2, placeable: true, advanced: true }),
  recycler: named('recycler', { cost: 3, power: 1, placeable: true, advanced: true }),
  satellite: named('satellite', { cost: 6, power: 5, placeable: true, advanced: true }),
  fiberworks: named('fiberworks', {
    cost: 4,
    input: 'copper',
    output: 'fiber',
    time: 5,
    power: 1,
    placeable: true,
    advanced: true,
  }),
  neighbor: named('neighbor', { cost: 0, power: 0, placeable: false }),
};
