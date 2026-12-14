# Netstead

A browser settlement game about keeping a little internet archipelago online. Build on a hex grid, connect doors, and watch carriers deliver everything from Batteries to Streams.

## Run locally

Use Node 22.12+ and run `npm ci`, then `npm run dev`. Open [Netstead](http://localhost:5287/). For a loopback-only server use `npm run dev -- --host 127.0.0.1`.

- [Home production](http://localhost:5287/?demo=home&seed=7)
- [First crossing](http://localhost:5287/?demo=span&seed=7)
- [Harbor settlement](http://localhost:5287/?demo=wide&seed=7)
- [All five islands](http://localhost:5287/?demo=archipelago&seed=7)

These development scenarios accelerate construction and never autosave. Normal sessions save in this browser every 20 seconds and on leaving. Open the menu to switch saves, restart the current seed or generate a new one. The bare URL resumes the most recently saved island. Use `?seed=123` for a specific map. Storage is local to the browser and origin. Clearing site data erases progress.

## Model gallery

Open [the gallery](http://localhost:5287/?gallery) to see the model previews without starting a settlement. Pick up to three model names and choose Compare. Drag to rotate, use the zoom buttons or Ctrl + scroll, and toggle Game size for the default camera scale. The activity selector previews construction, power shortages, empty inputs, full output and congestion on buildings. Idle shows crew checking their tablets. Choose Pit or Frame to inspect construction and use the Resources tab to switch between Rich, Okay and Thin deposits. Sites show a pit until 40% of the build time has elapsed, then a timber frame until completion. Upgrades add scaffolding to the current building.

The Hardware Factory and Power Station have three silhouettes each. Tier 2 costs four Hardware and tier 3 costs six. The Hardware Factory reserves available Hardware before shutting down. Tier 3 runs at 2.6× speed with 3× power draw for the Hardware Factory, or 20 base Power per station with a 14-second battery cycle.

Building geometry lives in src/render/architecture.ts, crew and cargo in props.ts, and shared parts in kit.ts. Run `npm run export-models` after editing geometry. The game and gallery load the same GLBs. Motion runs in TypeScript using named pivots, so external editors show static meshes. Keep pivot names intact when editing an asset.

## First steps

1. Pick Link in Network and drag from the Hub to clear ground. Tap the objective card to review your next steps.
2. Place a Solar Panel by a Sunspot, then connect its lower-right door to your network. Carriers deliver Hardware. Build Battery Works and a Power Station to finish the chain.
3. Add Crew Houses for more crew. Place a Sand Sifter by a Sand Dune, then Glassworks and a Hardware Factory to replenish Hardware.
4. Connect a Recording Studio near an Idea Pool, an Editing Suite and a Broadcast Studio to feed the crew Streams.
5. Place a Copper Mine by a Copper Reef and connect a Cable Yard. Drag a Sea Cable from a connected shore Node over open sea to a vacant landing. Longer crossings cost more Copper and Hardware.
6. Build a backup route, serve three islands, then connect all five. Finish with 50 residents online and at least 90% each for Health and Service. Sunreach boosts Solar Panels, Mosaic boosts Content production and Cinder boosts Power Stations. Harbor has rich deposits.

The first crossing unlocks the Data Center, Cooling Tower, Research Lab, Recycling Center, Satellite Station and Fiber Factory. Check their descriptions in the tool tray. A powered Satellite Station reduces delays on long crossings.

## Controls

- Drag open ground to pan, pinch or scroll to zoom. Right or middle drag also pans. Escape cancels a tool. Keys 1–5 toggle the construction groups.
- Space pauses. The speed chip cycles 1×, 2×, 4× and ½×. City and Metropolis demos start at ½×. A riot warning cancels fast-forward.
- Inspect a Node to select even a one-hex Link. Express costs two Hardware and doubles speed with one extra cargo slot. Cycle the priority button to favor a good. Set a Warehouse reserve to keep a chosen good nearby.
- Tap a shipment in an inspector to follow it. Pan to stop. Inspect a supplier to center it.
- Use the side controls for network layers, the map, production and construction reports, saves, graphics, difficulty and sound. Audio starts on the first interaction. The speaker button remembers your mute preference. The map and reports pause the simulation.
- Ctrl or Command Z rewinds to before an order, including elapsed simulation time. Add Shift to redo. The latest 12 orders are available during this session.

## Living Archipelago

Leave open land within two hexes of connected Nodes. Clients choose plots with spare bandwidth and satisfied neighbors. They build on real tiles, pay subscriptions, grow and may leave after prolonged poor service. Clear a site early for free, or pay to relocate an occupied client. Relocation upsets neighbors.

Open the residents counter to see Clients and Incidents. Service measures current demand met with a latency penalty. Client uptime tracks the share of resident time online since tracking began, including slow connections. Give a struggling client priority, add capacity or connect a second route. Digital cuts leave roads open to carriers. Maintenance Depots speed up land repairs and Cable Yards help at sea. Without funding, repairs take longer.

New clients check their peak demand against spare capacity along a route to a provider. Keep quiet land near homes for hospitals and universities, which need two adjacent tiles. Look for helipads and observatories. Clearing either tile removes the whole campus.

Rain, fog and storms reduce local solar production. Fog slows boats and marine repairs. During heat waves a working Cooler within three hexes on the same network protects Data Centers and streaming facilities. In Incidents, spend 180 credits on Weather Station research at a working Maintenance Depot connected to the Hub. Normal warnings increase from 45 to 100 seconds while the station operates. The first crossing still triggers a short warning.

Try [the repair demo](http://127.0.0.1:5287/?seed=7&demo=repair) to buy research and protection. Preventive maintenance lasts three minutes and costs 30 credits per 20 residents with a 120-credit minimum. Use Emergency only to reserve satellite service for clients cut off from terrestrial providers. Standby costs 0.5 credits per minute and transmission costs 2.

Open Goals for reliability rewards. Stormproof pays 180 credits for keeping everyone connected through a damaging storm on a populated island with at least 10 residents across the network. Five nines pays 300 credits for ten minutes of 99.999% client uptime with at least 50 residents. Each reward pays once.

Compare [a single route](http://127.0.0.1:5287/?seed=7&demo=outage) with [a backup route](http://127.0.0.1:5287/?seed=7&demo=redundancy) during the same cut. Watch [a storm](http://127.0.0.1:5287/?seed=7&demo=storm) or explore [a metropolis](http://127.0.0.1:5287/?seed=7&demo=metropolis). Other development demos include village, city, congestion and night.

## Settlement health and recovery

Health combines Joy (50%), Power (20%), Flow (15%) and Staffing (15%). Open Health for details. Monitor power shortages and waste, idle routes, congestion, empty jobs and unused beds.

Cozy has no riots. Standard gives 90 seconds below 50% Joy. Challenge consumes satisfaction faster and allows 24 seconds. Production slows halfway through the warning. Restoring Joy drains accumulated unrest. At defeat the crew walk out and fires spread before the retry card appears. In development, preview the ending on an isolated Hub with `?demo=riot` or [watch a populated settlement riot](http://127.0.0.1:5287/?seed=7&demo=riot&town=1). Emergency relief restores supplies and morale, with a cooldown of 60, 300 or 600 seconds respectively.

## Engineering

- `npm run build` checks types and builds into dist. `npm run preview` serves the production build on port 5288.
- `npm run expansion` checks town growth, service allocation, outages, repairs, weather, reliability rewards, save replay and a seed 7 Standard campaign with ordinary construction and deliveries.
- `npm run sim` checks 100 generated maps, ordinary openings, accelerated expansions, recovery, routing, demolition, history, serialization and the five-island objective. `NETSTEAD_STRESS=1 npm run sim` adds a synthetic 220-worker simulation benchmark.
- `npm run balance -- 24` writes a filterable report to reports/balance.html for sequential map seeds. It observes accelerated scenarios, so milestone times differ from normal play.
- `npm run export-models` regenerates the GLBs from procedural geometry. Preserve any hand edits before running.
- src/sim contains the world, routing, production, power and metrics. src/defs.ts defines recipes and tuning. src/session.ts handles commands and history. src/persistence.ts manages local slots.
- src/render contains Three.js models, scenes, coastal animation, network layers and camera tracking. src/ui contains objectives, HUD and diagnostics. src/controls.ts implements the side controls and reports. src/audio.ts synthesizes the soundtrack and effects.

[Original design notes](DESIGN.md) record the early concept and terminology. The playable game has evolved beyond that plan.
