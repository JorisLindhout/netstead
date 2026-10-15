# Netstead

A cozy, Settlers II–souled browser game about growing a soft little network settlement. Design bible: [`DESIGN.md`](DESIGN.md).

## Run

```sh
npm install
npm run dev        # http://localhost:5287 (also on your LAN, for phones)
```

Other scripts:

```sh
npm run build      # typecheck + production build into dist/
npm run preview    # serve the build on :5288
npm run sim        # headless sim check across a few seeds
```

### URL options

- `?seed=123` — fixed map seed (otherwise random each load).
- `?demo=home|span|wide` — dev only: fast-forwards a scripted build (home chains, Sea Cable planned, or the wider network after the Sea Cable).

## How to play

- **Pan** — one-finger drag on empty ground (mouse: drag, or right/middle drag). **Zoom** — pinch or scroll.
- **Link** (Network tab) — drag from a Node or a building along hexes. Let go on open land to drop a new Node.
- **Node** — tap a Link hex to split it. More Nodes means more carriers and more throughput.
- **Buildings** — pick one from a tab and tap a highlighted hex. Every building's door Node sits on its lower-right hex. Carriers bring Hardware to build it.
- **Look** — tap anything to inspect it, upgrade it (Power Station and Workshop), or clear it. `Esc` cancels a tool.
- **Sea Cable** — build a Diver (near a Copper reef) and a Cable Yard. Then pick the Sea Cable tool and drag from a shore Node across the sea to the far island.

The chains:

- **Power:** Sunspot → Solar Panel → Battery Works → Power Station
- **Hardware:** Sand dune → Sifter → Glassworks → Workshop
- **Content:** Idea pool → Recorder → Editor → Streamer, which sends Streams to Users
- **Sea Cable:** Copper reef → Diver → Copper → Cable Yard

Code ids still use the original design names; the glossary in `DESIGN.md` maps them.

## Uptime and riots

The HUD shows four meters plus **Uptime**, a single score. Joy owns that number. Power, Flow, and Capacity are waste checks: cutting generation, laying unused Links, or leaving crew idle at home should show up even when Streams are fine.

Weights live in `TUNING` (`src/defs.ts`):

```
Uptime = 50% Joy + 20% Power + 15% Flow + 15% Capacity
```

### Joy

Average sat of **every** crew member — at a job, walking, or sitting at home. The bar reads 100% when that average is `joySatFull` (0.6). Home crew still need Streams, but they only snack on Hub / Hotspot stock above the warehouse reserve so they do not empty the chain. Idle people with full bars no longer pad the meter.

### Power

Demand is live draw plus a floor for every workplace you placed, so cutting generation still shows when shops are idle. The Hub is a **trickle** (`nestWarmth = 2`), enough to boot the first Solar Panel, not to run a settlement — you need a Power Station. Spare Batteries soften a shortfall a little. A plant that is generating far more than anyone uses sags the bar (idle generation).

### Flow

Congestion at Nodes and starved processors still hurt. So do unused Links (idle carriers while the network has work) and long average path length. Extra roads that nobody walks are not free Uptime.

### Capacity

Not just “jobs filled.” Empty workplaces, crew idle at home, and unused bunks each pull the bar down. A packed Hotspot with half the crew sitting on their phones is not 100% Capacity.

### Riot

The crew riot when **Joy** stays under 50% for 24 seconds (`riotJoy`, `riotGrace`). Uptime can still look okay if Power / Flow / Capacity are high — that is on purpose. The Uptime pill turns clay while Joy is under the line. A toast warns at the start of the countdown; after the grace period the overlay ends the island.

## Code map

- `src/sim/` — simulation: map generation, the logistics graph, carriers, Power networks, meters. No rendering.
- `src/render/` — Three.js scene. Every glyph is built from primitives.
- `src/ui/hud.ts` — DOM overlay: meters, hint, tool strip, inspect sheet.
- `src/input.ts` — touch and mouse gestures.
- `src/defs.ts` — buildings, goods, and all tuning numbers.
