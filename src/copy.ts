import type { BuildingKind, Good, PatchGrade, PatchKind } from './defs';

/** Player-facing text. Change wording here; game ids in defs.ts stay the same. */
export const copy = {
  title: 'Netstead',

  goods: {
    charge: 'Charge',
    battery: 'Battery',
    silica: 'Silica',
    fiber: 'Fiber',
    hardware: 'Hardware',
    bits: 'Bits',
    content: 'Content',
    streams: 'Streams',
    copper: 'Copper',
  } satisfies Record<Good, string>,

  patches: {
    spring: 'Sunspot',
    grove: 'Sand Dune',
    wellspring: 'Idea Pool',
    shell: 'Copper Reef',
  } satisfies Record<PatchKind, string>,

  patchGrades: {
    rich: 'Rich',
    okay: 'Okay',
    thin: 'Thin',
  } satisfies Record<PatchGrade, string>,

  patchFlows: {
    rich: 'stream',
    okay: 'flow',
    thin: 'trickle',
  } satisfies Record<PatchGrade, string>,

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
      blurb: 'Houses 3 more crew. Link it to workplaces so they can walk to their jobs.',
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
      blurb: 'Dispatches a repair truck to damaged Links. Each repair uses 1 Hardware.',
    },
    diver: {
      name: 'Copper Mine',
      blurb: 'Drills into a nearby Copper Reef. Send the Copper to a Cable Yard or Fiber Factory.',
    },
    cableYard: {
      name: 'Cable Yard',
      blurb: 'Lays Sea Cables with Copper, Hardware and 6 Power. Dispatches repair boats for 5 credits.',
    },
    datacenter: {
      name: 'Data Center',
      blurb: 'Produces three Streams per Content and provides local bandwidth. Uses 4 Power.',
    },
    cooler: {
      name: 'Cooling Tower',
      blurb: 'Speeds up nearby processors by 35%.',
    },
    lab: {
      name: 'Research Lab',
      blurb: 'Uses Content every 30 seconds to double Link capacity across this network.',
    },
    recycler: {
      name: 'Recycling Center',
      blurb: 'Recovers half the Hardware from buildings cleared on this network.',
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
    blurb: 'Joy stayed under 50%. The crew walked out and set the settlement ablaze.',
    retry: 'Retry this island',
  },

  toast: {
    dragLink: 'Drag from the Hub’s Node (lower-right) onto open ground.',
    dragSpan: 'Drag from a shore Node across the sea to the far island.',
    spanPlanned: 'Sea Cable planned. Feed the Cable Yard Copper and Hardware.',
    crewMovedIn: (n: number) => `${n} crew moved in.`,
    spanLandingLost: 'The Sea Cable’s landing spot got built over. Lay it again.',
    spanLive: 'The Sea Cable is live. Build Crew Houses so crew can work the new island.',
    riotWarning: (line: number) => `Joy is below ${line}%. The crew will riot if this lasts.`,
  },

  place: {
    cantPlace: 'That can’t be placed.',
    needLand: 'Buildings need land.',
    islandOffline: 'That island is offline — lay a Sea Cable to it first.',
    patchHex: (patch: string) => `That tile is a ${patch}.`,
    hexTaken: 'That tile is taken.',
    tooClose: 'Leave one tile of space between buildings.',
    needDoorLand: 'Needs open land on its lower-right for a door.',
    doorTaken: 'That door Node already serves a building.',
    doorOnSpan: 'Can’t put a door on a Sea Cable.',
    needPatch: (patch: string, reach: number) =>
      `Needs a ${patch} within ${reach} tile${reach === 1 ? '' : 's'}.`,
    nodesNeedLand: 'Nodes go on land that’s online.',
    nodeExists: 'There’s already a Node here.',
    cantSplitSpan: 'Can’t split a Sea Cable.',
    dragFurther: 'Drag a little further.',
    linksStep: 'Links step tile by tile.',
    linksNoLoop: 'Links can’t cross themselves.',
    linksNeedEnds: 'Links must end on a Node or open land.',
    linkBlocked: 'Link is blocked.',
    linkLoops: 'Link loops back on itself.',
    needShoreNode: 'Start a Sea Cable from a Node on the shore.',
    notShore: 'That Node isn’t on the shore.',
    landOnIsland: 'Land the Sea Cable on an island across the sea.',
    mustCrossSea: 'Sea Cables cross the sea to another island.',
    spanTooFar: 'Too far for one Sea Cable.',
    spanOpenSea: 'A Sea Cable runs only under open sea.',
    farEndOpen: 'The far end needs open land.',
    spanBusy: 'A Sea Cable is already being laid.',
    needSpanworks: 'Build a Cable Yard on this network first.',
    cantUpgrade: 'Can’t upgrade that now.',
    nothingToClear: 'Nothing to clear there.',
    hubStays: (name: string) => `The ${name} stays.`,
    hubDoor: (name: string) => `That Node is the ${name}’s door.`,
  },

  inspect: {
    beingBuilt: 'Being built',
    upgrading: 'Upgrading',
    linkToNetwork: ' · link its Node to the network',
    buildNeed: (verb: string, good: string, got: number, need: number, note: string) =>
      `${verb} — ${good} ${got}/${need}${note}`,
    scaffolding: 'digging foundations',
    raisingWalls: 'framing and roofing',
    fittingOut: 'fitting out',
    buildProgress: (verb: string, stage: string, pct: string) => `${verb} — ${stage} ${pct}`,
    finishedLink: 'Finished — link its Node so crew can walk here.',
    finishedComing: 'Finished — crew is on the way.',
    finishedNoCrew: 'Finished — no spare crew. Build a Crew House.',
    finishedWaiting: 'Finished — waiting for crew.',
    crewWantsStreams: ' · crew wants Streams',
    heartOnline: (power: number, batteries: number, slack: string) =>
      `Online · +${power} Power · Batteries ${batteries}${slack}`,
    heartOffline: 'Offline — needs Batteries',
    storeStock: (goods: string, charge: number) => `${goods} · Power banked ${charge}`,
    empty: 'Empty',
    lodgingWaiting: (bunks: number) => `${bunks} bunks · waiting for crew to move in`,
    lodgingHome: (here: number, bunks: number, atHome: number) => `${here}/${bunks} crew bunk here · ${atHome} at home`,
    lodgingAtWork: (here: number, bunks: number) => `${here}/${bunks} crew bunk here · they’re at work`,
    spanworksReady: 'Ready. Pick the Sea Cable tool and drag from a shore Node.',
    spanworksLaying: (pct: string, copper: number, copperNeed: number, hw: number, hwNeed: number, slow: string) =>
      `Laying the Sea Cable ${pct} · Copper ${copper}/${copperNeed} · Hardware ${hw}/${hwNeed}${slow}`,
    slowedPower: ' · slowed, short on Power',
    offlineLink: 'Offline — link its Node to the network.',
    noPower: 'No Power — can’t work',
    working: 'Working',
    workingSlowed: (why: string) => `Working (slowed — ${why})`,
    shortOnPower: 'short on Power',
    crewScrolling: 'crew scrolling',
    pilingUp: (good: string) => `${good} piling up — nothing needs it`,
    waitingFor: (good: string) => `Waiting for ${good}`,
    phoneBreak: 'Crew on a tablet break',
    resting: 'Resting',
    node: 'Node',
    buildingNode: (name: string) => `${name}’s Node`,
    goodsQueued: (n: number) => `${n} goods queued`,
    congested: ' — getting congested',
    nodeClear: 'Clear',
    clear: 'Clear',
    nodeBlurb: 'Goods hop between carriers here. Split long Links with more Nodes so more carriers can help.',
    seaCable: 'Sea Cable',
    link: 'Link',
    carrierWaiting: 'Carrier waiting — the next Node is full',
    cableFouled: 'Cable fouled — waiting it out',
    carrierPhone: 'Carrier on a tablet break',
    carrierFetchSlow: 'Carrier fetching · slowed, wants Streams',
    carryingSlow: (goods: string) => `Carrying ${goods} · slowed, wants Streams`,
    goodsFallback: 'goods',
    carrierResting: 'Carrier resting',
    carrierFetching: 'Carrier fetching',
    carrying: (goods: string) => `Carrying ${goods}`,
    spanBlurb: 'A big cable under the sea. Longer ones foul more often.',
    linkBlurb: (len: number) => `${len} ${len === 1 ? 'tile' : 'tiles'}, one carrier.`,
    patchStatus: (grade: string, flow: string, good: string) => `${grade} — a ${flow} of ${good}`,
    patchBlurb: (building: string, reach: number) =>
      `Place a ${building} within ${reach} tile${reach === 1 ? '' : 's'}.`,
  },

  hint: {
    firstLink: 'Network → Link, then drag from the Hub’s Node (lower-right) onto open ground.',
    power: 'Power: Solar Panel by a Sunspot → Battery Works → Power Station. Link their Nodes.',
    hardware: 'Place a Sand Sifter near a Sand Dune. Link it to Glassworks and a Hardware Factory.',
    streams: 'Link a Recording Studio near an Idea Pool to an Editing Suite and a Broadcast Studio.',
    riot: 'Crew riot. Joy stayed under 50%.',
    riotWarn: 'Joy is under 50%. Get Streams to the whole crew or they will riot.',
    emptyJobs: 'Buildings are sitting empty. A Crew House adds room for 3 crew.',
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
