import { TUNING } from '../../config/economy';
export const interfaceCopy = {
  title: 'Netstead',
  shortDepot: 'Depot',
  tools: {
    look: 'Look',
    path: 'Link',
    junction: 'Node',
    clear: 'Clear',
    span: 'Sea Cable',
  },

  groups: {
    ways: 'Network',
    power: 'Power',
    soft: 'Hardware',
    neighbors: 'Crew',
    span: 'Sea Cable',
  },

  meters: {
    joy: 'Joy',
    power: 'Power',
    flow: 'Flow',
    capacity: 'Staffing',
  },

  hud: {
    uptime: 'Settlement Health',
    hardwareTitle: 'Hardware in your Hub and Warehouses',
    hardwareCount: (n: number) => String(n),
    done: 'Done',
    close: 'Close',
    upgrade: (cost: number) => `Upgrade ◆${cost}`,
  },

  end: {
    kicker: 'Joy collapsed',
    title: 'Crew riot',
    blurb: `Joy stayed under ${TUNING.riotJoy}%. The crew walked out and set the settlement ablaze.`,
    retry: 'Retry this island',
  },
};
