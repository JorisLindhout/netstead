# Simulation boundaries

`src/sim/world.ts` owns entity maps, IDs, map edits and the simulation clock. It delegates demolition and refunds to `demolition.ts` and span validation, routing and commissioning to `seaRoutes.ts`. Keep browser state and Three.js outside this layer. A subsystem receives the current world, updates it in place and imports the World type with a type-only import. Store durable fields on the world or its entities so save, undo and replay can see them.

## Order of operations

1. `World.tick(dt)` advances time in seconds unless the game is lost. It ages distance caches, reroutes queued goods when necessary, increments wait times and periodically calls `logistics.dispatch`.
2. `carriers.ts` advances deliveries. `logistics.ts` handles demand, supplies, item creation and arrivals. `routing.ts` owns paths on the physical graph.
3. Placement rules live in `placement.ts`. Power allocation precedes building production. Construction and upgrades run through `construction.ts`. `workforce.ts` then updates crew assignments, walks, work and rest. Sea construction and meters follow.
4. If play continues, `growth.tickTown` accumulates time and runs a one-second town update. It checks upgrades, advances incidents, computes service and then considers new plots. The order matters because upgrades see the previous service result and growth sees the latest spare capacity.
5. `service.ts` runs the service ledger, including income, reliability and history. `serviceGraph.ts` constructs the network. `serviceQuality.ts` prepares demand and evaluates satisfaction. `bandwidth.ts` finds backup paths and distributes capacity across competing requests. A digital fault can interrupt service while leaving physical routes open to crews and deliveries.

## Compatibility

- Keep seeded random streams, iteration order and equal-cost tie breaking stable. Rendering must never advance a simulation random stream.
- Use the typed events in `events.ts`. Emit an incident with its kind and the affected ID. `app/events.ts` formats the toast after the tick. For cable previews read `checkSpan().code`. Wording can change independently.
- Damage, outage and island specialty constants retain their original English save values. Change labels in `src/content/en/simulation.ts`. Keep the saved identifiers stable and use `causeLabel` or `specialtyLabel` for display.
- Check both existing saves and new runs. Run `node --import tsx scripts/parity-check.ts` to compare deterministic snapshots with the reference. Investigate any difference before replacing fixtures.
