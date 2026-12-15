import { TUNING } from '../../config/economy';
export const hintsCopy = {
  hint: {
    firstLink: 'Network → Link, then drag from the Hub’s Node (lower-right) onto open ground.',
    power: 'Power: Solar Panel by a Sunspot → Battery Works → Power Station. Link their Nodes.',
    hardware: 'Place a Sand Sifter near a Sand Dune. Link it to Glassworks and a Hardware Factory.',
    streams: 'Link a Recording Studio near an Idea Pool to an Editing Suite and a Broadcast Studio.',
    riot: `Crew riot. Joy stayed under ${TUNING.riotJoy}%.`,
    riotWarn: `Joy is under ${TUNING.riotJoy}%. Get Streams to the whole crew or they will riot.`,
    emptyJobs: `Buildings are sitting empty. A Crew House adds room for ${TUNING.crewHouseCapacity} crew.`,
    phones: 'Crew are glued to empty tablets. Get Streams moving.',
    lowPower: 'Running low on Power. More Batteries, another Power Station, or an upgrade.',
    congestion: 'Goods are congested at a Node. Split long Links with Nodes, or add a second route.',
    layingSpan: (copper: number, copperNeed: number, hw: number, hwNeed: number, pct: string) =>
      `Laying the Sea Cable — Copper ${copper}/${copperNeed}, Hardware ${hw}/${hwNeed}, ${pct}.`,
    dragSpan: 'Pick the Sea Cable tool and drag from a shore Node across the sea to the far island.',
    humming: 'Boot Key is humming. Lay a Sea Cable when you want a bigger crew and more work.',
    readySpan: 'Build a Copper Mine near a Copper Reef, then link it to a Cable Yard.',
    farEmpty: 'The new island has empty buildings. Link a Crew House to the empty workplaces.',
    farStreams: 'Get Streams across the Sea Cable so far-side crew can scroll on break.',
    stable: 'The wider network is stable. Rest here, or keep growing.',
    watch: 'Watch for congested Nodes and slowed buildings — that’s where to help.',
  },
};
