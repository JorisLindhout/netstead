# Netstead

A browser settlement game about keeping a little internet archipelago online. Build on a hex grid, connect doors, and watch carriers deliver everything from Batteries to Streams.

## Run locally

Use Node 20.19+ or 22.12+ and run `npm ci`, then `npm run dev`. Open [Netstead](http://localhost:5287/). For a loopback-only server use `npm run dev -- --host 127.0.0.1`.

- [Guided first island](http://localhost:5287/?demo=guide&seed=7)
- [Boot Key production](http://localhost:5287/?demo=home&seed=7)
- [First crossing](http://localhost:5287/?demo=span&seed=7)
- [Bin Key settlement](http://localhost:5287/?demo=wide&seed=7)
- [All five islands](http://localhost:5287/?demo=archipelago&seed=7)

These development scenarios skip construction time and never autosave. Normal sessions save in this browser every 20 seconds, when the tab is hidden, and on leaving. Open the menu to switch saves, restart the current seed or generate a new one. The bare URL resumes the most recently saved island, or starts a new one if there is no save. Use `?seed=123` for a specific map. Storage is local to the browser and origin. Clearing site data erases progress.

## Model gallery

Open [the gallery](http://localhost:5287/?gallery) to see the model previews without starting a settlement. Pick up to three model names and choose Compare. Drag to rotate, use the zoom buttons or Ctrl + scroll, and toggle Game size for the default camera scale. The activity selector previews construction, power shortages, empty inputs, full output and congestion on buildings. Idle shows crew checking their tablets. Choose Pit or Frame to inspect construction and use the Resources tab to switch between Rich, Okay and Thin deposits. Sites show a pit until 40% of the build time has elapsed, then a timber frame until completion. Upgrades add scaffolding to the current building.

The Hardware Factory and Power Station have three silhouettes each. Reaching tier 2 costs four Hardware and tier 3 costs six. An upgrade reserves that Hardware first, because a Hardware Factory cannot produce while it is shut down. Tier 3 runs at 2.6× speed with 3× power draw for the Hardware Factory, or 20 base Power per station with a 14-second battery cycle.

Building geometry lives in src/render/architecture.ts, crew and cargo in props.ts, and shared parts in kit.ts. Run `npm run export-models` after editing geometry. The game and gallery load the same GLBs. Motion runs in TypeScript using named pivots, so external editors show static meshes. Keep pivot names intact when editing an asset.

## First steps

1. Pick Link in Network and drag from the Hub to clear ground. Tap the objective card to review your next steps.
2. Place a Solar Panel by a Sunspot, then connect its lower-right door to your network. Carriers deliver Hardware. Build Battery Works and a Power Station to finish the chain.
3. Add Crew Houses for more crew. Place a Sand Sifter by a Sand Dune, then Glassworks and a Hardware Factory to replenish Hardware.
4. Connect a Recording Studio near an Idea Pool, an Editing Suite and a Broadcast Studio to feed the crew Streams.
5. Place a Copper Mine by a Copper Reef and connect a Cable Yard. Drag a Sea Cable from a connected shore Node over open sea to a vacant landing. Longer crossings cost more Copper and Hardware.
6. Build a backup route, serve three islands, then connect all five. Finish with 50 residents online and at least 90% each for Health and Service. Lumen Key makes Solar Panels 50% faster, Codec Key makes the Content chain 50% faster, and Gain Key gives Power Stations 50% more Power. Bin Key has rich deposits.

The first crossing unlocks the Data Center, Cooling Tower, Research Lab, Recycling Center, Satellite Station and Fiber Factory. Check their descriptions in the tool tray. A powered Satellite Station halves the chance that a long Sea Cable fouls.

## Controls

- Drag open ground to pan, pinch or scroll to zoom. Right or middle drag also pans. Escape cancels a tool. Keys 1–5 toggle the construction groups.
- Space pauses. Open Menu for speed (1×, 2×, 4×, ½×), sound, graphics, difficulty and saves. City and Metropolis demos start at ½×. A riot warning cancels fast-forward.
- Inspect a Node to select even a one-hex Link. Express costs two Hardware from a connected Hub or Warehouse. It doubles carrier speed, adds one cargo slot, and gives the route 2.5× bandwidth with lower latency. Cycle the priority button to favor a good. Set a Warehouse reserve to keep a chosen good nearby.
- Tap a shipment in an inspector to follow it. Pan to stop. Inspect a supplier to center it.
- The left dock has pause, network layers and the map. Menu holds Trends & construction plus settings. Tap the residents chip for Clients, or Incidents when something is wrong. Settlement Health meters live on the Island report tab. The map, reports and menu pause the simulation.
- Ctrl or Command Z rewinds to before an order, including elapsed simulation time. Add Shift to redo. The latest 12 orders are available during this session.

## Living Archipelago

Leave open lots within two tiles of a connected Node. Clients settle where that route can carry their peak demand, with 20% of capacity held back, and where neighbors are content. Satellite routes do not count. They build on real tiles, pay subscriptions, grow, and may leave after prolonged poor service. They can return once service recovers. Clearing a site before anyone moves in, or after they have left, is free. After that, relocation costs 5 credits per building level and upsets neighbors within two tiles.

Open the residents counter for Clients. It opens on Incidents when a fault, storm, or surge is active. Service measures current demand met, with a penalty for slow connections. Client uptime tracks the share of resident time online since tracking began, and slow connections count as online. Star a client, or favor a client type, to double its share of scarce bandwidth. Both together give four times the weight. Add capacity or connect a second route for a struggling client. A digital cut leaves the road open to carriers. Maintenance Depots repair land Links for 1 Hardware. Cable Yards repair sea crossings for 5 credits. Without a dispatched crew, the same repair still finishes, at a quarter of the speed.

Keep quiet land near homes for hospitals and universities. Each needs two adjacent tiles. A hospital wants nearby houses, and a university wants at least seven clients on the island. Look for helipads and observatories. Clearing either tile removes the whole campus.

Rain cuts local bandwidth by 15% and solar production by 25%. Fog cuts bandwidth by 10% and solar by 15%, and slows sea cargo and marine repairs by 35%. Storms can damage Links and Sea Cables, cut bandwidth by 40%, and cut solar by 45%. Heat cuts bandwidth by 25%. An uncooled Data Center or Broadcast Studio also loses 25% of its output. A working Cooling Tower within three tiles on the same network prevents that loss, and speeds nearby buildings that consume an input by 35%. In Incidents, spend 180 credits on Weather Station research at a working Maintenance Depot connected to the Hub. Warnings then run for 100 seconds instead of 45, while that depot is working. The first storm after a crossing still warns within 25 seconds.

Try [the repair demo](http://127.0.0.1:5287/?seed=7&demo=repair) to buy research and protection. Preventive maintenance lasts three minutes. It halves the chance of a fault and halves the downtime from storm damage. It costs 30 credits per 20 residents, with a 120-credit minimum. Emergency only uses a Satellite Station for clients with no land or cable route to a provider. Each powered station costs 2 credits per minute, or 0.5 in that mode. A station that is transmitting then adds 1.5 credits per minute.

Open Goals for reliability rewards. Stormproof pays 180 credits for keeping every resident online through a damaging storm, on a populated island, with at least 10 residents across the network. Five nines pays 300 credits when 99.999% of resident time stays online across a ten-minute window, with at least 50 residents the whole time. Dropping below 50 clears the window. Each reward pays once.

Compare [a single route](http://127.0.0.1:5287/?seed=7&demo=outage) with [a backup route](http://127.0.0.1:5287/?seed=7&demo=redundancy) during the same cut. Watch [a storm](http://127.0.0.1:5287/?seed=7&demo=storm) or explore [a metropolis](http://127.0.0.1:5287/?seed=7&demo=metropolis). Other development demos include village, city, congestion and night.

## Settlement health and recovery

Health combines Joy (50%), Power (20%), Flow (15%) and Staffing (15%). Open the Island report for details, or tap the Joy warning when it appears. Monitor power shortages and waste, idle routes, congestion, empty jobs and unused bunks.

Cozy has no riots, and satisfaction falls more slowly. Standard gives 90 seconds below 50% Joy. Challenge consumes satisfaction faster and allows 24 seconds. Halfway through the warning, production other than Streams slows to 70%. Restoring Joy drains accumulated unrest. At defeat the crew walk out and fires spread before the retry card appears. In development, preview the ending on an isolated Hub with `?demo=riot` or [watch a populated settlement riot](http://127.0.0.1:5287/?seed=7&demo=riot&town=1). Emergency relief restores supplies and morale. The cooldown is 60 seconds on Cozy, 300 on Standard, and 600 on Challenge.

## Engineering

- `npm run build` checks types and builds into dist. `npm run preview` serves the production build on port 5288.
- `npm run expansion` checks town growth, service allocation, outages, repairs, weather, reliability rewards, save replay and a seed 7 Standard campaign with ordinary construction and deliveries.
- `npm run sim` checks map generation for seeds 1–100, then ordinary openings, accelerated expansions, recovery, routing, demolition, history, serialization and the five-island objective. `NETSTEAD_STRESS=1 npm run sim` adds a synthetic grid that staffs at least 200 workers.
- `npm run balance -- 24` writes a filterable report to reports/balance.html for sequential map seeds. It observes accelerated scenarios, so milestone times differ from normal play.
- `npm run export-models` regenerates the GLBs from procedural geometry. Preserve any hand edits before running.
- src/sim contains the world, routing, production, power, service, weather and metrics. src/defs.ts defines recipes and tuning. src/session.ts handles commands and history. src/persistence.ts manages local slots.
- src/render contains Three.js models, scenes, coastal animation, network layers and camera tracking. src/ui contains objectives, HUD and diagnostics. src/controls.ts implements the side controls and reports. src/audio.ts synthesizes the soundtrack and effects.

[Original design notes](DESIGN.md) record the early concept and terminology. The playable game has evolved beyond that plan.

## Maintenance

See [Contributing](CONTRIBUTING.md), [Architecture](docs/ARCHITECTURE.md) and [Tests](docs/TESTING.md). Run `npm run check` and `npm run browser` before release.

On the development server open [Netstead studio](http://localhost:5287/?demo=guide&studio) to inspect design tokens, icons, English text, balance parameters, isolated scenarios and model animations. The individual views accept `&design`, `&icons`, `&copy`, `&balance`, `&scenarios` and `&animations` after `?demo=guide`. These views are read-only. The regular model gallery remains available through `?gallery`.
