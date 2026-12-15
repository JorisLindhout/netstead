# Netstead architecture

Start at `src/entry.ts`. The normal path loads `main.ts`, which opens an island, connects input to session commands and starts the fixed-step loop in `app/loop.ts`. `app/autosave.ts` handles lifecycle saves. The model gallery has its own entry. Studio pages load only in Vite development.

## Follow a game action

1. Gestures in `input.ts` feed `controls.ts`. Tools use the IDs registered in `ui/tools.ts`. A preview should never spend inventory.
2. `session.ts` applies typed commands and maintains history. `sim/world.ts` owns the world and update order. See [simulation](SIMULATION.md) for the subsystems and [balancing](BALANCING.md) for tuning.
3. `sim/events.ts` describes the event queue. `app/events.ts` dispatches the completed tick batch to sound, incident status and notification listeners in order. Events added during dispatch wait for the next frame. Storm achievements observe incidents synchronously on the simulation clock. After the tick, repair crews, weather audio, reports and the status chip consume the same incidents. Ongoing effects reconcile with world state after undo or restore. Consumers use incident kinds and entity IDs. Some cause IDs look like English because they are stored in old saves. Use `causeLabel` to display them. Keep event order stable.
4. The HUD coordinates the build tray, inspector, end screen and objective presenter. `ui/objectivePresenter.ts` owns the guide, unread state and docking. `ui/settings.ts` and `ui/islandReport.ts` own their respective panel content. The renderer composes terrain, links, sea cables and residents. The building scene owns mesh creation, tier replacement and activity transitions. Shared transforms live in `render/coordinates.ts`. Never drive a simulation step from an animation.
5. Persistence uses the same codec as command history. The storage adapter owns browser keys and recovery. See [save format](SAVE_FORMAT.md) before adding a field.

## Dependency rules

- Keep the simulation and configuration free of browser APIs and Three.js. Prefer type imports for references back to World. Run the headless tests to catch accidental module initialization dependencies. Use `sim/numeric.ts` for powers, exponentials and trigonometry, because the engine's versions round differently per CPU architecture.
- Put balance parameters in `src/config`, game vocabulary in `src/content/en`, and visual constants in `src/design`. Keep domain identifiers stable when editing a label. See the [content guide](CONTENT_GUIDE.md) and [design system](DESIGN_SYSTEM.md).
- Keep demo construction separate from real saves. Register a new isolated scenario in `dev/scenarios.ts` and supply its builder in `dev/town.ts` or `dev/autobuild.ts`. A town scenario needs an initial camera focus.
- See [testing](TESTING.md) for regression fixtures and [performance](PERFORMANCE.md) for budgets.
