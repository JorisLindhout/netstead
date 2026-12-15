# Netstead content guide

The game ships in English. Edit player-facing text in `src/content/en/`. Import a specific catalog in the screen that uses it. The game keeps its existing `src/copy.ts` entry point for shared definitions and reusable labels. The `en` export in `src/content/index.ts` gathers the UI catalogs for tooling. Register new UI catalogs there too.

## Where to edit

| Surface | Catalog |
| --- | --- |
| Building names and descriptions | `buildings.ts` |
| Goods, resource patches, yield and grades | `resources.ts` |
| Game title, tool labels, tool groups, meters and ending | `interface.ts` |
| Placement errors and order feedback | `messages.ts` |
| Island actions, confirmations and save feedback | `mainText.ts` |
| Menus, map overlays, difficulty names and island navigation | `controlsText.ts`, `layers.ts`, `islandMapText.ts` |
| Lessons and live construction feedback | `onboarding.ts`, `guideText.ts` |
| Campaign goals, hints and health | `objectivesText.ts`, `hints.ts`, `hudText.ts`, `healthText.ts` |
| Building, route, plot and client details | `inspector.ts`, `inspectorText.ts`, `diagnosticsText.ts` |
| Client and building states | `glossary.ts` |
| Reports, forecast explanations and accessible chart descriptions | `networkReportText.ts` |
| Simulation events, client types and milestone descriptions | `simulation.ts` |

## Vocabulary

- A **Node** is a junction. A **Link** joins Nodes. A **Sea Cable** crosses water. The **Cable Yard** builds one using Copper from a **Copper Mine**.
- **Crew** operate buildings. **Carriers** move goods. **Residents** are people served by the network. A **client** occupies a plot and can represent several residents.
- **Settlement Health** combines Joy, Power, Flow and Staffing. **Service** reflects how well the network meets demand. **Client uptime** counts connected time per resident and includes slow connections.
- Use the named tool, good or building from its catalog. The compact tray uses “Depot” for “Maintenance Depot”. Keep units consistent with the reports, including Mbps, ms and credits/min.

## Writing and implementation

Give a concrete action and explain the consequence. Start a lesson with the problem the player can solve. After the action, point to a visible change in the world. Keep compact tool labels short and give icon-only controls an accessible name. Pair warnings with the same cause, icon and color in the relevant report.

1. Pick a key describing the message's purpose. Keep markup and event handlers in the UI. For dynamic messages use typed functions accepting the values that vary, such as `guideText.hardwareDelivered(got, need)`. Keep player-supplied values out of raw HTML and escape dynamic report text.
2. Keep stable IDs separate from display names. For example, the Copper Mine uses the saved key `diver`. Objective logic uses `Objective.id`, and known incident codes pass through `causeLabel`. Existing saves depend on their original IDs and wire values. Simulation commands emit `GameMessage` IDs from `src/sim/messages.ts`; player wording lives in `src/content/feedback.ts` and `src/content/en`. `DAMAGE`, `OUTAGE` and `SPECIALTY` keep their English-looking wire strings as save-stable technical IDs (schema 1). Edit only the display catalogs—do not rename those wire values without a schema migration.
3. Keep gameplay calculations in the simulation. Import shared configuration for numbers quoted in text. When tuning a value, also check related prose such as “double”, “three islands” or combined Health and Service targets.
4. Preserve lesson order. The first lesson covers the first Link, then each lesson matches the next entry of `chain` in `src/ui/objectives.ts`. Older saves store the current lesson index.
5. For a new enumerated label, check coverage with a typed record such as `Record<Client['status'], string>`. Use type-only imports for game types to avoid runtime cycles. Catalogs consumed by the simulation must work without a browser.

## Validation

Add a representative call in `src/dev/examples.ts` for each new formatter. The studio renders these examples alongside static copy. Run `npm run content` to check formatter output, tool icons, objectives and building descriptions. Derive player-facing costs, durations and rates directly from configuration. Run `npm run typecheck` and `npm run expansion`. For a quick guide pass, run `node --import tsx scripts/guide-check.ts`. Inspect changed text in isolated Vite demos, for example `?seed=7&demo=storm` for incident descriptions and `?seed=7&demo=metropolis` for dense reports. Check narrow screens, the folded and open guide, accessible names and messages containing counts. See [the design system](DESIGN_SYSTEM.md) for layout checks.

A second language would also need locale selection, number formatting, plural rules and a review of existing sentence fragments. Use the English catalog keys and function signatures as the translation contract.
