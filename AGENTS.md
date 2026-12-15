# Netstead
Read docs/expansion/PROGRESS.md, ROADMAP.md and DECISIONS.md before resuming Living Archipelago. Work on main as requested. Preserve local edits. Never deploy without approval. Update the checkpoint after a milestone, including test results and outstanding risks. Run npm run typecheck, npm run sim, npm run build and the expansion checks before release. Use isolated ?demo= URLs on the Vite server for browser tests. Run npm run export-models after changing exported geometry. Keep simulation deterministic and independent of DOM and Three.js. Preserve old save IDs.

## Maintenance
Consult docs/ARCHITECTURE.md and docs/TESTING.md. Keep display text in src/content/en and reuse src/design tokens. Preserve stable event and objective IDs. Run npm run check for the headless suite and npm run browser for visual or interaction changes. Keep historical save fixtures immutable. Only refresh state hashes after reviewing an intentional gameplay change.
