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

## Code map

- `src/sim/` — simulation: map generation, the logistics graph, carriers, Power networks, meters. No rendering.
- `src/render/` — Three.js scene. Every glyph is built from primitives.
- `src/ui/hud.ts` — DOM overlay: meters, hint, tool strip, inspect sheet.
- `src/input.ts` — touch and mouse gestures.
- `src/defs.ts` — buildings, goods, and all tuning numbers.
