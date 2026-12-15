import { multiply } from './numbers';
import { countWord } from './numbers';
import { MAINTENANCE } from '../../config/network';
import { TUNING } from '../../config/economy';
import type { BuildingKind } from '../../defs';
export const buildingsCopy = {
  buildings: {
    hub: {
      name: 'Hub',
      blurb: 'Your home base. Stores goods, keeps a little Power, and has bunks for a few Crew.',
    },
    cache: {
      name: 'Warehouse',
      blurb: 'Keeps spare goods close by and banks a little spare Power.',
    },
    hotspot: {
      name: 'Crew House',
      blurb: `Houses ${TUNING.crewHouseCapacity} more crew. Link it to workplaces so they can walk to their jobs.`,
    },
    solarPanel: {
      name: 'Solar Panel',
      blurb: 'Soaks up Charge from a nearby Sunspot.',
    },
    batteryWorks: {
      name: 'Battery Works',
      blurb: 'Packs Charge into Batteries.',
    },
    powerStation: {
      name: 'Power Station',
      blurb: 'Drains Batteries to power everything on its network.',
    },
    sifter: {
      name: 'Sand Sifter',
      blurb: 'Sifts Silica from a nearby Sand Dune.',
    },
    glassworks: {
      name: 'Glassworks',
      blurb: 'Draws Silica into glass Fiber.',
    },
    workshop: {
      name: 'Hardware Factory',
      blurb: 'Turns Fiber into Hardware for building and upgrading.',
    },
    recorder: {
      name: 'Recording Studio',
      blurb: 'Captures Bits from a nearby Idea Pool.',
    },
    editor: {
      name: 'Editing Suite',
      blurb: 'Edits Bits into Content.',
    },
    streamer: {
      name: 'Broadcast Studio',
      blurb: 'Broadcasts Content as Streams for crew on break.',
    },
    depot: {
      name: 'Maintenance Depot',
      blurb: `Dispatches a repair truck to damaged Links. Each repair uses ${MAINTENANCE.truckCost} Hardware.`,
    },
    diver: {
      name: 'Copper Mine',
      blurb: 'Drills into a nearby Copper Reef. Send the Copper to a Cable Yard or Fiber Factory.',
    },
    cableYard: {
      name: 'Cable Yard',
      blurb: `Lays Sea Cables with Copper, Hardware and ${TUNING.cableYardPower} Power. Dispatches repair boats for ${MAINTENANCE.boatCost} credits.`,
    },
    datacenter: {
      name: 'Data Center',
      blurb: `Produces ${countWord(TUNING.datacenterBatch)} Streams per Content and provides local bandwidth. Uses ${TUNING.datacenterPower} Power.`,
    },
    cooler: {
      name: 'Cooling Tower',
      blurb: `Speeds up nearby processors by ${Math.round((TUNING.coolerMultiplier - 1) * 100)}%.`,
    },
    lab: {
      name: 'Research Lab',
      blurb: `Uses Content every ${TUNING.labDuration} seconds to ${multiply(TUNING.labLoad)} Link capacity across this network.`,
    },
    recycler: {
      name: 'Recycling Center',
      blurb: `Recovers ${TUNING.recyclerRefund === 0.5 ? 'half' : TUNING.recyclerRefund * 100 + '% of'} the Hardware from buildings cleared on this network.`,
    },
    satellite: {
      name: 'Satellite Station',
      blurb: 'Reduces cable delays and supplies emergency wireless service.',
    },
    fiberworks: {
      name: 'Fiber Factory',
      blurb: 'Turns Copper into Fiber.',
    },
    neighbor: {
      name: 'Crew',
      blurb: 'Walks to a finished building, works, and scrolls on break.',
    },
  } satisfies Record<BuildingKind, { name: string; blurb: string }>,
};
