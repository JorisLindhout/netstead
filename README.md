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
- `?demo=home|span|wide` — dev only: fast-forwards a scripted build (home chains, Span commissioned, or wider nest after the Span).

## How to play

- **Pan** — one-finger drag on empty ground (mouse: drag, or right/middle drag). **Zoom** — pinch or scroll.
- **Path** (Ways) — drag from a ring or a building along hexes. Let go on open land to drop a new ring.
- **Ring** — tap a path hex to split it. More rings means more carriers and more throughput.
- **Buildings** — pick one from a tab and tap a highlighted hex. Every building's door ring sits on its lower-right hex. Carriers bring Fittings to build it.
- **Look** — tap anything to inspect it, upgrade it (Heart and Bench), or clear it. `Esc` cancels a tool.
- **Deep Span** — build a Diver (near a Shell bed) and a Spanworks. Then use Span → Deep Span: drag from a shore ring across the Deep to the far land.

The chains are Warmth (Spring → Gatherer → Kiln → Heart), Softgoods (Grove → Picker → Loom → Bench), Murmur (Wellspring → Listener → Weaver → Hearth → Comfort for Neighbors), and Span (Shell → Diver → Pearlstrand → Spanworks).

## Code map

- `src/sim/` — simulation: map generation, the logistics graph, carriers, Warmth networks, meters. No rendering.
- `src/render/` — Three.js scene. Every glyph is built from primitives.
- `src/ui/hud.ts` — DOM overlay: meters, hint, tool strip, inspect sheet.
- `src/input.ts` — touch and mouse gestures.
- `src/defs.ts` — buildings, goods, and all tuning numbers.
