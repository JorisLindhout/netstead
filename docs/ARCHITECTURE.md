# Netstead architecture

Start at `src/entry.ts`. The normal path loads `main.ts`, which opens an island, connects input to session commands and advances the game loop. The model gallery has its own entry. Studio pages load only in Vite development.

## Follow a game action

1. Gestures in `input.ts` feed `controls.ts`. Tools use the IDs registered in `ui/tools.ts`. A preview should never spend inventory.
2. `session.ts` applies typed commands and maintains history. `sim/world.ts` owns the world and update order. See [simulation](SIMULATION.md) for the subsystems and [balancing](BALANCING.md) for tuning.
3. `sim/events.ts` describes the event queue. Consumers use incident kinds and entity IDs. Some cause IDs look like English because they are stored in old saves. Use `causeLabel` to display them. Keep event order stable.
4. The HUD, inspector, guide and network report read state. The renderer composes terrain, links, sea cables and residents. Shared transforms live in `render/coordinates.ts`. Never drive a simulation step from an animation.
5. Persistence uses the same codec as command history. The storage adapter owns browser keys and recovery. See [save format](SAVE_FORMAT.md) before adding a field.

## Dependency rules

- Keep the simulation and configuration free of browser APIs and Three.js. Prefer type imports for references back to World. Run the headless tests to catch accidental module initialization dependencies.
- Put balance parameters in `src/config`, game vocabulary in `src/content/en`, and visual constants in `src/design`. Keep domain identifiers stable when editing a label. See the [content guide](CONTENT_GUIDE.md) and [design system](DESIGN_SYSTEM.md).
- Keep demo construction separate from real saves. Register a new isolated scenario in `dev/scenarios.ts` and supply its builder in `dev/town.ts` or `dev/autobuild.ts`. A town scenario needs an initial camera focus.
- See [testing](TESTING.md) for regression fixtures and [performance](PERFORMANCE.md) for budgets.
