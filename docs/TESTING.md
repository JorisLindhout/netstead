# Regression testing

Use Node 22.12 or newer in the 22 series and run `npm ci`. Run `npm run check` for type checking, lint, formatting, unused exports, content registries, save compatibility, deterministic snapshots, simulation, expansion, production build and bundle budgets. Set `NETSTEAD_STRESS=1` to include the synthetic workforce grid.

## State and saves

`npm run parity` compares five settlements at two times with hashes captured from commit 68dbffa. The hash sorts object keys and preserves map insertion order. It skips schema metadata and routing caches. `npm run saves` separately exercises restored routing data and an unversioned outage save.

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
