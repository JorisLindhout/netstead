# Balance settings

The shared tables live in `src/config`. `src/defs.ts` continues to expose building definitions, tuning and starting stock. The table below gives the first place to look for a rule.

| File | Settings |
| --- | --- |
| buildings.ts | Hardware costs, recipes, production seconds, power, capacity and upgrade eligibility |
| economy.ts | Starting inventory, tiers, travel, sea construction, specialty bonuses, morale and uptime weights |
| islands.ts | Map bounds, island centers, coastline, clearance and resource reservations |
| health.ts | Health penalties, minimum power coverage, congestion, smoothing and riot recovery |
| logistics.ts | Transport costs, cache and depot reserves, carrier mood, dispatch timing and stranded cargo |
| wear.ts | Organic digital and road wear thresholds, decay and delivery multipliers |
| clients.ts | Client plans, growth timing, construction stage ages, warning badge timing, satisfaction thresholds, relocation, starting credits, neighborhood weights and candidate scoring |
| network.ts | Link and provider throughput in Mbps, latency in ms, upkeep in credits per minute, quality thresholds and repairs |
| resources.ts | Seeded patch order, initial wealth, grade thresholds, depletion and yield |
| workforce.ts | Hiring order, crew walking, morale, phone use and emergency supplies |
| incidents.ts | Repair times, exposure weights, front movement, failure selection and peak timing |
| weather.ts | Bandwidth loss, production and repair multipliers, research and forecast lead times |
| difficulty.ts | Per-mode incident probabilities, durations in simulation seconds and crew decay |
| progression.ts | Achievement thresholds, observation windows, rewards and final goals |

The simulation keeps mathematical bounds, numeric tolerances, graph traversal, time unit conversions and seeded random stream IDs in code. Balance parameters belong in these tables. Distances use axial hexes unless a setting names another unit. Keep map and plot iteration order fixed. Each candidate consumes seeded random draws, even if it is later rejected.

The Health meter computes four scores. The individual power, flow and staffing penalties live in `health.ts`. The final score weights and Joy thresholds live in `economy.ts`. A production strike starts at the same fraction of the grace period as the crew slowdown warning. The cooler uses the weather cooling radius. Plot reservation uses the same harvesting reach as building placement.

A client plan describes a level-one building. A positive peak follows daylight. Higher levels scale demand, population and subscription value together. Check growth eligibility at peak demand and allow for the shared provider limit. Plot scoring in `src/sim/growth.ts` and the service ledger use the same access distance and latency rules. Construction stage cutoffs (`surveyUntil`, `excavationUntil`, `settledAge`) and the inspector warning badge (`warningBadTime`) live with growth settings so render, reports and simulation stay aligned.

When changing a value, check related explanatory text in `src/content/en`, including the guide and network report. Keep settings imported by text modules free of runtime imports back into content. Building definitions join names with recipes, so import numeric settings directly from their owning modules.

Use `npm run balance` for measurements. Run `npm run typecheck`, `npm run sim`, `npm run expansion` and `npm run build` before release. The expansion checks cover service, growth, tutorial progress, weather, reliability and campaign viability. Compare deterministic snapshots for maintenance changes. For an intentional balance change, review the resulting differences and record the gameplay rationale before updating expected results.

## Inspect the live settings

Open `?demo=guide&balance` under Vite. Compare level-one clients, incident rules by difficulty and tier-one building costs in the tables. Search filters both the rows and the full parameter list below. Production rates can differ from tier-one values as morale, site wealth, weather and upgrades change.
