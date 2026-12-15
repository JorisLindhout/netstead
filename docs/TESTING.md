# Regression testing

Use Node 22.12 or newer in the 22 series and run `npm ci`. Run `npm run check` for type checking, lint, formatting, unused exports, content registries, save compatibility, deterministic snapshots, simulation, expansion, production build and bundle budgets. Set `NETSTEAD_STRESS=1` to include the synthetic workforce grid.

## State and saves

`npm run parity` compares five settlements at two times with the hashes in `scripts/fixtures/state.json`. The file's history records each refresh and its reason. The hash sorts object keys and preserves map insertion order. It skips schema metadata and routing caches. `npm run saves` separately exercises restored routing data and an unversioned outage save.

The hashes must match on every CPU. Node rounds `**`, `Math.pow`, `Math.exp` and the trigonometric functions differently on arm64 and x64, so simulation code uses `sim/numeric.ts` and lint rejects the engine versions in `src/sim` and `src/config`. A hash that differs only on CI or only on one machine points to an operation that still depends on the architecture, not to a stale fixture.

When a gameplay change is intentional, review the affected simulation and campaign output before running `npm run parity -- --capture`. Explain the fixture changes in the commit. Keep historical save fixtures immutable. Add another compressed fixture for each new migration.

## Browser

Install Chromium once with `npx playwright install chromium`. Run `npm run browser` to start a temporary loopback Vite server, exercise isolated scenarios and check the development views. Images and error details go to `reports/screens`. The harness seeds procedural variation, advances fixed frames and holds long timers so notifications survive slow software rendering. Use ordinary playback to evaluate notification timing.

To compare two revisions on the same machine, point GAME_ROOT at a clean checkout with dependencies available.

```sh
GAME_ROOT=/path/to/reference SCREENSHOTS=reports/reference npm run browser
COMPARE=reports/reference npm run browser
```

The comparison counts every changed pixel. Keep the OS, fonts, browser, graphics backend and dependencies identical. Inspect both images before interpreting a difference. The workflow captures the PR base on the same runner. Changes to a scenario or intended visual changes require explicit review of the comparison and corresponding test updates.

Check touch input, background/resume, safe areas and installed web app behavior on a real phone when changing viewport or lifecycle code. Browser emulation cannot verify iOS standalone behavior.

## Interaction and timing

Run `npm run presentation` to check the CSS breakpoint registry, incident listeners, queued event order, reduced motion and pause/speed changes. Browser checks test the expanded objective panel after transitions finish, the collapsed panel's keyboard isolation, accessible button names and overflow, the restart action after a riot, camera and pause controls in landscape, and the difference in residents online when a bypass is available. Studio checks activate a live button and dialog and search formatted content.

The construction test loads the shipped GLBs and exercises a Power Station at 0%, 39%, 40%, 99%, completion, upgrade and tier replacement. It verifies visibility, model identity and scale. Touch checks send Chromium touch events for pinch zoom, panning and cancellation in both orientations. The layout audit scans visible text for unintended clipping and hit-tests controls after scrolling. It covers the HUD, settings and each report tab. Labels explicitly styled for ellipsis or line clamping have separate layout rules.
