# Balance settings

The shared tables live in `src/config`. `src/defs.ts` continues to expose building definitions, tuning and starting stock. The table below gives the first place to look for a rule.

| File | Settings |
| --- | --- |
| buildings.ts | Hardware costs, recipes, production seconds, power, capacity and upgrade eligibility |
| economy.ts | Starting inventory, tiers, travel, sea construction, specialty bonuses, morale and uptime weights |
| clients.ts | Client plans, growth timing, satisfaction thresholds, relocation and starting credits |
| network.ts | Link and provider throughput in Mbps, latency in ms, upkeep in credits per minute, quality thresholds and repairs |
| resources.ts | Seeded patch order, initial wealth, grade thresholds, depletion and yield |
| workforce.ts | Crew walking, morale, phone use and emergency supplies |
| incidents.ts | Repair times, exposure weights, front movement, failure selection and peak timing |
| weather.ts | Bandwidth loss, production and repair multipliers, research and forecast lead times |
| difficulty.ts | Per-mode incident probabilities, durations in simulation seconds and crew decay |
| progression.ts | Achievement thresholds, observation windows, rewards and final goals |

A client plan describes a level-one building. A positive peak follows daylight. Higher levels scale demand, population and subscription value together. Check growth eligibility at peak demand and allow for the shared provider limit. Plot scoring in `src/sim/growth.ts` and the service ledger use the same access distance and latency rules.

When changing a value, check related explanatory text in `src/content/en`, including the guide and network report. Keep settings imported by text modules free of runtime imports back into content. Building definitions join names with recipes, so import numeric settings directly from their owning modules.

Use `npm run balance` for measurements. Run `npm run typecheck`, `npm run sim`, `npm run expansion` and `npm run build` before release. The expansion checks cover service, growth, tutorial progress, weather, reliability and campaign viability. Compare deterministic snapshots for maintenance changes. For an intentional balance change, review the resulting differences and record the gameplay rationale before updating expected results.

## Inspect the live settings

Open `?demo=guide&balance` under Vite. Compare level-one clients, incident rules by difficulty and tier-one building costs in the tables. Search filters both the rows and the full parameter list below. Production rates can differ from tier-one values as morale, site wealth, weather and upgrades change.
