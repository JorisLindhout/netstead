import { BUILDINGS, GOOD_NAMES } from '../defs';
import type { World } from '../sim/world';
import { chain, type Objective } from './objectives';
import type { ToolId } from './hud';

// Each lesson follows a real construction order. Players can build ahead and
// return to the explanation, or skip the guide without changing objectives.
const lessons = [
  [
    'First neighbors',
    'Bring the island online',
    'Our Hub has internet, but nobody can reach it. A Link gives carriers a road and nearby homes a connection.',
    'Leave open lots near the new Node. Families can move in and pay for service.',
  ],
  [
    'Power',
    'Catch the sunlight',
    'The Hub runs on a starter supply. Build a Solar Panel beside a glowing Sunspot to collect Charge.',
    'Watch for Charge at the panel. The next workshop will pack it into Batteries.',
  ],
  [
    'Power',
    'Store the Charge',
    'The grid needs stored energy. Place Battery Works near the panel to keep deliveries short.',
    'Carriers can now take Charge to Battery Works and bring Batteries out.',
  ],
  [
    'Power',
    'Light up the grid',
    'A Power Station drains Batteries to run every connected workplace. Build it near Battery Works.',
    'Follow a Battery to the station. A steady supply keeps production moving.',
  ],
  [
    'Crew',
    'Make room for workers',
    'We need more hands to build our own supplies. Give the crew a home close to their jobs.',
    'A Crew House adds three bunks. Watch the new crew walk to open jobs.',
  ],
  [
    'Hardware',
    'Build with local sand',
    'Each site uses some of our starting Hardware. Put a Sand Sifter near a dune to start replacing it.',
    'The sifter extracts Silica. Next we’ll turn those grains into glass Fiber.',
  ],
  [
    'Hardware',
    'Draw glass Fiber',
    'Build Glassworks near the sifter so carriers can deliver Silica without a long walk.',
    'Glassworks turns Silica into Fiber. Look for bundles leaving its door.',
  ],
  [
    'Hardware',
    'Replace our supplies',
    'A Hardware Factory turns Fiber into the parts we spend on construction. Build one near Glassworks.',
    'Carriers can refill the Hub or supply a building site directly. Watch the Hardware count.',
  ],
  [
    'Crew',
    'Staff the studios',
    'Our next industry needs three workers. Place another Crew House near open land for studios.',
    'The new bunks let us hire people to make and broadcast shows.',
  ],
  [
    'Entertainment',
    'Record island stories',
    'The crew wants something to watch on breaks. Place a Recording Studio near an Idea Pool.',
    'Recordings leave as Bits. An editor can assemble them into a show.',
  ],
  [
    'Entertainment',
    'Cut the show',
    'Build an Editing Suite close to the recording crew. Short trips keep the supply of Bits steady.',
    'The editors turn Bits into Content. One more step gets it onto screens.',
  ],
  [
    'Entertainment',
    'Go on air',
    'Build a Broadcast Studio to send shows to the crew and add bandwidth for residents.',
    'Streams keep crew happy on their breaks. Watch for deliveries to homes and jobs.',
  ],
  [
    'Across the sea',
    'Recruit a cable crew',
    'The other islands are still out of reach. Give the miners and cable crew a place to live.',
    'The new crew can walk along your Links to reach jobs by the coast.',
  ],
  [
    'Across the sea',
    'Find Copper',
    'Sea Cables need Copper. Build a Copper Mine beside a reef and leave space for a coastal route.',
    'The mine can now supply Copper for the first crossing.',
  ],
  [
    'Across the sea',
    'Build the Cable Yard',
    'The yard combines Copper, Hardware and Power to lay a cable across open water.',
    'Choose Sea Cable and drag from a shore Node to another island. Leave space there for residents.',
  ],
] as const;

export function lesson(w: World, goals: Objective[], tool: ToolId) {
  const index = w.living.guideStep;
  if (index === undefined || index < 0 || index >= lessons.length) return;
  const goal = goals[index];
  const [chapter, title, why, effect] = lessons[index];
  const kind = chain[index - 1] ?? 'hub';
  const buildings = [...w.buildings.values()];
  const hub = buildings.find((b) => b.kind === 'hub')!;
  const same = buildings.filter((b) => b.kind === kind);
  const needed = index ? chain.slice(0, index).filter((k) => k === kind).length : 1;
  const connected = same.filter((b) => w.compOf(b.door) === w.compOf(hub.door));
  const target = goal.done
    ? connected[needed - 1]
    : same.length >= needed
      ? same.find((b) => !connected.includes(b))
      : undefined;
  const site = goal.done && target?.state === 'site';
  const placing = !goal.done && goal.tool === tool;
  const route = goal.tool === 'path';
  let description: string = why;
  let status = '';
  let action = route ? 'Draw Link' : 'Place ' + BUILDINGS[kind].name;
  if (goal.done && target) {
    description = effect;
    action = index === lessons.length - 1 ? 'Explore' : 'Next';
    const output = BUILDINGS[kind].output;
    if (site) {
      description =
        target.got < target.need
          ? 'Watch the carriers bring Hardware along your Link. The crew needs every part before work begins.'
          : 'Look for the wooden frame. Once it’s up, the crew can finish the building.';
      status =
        target.got < target.need
          ? 'Hardware delivered · ' + target.got + ' / ' + target.need
          : 'Construction · ' + Math.floor(target.buildProgress * 100) + '%';
      action = '';
    } else if (index === 0)
      status = w.living.population
        ? w.living.online + ' residents online'
        : w.living.clients.size
          ? 'First neighbors building'
          : 'Connected · waiting for neighbors';
    else if (target.state === 'empty') status = 'Built · waiting for crew';
    else if (output)
      status = w.produced[output]
        ? GOOD_NAMES[output] + ' produced · ' + w.produced[output]
        : target.working
          ? 'First batch · ' + Math.floor(target.progress * 100) + '%'
          : 'Waiting for the first batch';
    else if (kind === 'hotspot') status = 'Crew living here · ' + w.occupantsOf(target.id) + ' / 3';
    else if (kind === 'powerStation') status = target.working ? 'Generating power' : 'Waiting for Batteries';
    else status = 'Cable Yard connected';
  } else if (route) {
    if (index)
      description =
        'The site needs Hardware. Drag from its door to a Node or Link on the Hub network so carriers can reach it.';
    else if (placing)
      description =
        'Drag from the small Node just below and right of the Hub to open ground. Leave room on either side for homes.';
  } else if (placing) {
    description = BUILDINGS[kind].blurb + ' Tap a highlighted tile. Leave its door facing open ground.';
  }
  return {
    index,
    chapter,
    title,
    description,
    status,
    action: placing ? '' : action,
    target: target?.id ?? (index === 0 ? hub.id : undefined),
    goal,
    total: lessons.length,
  };
}
