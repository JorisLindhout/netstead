import { countWord } from './numbers';
import { TUNING } from '../../config/economy';
// Each lesson follows a real construction order. Players can build ahead and
// return to the explanation, or skip the guide without changing objectives.
export const lessons = [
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
    `A Crew House adds ${countWord(TUNING.crewHouseCapacity)} bunks. Watch the new crew walk to open jobs.`,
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
