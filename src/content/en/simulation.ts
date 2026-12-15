import type { ClientKind } from '../../sim/living';
import { countWord } from './numbers';
import { TUNING } from '../../config/economy';
import { NETWORK } from '../../config/network';
import { GOALS } from '../../config/progression';
export const alerts = {
  storm: 'Storm damage',
  cable: 'Cable wear',
  fiber: 'Fiber cut',
  power: 'Power outage',
  server: 'Server outage',
};
export { islands } from '../../config/islands';
export const specialties = {
  balanced: 'Balanced',
  rich: 'Rich deposits',
  solar: 'Solar',
  content: 'Content',
  geothermal: 'Geothermal',
};
const specialtyBonus = Math.round((TUNING.specialtyMultiplier - 1) * 100);
export const perks = {
  solar: specialtyBonus + '% faster Solar Panels',
  content: specialtyBonus + '% faster Content chain',
  geothermal: specialtyBonus + '% more Power from stations',
};
export const messages = {
  online: (name: string, perk: string) => name + ' online · ' + perk,
  surge: `Evening rush. Demand is up ${Math.round((NETWORK.surge - 1) * 100)}%.`,
  weather: (kind: string, name: string) => kind + ' moving across ' + name + '. Local bandwidth is reduced.',
  forecast: (kind: string, name: string) => kind + ' approaching ' + name,
  approaching: (message: string, seconds: number) => message + ' in ' + seconds + 's.',
  restored: (link: number) => 'Connection #' + link + ' restored.',
  damaged: (span: boolean, segment: number, backup?: boolean) =>
    (span ? 'Sea Cable' : 'Link') +
    ' #' +
    segment +
    ' down. ' +
    (backup ? 'Backup route available.' : 'Repairs underway.'),
  node: (node: number, remaining: number) => 'Node #' + node + ' restarting. Links offline for ' + remaining + 's.',
  outage: (cause: string, name: string, power: boolean, remaining: number) =>
    cause + ' on ' + name + '. ' + (power ? 'Nearby Nodes' : 'Local provider') + ' offline for ' + remaining + 's.',
  planned: (name: string, land: string) => name + ' planned on ' + land + ' · keep nearby Nodes online.',
  recycled: (n: number) => 'Recycled ' + n + ' Hardware.',
  upgrade: (cost: number) =>
    'Keep the Hardware Factory running until it and connected stores have ' + cost + ' Hardware available.',
  relocation: (price: number) => 'Need ' + price + ' credits to relocate these clients.',
  research: (cost: number) => 'Weather Station research costs ' + cost + ' credits.',
  fiberConditioned: (segment: number) => `Link #${segment} fiber conditioned by heavy traffic.`,
  fiberHardened: (segment: number) => `Link #${segment} fiber hardened by sustained load.`,
  roadPacked: (segment: number) => `Link #${segment} packed by freight traffic.`,
  roadPaved: (segment: number) => `Link #${segment} paved by heavy freight.`,
};
export const weatherName = { storm: 'Storm', heat: 'Heat wave', fog: 'Fog', rain: 'Rain' };
export const clientNames = {
  house: 'House',
  shop: 'Shop',
  office: 'Office',
  gaming: 'Gaming Café',
  studio: 'Creative Studio',
  hotel: 'Hotel',
  hospital: 'Hospital',
  university: 'University',
} as const satisfies Record<ClientKind, string>;
export const achievements = [
  { id: `settlers`, name: `First neighborhood`, goal: `Bring ${GOALS.first} residents online.` },
  { id: `growth`, name: `Small town`, goal: `Grow the population to ${GOALS.town}.` },
  {
    id: `metropolis`,
    name: `Metropolis`,
    goal: `Bring ${GOALS.metropolis.toLocaleString('en-US')} residents online at once.`,
  },
  { id: 'regional', name: 'Island hopping', goal: `Serve residents on ${countWord(GOALS.islands)} islands.` },
  { id: 'loop', name: 'Second way home', goal: 'Build a redundant Link with a backup route.' },
  { id: 'recovery', name: 'Back in business', goal: 'Complete a repair.' },
  { id: 'profitable', name: 'In the black', goal: 'Earn positive net income.' },
  {
    id: `reliable`,
    name: `Steady signal`,
    goal: `Keep service at ${GOALS.steady * 100}% or higher for ${countWord(GOALS.steadySeconds / 60)} minutes with ${GOALS.first} residents.`,
  },
  {
    id: 'stormproof',
    name: 'Stormproof',
    goal: `Keep everyone online through a damaging storm on a populated island with ${GOALS.first}+ residents across the network. Earn ${GOALS.stormReward} credits.`,
  },
  {
    id: 'nines',
    name: 'Five nines',
    goal: `Maintain ${100 - 100 / GOALS.uptimeDenominator}% uptime over ${countWord(GOALS.uptimeSeconds / 60)} minutes with ${GOALS.uptimeResidents}+ residents. Earn ${GOALS.uptimeReward} credits.`,
  },
] as const;

export const feedback = {
  regular: 'Select a regular Link.',
  hardware: `Bank ${TUNING.expressHardware} Hardware in a connected Hub or Warehouse.`,
  relief: 'Relief arrived. The crew rested and the Hub recharged.',
  advanced: 'Connect another island to unlock advanced buildings.',
  slowdown: 'Work slowdown. Restore Streams or call for relief.',
  researched: 'Weather Station already researched.',
  noDepot: 'Connect a working Maintenance Depot to the Hub first.',
  noClient: 'No client here',
  noPlot: 'No available plot',
  landing: 'Reserved for a cable landing',
  extraction: 'Reserved for resource extraction',
  spare: 'Needs spare bandwidth and a low-latency route',
  nearby: 'Needs a connected Node nearby',
  unhappy: 'Nearby clients need better service',
  industry: 'Nearby industry limits housing',
  viable: 'Within reach of a Node with spare capacity',
} as const;
