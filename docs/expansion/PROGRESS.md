# Checkpoint — integrated playable loop
On main, following 2ba8d44. Milestones 1–6 playable. Service capacity, paid settlement growth, eight client types, autonomous repairs, weather, overlays and nine demos integrated. Run npm run expansion for service and town checks. All checks, typecheck, production build and standard simulation suite passed after integration. Existing saves retain their old tiles, and new maps enlarge outlying islands.
Next: check comparisons and heavy towns in browser, refine feedback and late-game objectives. Watch for crowding of land, difficulty of sustaining large settlements and performance on slower phones. No release or deployment.

## Playability feedback pass
Fixed day-zero Staffing so idle Hub crew no longer drag Health down before workplaces exist. Night now darkens scene background, fog and page tone. Player-facing copy avoids hex jargon, aligns first-Link tips, points Serve three islands at Links, and clarifies settlement Health versus client uptime and crew bunks. Compacted the objective card on narrow screens, shortened the Depot tray label, raised Incidents actions, softened dense ordinary Links and the hospital helipad. On 2026-12-14 npm run typecheck, npm run expansion, npm run sim and npm run build passed. Opening Health in sim seeds sits at 98–99%. No deployment.

## HUD declutter
Top bar keeps residents status, Hardware and a gear Menu. Speed, sound, graphics, difficulty, saves and Trends moved into Menu. Left dock is pause, layers and map only, with a shorter pause glyph. Residents chip shows plain counts, income only when negative, and weather/incident badges only when relevant. Settlement Health meters and emergency relief live on the Island report; a Joy warning chip appears when riots loom. Late campaign objectives compact. Typecheck passed. No deployment.

## Objectives dock
After the home build chain, the objectives bar collapses to a pill chip matching Menu width (52px / 36px on narrow), with a terracotta unread badge. Click opens the card with width/opacity animation; the caret opens the list and keeps it pinned until collapsed or dismissed. Outside click / Esc closes. Onboarding and urgent riot states keep the full bar. Typecheck passed. Verified on `?demo=archipelago` and `?demo=home`. No deployment.

## Milestone 7 — balance and verification
Integrated in 7b2055f and 23e4d38, followed by the campaign and reporting pass. On 2026-12-14 npm run typecheck, npm run expansion, npm run build and npm run sim passed. Service tests include elapsed resident time and zero-time refresh. Town tests include mid-repair reload and campaign gates.

In isolated seed 7 browser demos the same cut left 21/29 residents online on a single path and 29/29 online with a bypass. The first case showed 72.41% client uptime, 68% Service and 98% Health. Checked storm visibility, dense towns, mobile report navigation, prioritization and preventive maintenance. The metropolis view is demanding at roughly 1.1 million triangles. Low-end device performance and full human campaign pacing remain unverified. Future tuning should check small-island crowding and late-game income. No deployment.

## Growth and campus pass
Development and upgrades now check full-route capacity, leave a 20% reserve and consider latency, industry, housing, coast and competing services. New hospitals and universities reserve a second plot. Type-specific architecture uses instances and frustum culling. Checked the seed 7 metropolis in Chromium at 760×480 (about 1.02M triangles across the scene). Neighborhood submissions in the headless benchmark fell from 123 to 37. A standard campaign using ordinary construction and relief reached all goals at 3,620s and met them for 399 of the following test window's 900 samples. The test also checked campus save and demolition. Additional weather and resilience work follows.

## Forecasts and emergency service
Weather now affects local solar, uncooled processing and marine travel and repair times. Research at a connected working Depot extends normal forecasts. Emergency satellite mode reserves capacity for disconnected districts and lowers standby costs. Preventive contracts scale with population. Typecheck and targeted service and weather checks passed. At 390×710 in the isolated repair demo, purchasing research and maintenance deducted 300 credits, the Depot went online and emergency-only mode toggled on. Small-town affordability still depends on client income.

## Reliability goals
Steady signal now checks every service second. Stormproof and Five nines pay one-time bonuses and show progress in Goals. Tested dropped service between chart samples, repeat rewards, contract spend and undo, and mid-window reload. The standard campaign still met all objectives for 399 of 900 seconds. Typecheck, sim, expansion and build passed. Confirmed the Goals report at phone width.

## Final campus review
Marked the reserved second tile during construction and added campus wings to demos with room. Verified eight annexes in the isolated seed 7 metropolis. Final typecheck, build, expansion and sim passed. Remaining validation is human campaign pacing across seeds and frame rates on physical low-end phones. No deployment.

## Compact HUD and pacing
Reproduced a 12px overlap in landscape. The toolbar now clears the counter by 10px at 680×390. Checked 11 Chromium sizes and speed cycling. City and Metropolis open at half speed with Express reserved for busy routes and sea crossings. Slower, sparser traffic lights and calmer resident movement apply to all maps. Regular saves still start at 1×. Typecheck, build, sim and expansion passed. Physical devices with display cutouts remain untested.

## Walking continuity
Residents use a fixed per-person cadence and fractional simulation time. Crew poses no longer multiply elapsed time by changing satisfaction. Isolated Metropolis seed 7, 50 visible walkers over roughly two simulation seconds, measured 82 horizontal steps over 0.08 world units per frame before and zero after at half speed. Also zero at 1×. Typecheck, build, expansion and sim passed. Tests cover steady viewing, excluding camera jumps and save changes.

## Phone and onboarding review
The service warning and first report section now share the same cause, icon and color. Verified damage, storm and demand cases in Chrome. A fixed map wrapper now sizes the canvas independently of the safe-area controls. In six browser sizes from 320×568 to 1366×850 the map filled the screen and the guide cleared the other controls. Physical iOS standalone mode still needs confirmation.

New islands use 15 player-paced lessons. The guide waits for construction, shows deliveries and output, supports finding a site and remembers progress or dismissal. Existing developed saves keep their current objectives. Played the first Link and Solar Panel in the isolated guide demo. Typecheck, build, sim and expansion passed, including new checks for all lesson targets, manual progression, skip and restore. No deployment.

## Mobile camera bounds
Replaced the fixed pan rectangle with the loaded land extents plus two tile spacings. All camera moves share the limits, and pinch gestures preserve the ground point under the moving midpoint. In isolated Chrome demos, a small drag after selecting Cinder previously snapped from x=81.4 to x=55. It now moves to x=82.5. Verified centering all 1,900 land tiles across seeds 7, 42 and 1234 at maximum zoom, plus seed 7 in landscape and narrow portrait. Simulated two-finger pinch drift was below 0.000001 world units. Typecheck, build, expansion and sim passed. Physical standalone iOS remains unverified.

## Special demand events removed
Cut the five per-type demand events (New game release, Business conference, Holiday arrivals, Cup final, Film festival) from the simulation, the Incidents report and the service check. The evening rush is the only remaining demand surge. Saves made mid-event load normally and the leftover field is ignored. On 2026-12-14 typecheck, expansion, sim and build passed. The standard campaign still first wins at 3,620s and now holds all goals for 420 of the 900 following samples, up from 399. The Incidents report was not rechecked in a browser. No deployment.

## Island Key names
Renamed the five islands to Boot Key, Bin Key, Lumen Key, Codec Key and Gain Key (home, deposits, solar, content, geothermal). Specialties and map layout are unchanged. Updated player copy and README. Existing saves keep whatever names they already stored. On 2026-12-14 typecheck, expansion, sim and build passed. Weather toasts were not rechecked in a browser. No deployment.

## Maintenance baseline · 2026-12-15

Captured ten deterministic state comparisons and a historical outage save from 68dbffa. Simulation and expansion checks passed on the reference. Browser comparison and save validation pending.

### Save compatibility
Schema 1 preserves existing keys and reads unversioned settlements. Save checks passed for the original outage fixture, invalid input, replay, recovery, quota and restart. All ten simulation digests match. A full storage quota can prevent retaining a backup.

### Maintenance verification

The refactor separates tuning, simulation, UI, text, design and scene construction. Development previews share the isolated demo registry. No geometry exports changed.

- `NETSTEAD_STRESS=1 npm run check` passed. The updated grid respects building clearance and staffs all 140 jobs with 244 workers. The campaign first wins at 3,620 seconds with 420 winning samples, matching 68dbffa.
- Ten state digests matched the baseline and each snapshot loaded through validation. Save migration, malformed input, recovery and restart passed.
- Twelve Chromium screenshots matched the original pixel for pixel with notification expiry held during capture. Warning details, island reachability, resident movement, studio pages and gallery passed. Production JS and CSS total 269,397 bytes compressed.
- Remaining risks include device-specific graphics and installed iOS behavior, backup space on constrained browsers, and CI differences in fonts or rendering. The workflow has been exercised locally through its npm commands. No deployment.

### Follow-up audit · 2026-12-15

Reviewed the original maintenance checklist and the earlier project conversations. Retained click-to-open objectives, the unread badge, the final Hardware icon, the five Key names and evening rush only. No new automatic expansion or special demand events. Existing islands retain their saved names.

- Shared controls and live component examples, formatted content previews, responsive breakpoint checks, configuration-derived text, separate placement, construction, service graph and quality modules, incident listeners and application lifecycle modules are integrated.
- Only schema 0 can infer a missing town. A damaged schema 1 settlement now attempts backup recovery. The migration test reproduces a legacy settlement without the modern schema marker.
- NETSTEAD_STRESS=1 npm run check passed. All ten simulation hashes match, 244 workers filled all 140 jobs, campaign first win remains 3,620 seconds and 420 subsequent samples meet the goals. Compressed JS and CSS total 272,493 bytes.
- Browser checks passed against 68dbffa with all twelve images identical. Verified the riot restart, bypass advantage, collapsed and expanded objective focus, landscape controls, incident detail, studio examples and gallery. All 47 exported GLBs matched in isolated exports.
- With reduced motion requested, decorative motion is suppressed and the gallery starts paused. Normal playback remains unchanged. Installed iOS behavior, low-end performance, human campaign pacing and remote workflow execution remain outside the local checks. No deployment.

### Six-item acceptance pass

- The HUD delegates objective state, docking, guides and unread tracking to ObjectivePresenter. Shared accessible controls are exercised in the design preview. Settings and reports have separate modules. BuildingScene handles model and tier transitions. Demolition and sea route planning are separate from World.
- Content checks cover the four cited descriptions against the values used in play. Copy previews use typed formatter examples. Balance includes searchable client, difficulty and building comparisons.
- Incidents feed achievement tracking on the simulation clock and independent repair rendering, weather audio, report and notification listeners after the tick. Repair mesh allocation stays in the original scene order.
- The stress-enabled suite passed, including 140 staffed jobs, ten matching snapshots and a 3,620-second first campaign win. The final build totals 273,056 gzip bytes. Chromium passed all twelve exact screenshot comparisons, all studio views, portrait and landscape pinch, pan and cancel, button reachability, report text layout and the riot ending. The construction test passed for pit, frame, completion and tier upgrade using shipped models. No device or deployment claims beyond the local checks above.

## Installed iOS viewport · 2026-12-15

Map viewport height tracks `visualViewport` via `--app-height` so the canvas fills under the home indicator in standalone mode. Open-ocean swell uses a separate seeded stream past the tile grid so portrait framing keeps wave marks across the water. Local Chromium screenshots refreshed for the added swell. Confirm on a physical installed iPhone. No deployment.

## Consolidation complete · 2026-12-15

Closed the four remaining maintenance gaps on top of the uncommitted closing pass. Zero intentional gameplay or visual change.

- Shared UI helpers cover toast, land banner and end overlay; reports use `emptyState`; design studio previews the new control, meter, select, range, toast and end surfaces.
- Simulation commands stay on `GameMessage` IDs with presentation in `content/feedback.ts`. `DAMAGE` / `OUTAGE` / `SPECIALTY` remain schema-1 save-stable wire values; documented in CONTENT_GUIDE.
- Scene pigments and material factories adopted for roads, coast, living instances, sea signals and glyph shadows. `DIMENSIONS`, `SHELL` and `CLIENT` hold road/fiber/door, shed entry and residence storey measurements.
- Client construction ages and warning badge timing live in `GROWTH` (`surveyUntil`, `excavationUntil`, `settledAge`, `warningBadTime`). Health, islands and logistics configs remain the scoring owners.

Verification: `NETSTEAD_STRESS=1 npm run check` passed (244 workers, 140 staffed jobs, campaign first win 3,620s with 420 winning samples, ten matching digests). Compressed JS+CSS 277,998 gzip bytes. `COMPARE=reports/frozen npm run browser` matched all twelve screenshots; design, copy, icons, balance, scenarios, animations and gallery studio views passed. No deployment. Remaining risks unchanged: installed iOS, low-end phones, human campaign pacing.

## Organic dual-track Link upgrades · 2026-12-15

Phase 0 signal language: freight lightning pulses removed; digital load uses tinted bolts on the fiber shoulder; last-mile spheres unchanged. Phase 1 adds independent `digitalWear` / `roadWear` on land Links (sea cables track fiber only). Sustained Mbps utilization promotes Basic → Conditioned → Hardened fiber (mild capacity, latency, fault exposure). Sustained cargo use promotes Dirt → Packed → Paved roads (carrier speed, route cost, blocked patience). Paid Express unchanged. Visual beds/fibers and inspector progress update via `wearVersion` without invalidating routing. Save migration defaults missing wear to zero. `scripts/wear-check.ts` covers both tracks and legacy restore.

Road beds use a separate instanced mesh with meadow-style world-space grain: dirt mottles most, packed is calmer, paved/Express nearly smooth. Fiber sleeves and door fittings stay untextured.

Verification: typecheck, expansion (including wear-check), sim, content, saves, lint, format, deadcode, presentation, parity (digests refreshed for intentional gameplay), and build passed. Campaign first win now 3,850s with 171 subsequent winning samples (gate ≥90). Frozen Chromium screenshot baselines need a refresh before COMPARE runs. No deployment. Risks: campaign hold window is shorter than the pre-wear 420-sample baseline; human pacing and low-end phones still unverified.

## Wear toast clarity · 2026-12-15

Dropped organic wear toasts entirely — packed/paved roads and conditioned/hardened fiber are already visible on the map and in the inspector. Toasts stay reserved for incidents and other easy-to-miss feedback. HUD still queues toasts (~3.6s). Typecheck, presentation, content and deadcode passed. No deployment.

## Portable simulation math · 2026-12-15

The first CI run failed `npm run parity` on both campaign digests. Cause: Node rounds `**`, `Math.exp`, `Math.cos`, `Math.sin` and `Math.atan2` differently on arm64 (where the digests were captured) and x64 (the GitHub runner). Running the unchanged check under an x64 Node build locally reproduced the two CI digests exactly. The simulation now takes these from `sim/numeric.ts`, built only from exact arithmetic, and lint rejects the engine versions in `src/sim` and `src/config`.

Six digests refreshed for this reason only: `outage+90s`, `storm+90s`, `metropolis`, `metropolis+90s`, `campaign`, `campaign+90s`. No balance change: campaign first win stays 3,850s with 171 winning samples, and generated maps are unchanged for seeds 1–5,000.

Verification: `NETSTEAD_STRESS=1 npm run check` passed (244 workers, 140 staffed jobs, ten matching digests, 281,115 gzip bytes). Parity, saves, sim and all expansion checks also passed with identical output under Node 22.20.0 and 22.23.5 on both arm64 and x64 (x64 through Rosetta on macOS). Not committed, not pushed, no deployment. Risks: not yet confirmed on the Linux runner itself; `npm run browser` not rerun; `Math.hypot` is still the engine's and matched on both architectures only for the inputs tested; a save resumed after this change continues with slightly different rounding than before.

## Terrain-driven puzzle layouts · 2026-12-15

On branch `feat/terrain-puzzle-layouts`. Seeded **rises** (`Tile.height` 0|1) block buildings and land links; **ocean-connected fjords** carve Deep notches without isolated lakes; resource patches **exhaust to 0** and clear (drain 0.00015). Visuals: hex-driven **continuous land mesh** (corner-averaged heights → slopes, clay skirts on coasts/drops); lagoons remove land; depleted glyphs disappear. Schema **2** defaults missing height to 0; historical outage fixture unchanged; added `schema1-seed7.json.gz`.

Shore rims stay at sea level under a rise; lifting them with the tile floated a sand disc over the slope. Decided: rises stay both inland and on the coast, so map generation is unchanged. About a third (601 of 1,751 across seeds 1–100) land on shore hexes, where they also block Sea Cable landings.

Rises are now `height` 0–3 (`riseLift` 0.45 per level; outer islands can reach 3, the home island 2). Town growth and trees stop above height 1; height 3 is bare rock. Flat hexes stay at ground level, so buildings, glyphs and roads are never buried, and a rise slopes down to that ground instead of standing as a pillar. Shore rims stay at sea level. Last-mile dashes follow the slope instead of cutting through a rise. Schema 2 accepts heights 0–3.

Parity digests were refreshed after reviewing the new maps in the browser. `npm run browser` passed. A pull request's screenshot compare against main will differ on purpose, because the terrain is different; `reports/` is gitignored and CI only compares screenshots on pull requests. Same-seed new games diverge from old localStorage maps. No merge to main, no deployment.

Outstanding risks: about 37% of outer islands have a rise within two hexes of the centre; campaign pacing after the growth threshold is covered by the expansion check but not by a human playthrough; low-end phones are unverified.
