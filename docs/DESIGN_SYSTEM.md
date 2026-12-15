# Netstead design system

This document describes the shipped interface and 3D conventions. The root DESIGN.md is historical. Values live in code. Preserve their distinct roles even when colors look similar.

## Interface

The game loads `src/style.css` and `src/controls.css`. The model gallery loads `src/gallery.css`. These are ordered import lists for component styles in `src/design`. The order matters. For instance, the compact guide overrides the ordinary objective dimensions. The controls stylesheet shares the game token scope. A standalone component preview must include `design/tokens.css` first.

- Use `--panel` for the main card surface, `--ink` for primary text and `--soft-ink` for supporting text. The report panel has a warmer `--report` surface and `--report-text`.
- Use the same symbol and color for an alert on the map and in its details. A warning pairs `--warning` with `--warning-ink`, a forecast pairs `--forecast` with `--forecast-ink`. Include a text description. Color alone cannot explain the event.
- Use the existing `--space-N`, `--radius-N`, `--font-N` and `--weight-N` scales. Numbers denote CSS pixels or numeric weight. Reuse `--shadow` on floating HUD panels. Keep component-specific sizing, offsets, safe-area insets and hit targets local to the component.
- Choose timing and easing from `--motion-*`. Respect the reduced-motion media rules when introducing animated controls. Keep visible focus styles and accessible names for icon buttons.
- Use the SVG catalog in `src/ui/icons.ts` for existing game symbols.

### Layout checks

Keep the full-bleed map in its fixed wrapper. Safe-area padding applies to controls. The camera uses the measured canvas dimensions for both projection and hit testing.

The general HUD media rules live in `responsive.css`. Local exceptions live beside the component, including short landscape layouts, dialogs and the residents counter. CSS custom properties cannot define media query conditions, so match existing numeric thresholds. Test near 800px width and 500px height and at narrow phone widths down to 320px. Check the guide folded and expanded, a tray with all its tools, a loss warning and the longest resident count. Check pointer picking after resizing and the installed iOS viewport separately when available.

## Scene

| Owner | Responsibility |
| --- | --- |
| `src/palette.ts` | Map, resources and building family colors |
| `src/design/scene.ts` | Lit model pigments, lighting colors, shared dimensions and motion rates |
| `src/render/kit.ts` | Shared primitive geometries and material helpers |
| `src/render/terrain.ts` | Water, islands, borders, biome colors, resources and camera bounds |
| `src/render/roads.ts` | Batched Link stamps and door attachments |
| `src/render/seaCables.ts` | Sea paths, animated connection lights, unfinished cables and path sampling |
| `src/render/renderer.ts` | Camera, lifecycle, ordered scene updates and drawing |

A tile has a circumradius of one world unit. Convert axial coordinates with `toWorld` or `worldVec`. Use Y for height. Center shared building glyphs on the tile and preserve door direction. Reuse `DIMENSIONS.crewScale` and `DIMENSIONS.roundedEdge` to match existing silhouettes. Keep mesh-specific details local. DOM ink, world ink and model ink have different values because the latter two render under lighting.

Geometry in the modeling kit is shared. Scale and position a mesh instead of changing shared vertices. Preserve named parts required by animation binding and export. When changing exported geometry run `npm run export-models`, inspect the gallery and compare against the previous models at gameplay scale.

### Motion

Use simulation seconds for activity that should stop when paused. Use elapsed frame time for camera interpolation. The resident walk phase takes fractional simulation time plus a stable seed. A changing rate multiplied by total game time creates large jumps on mature islands. For variable-speed movement accumulate distance or elapsed increments. The reusable `crewStride` function keeps body and leg phases consistent. Pausing, changing speed, panning offscreen and returning should preserve continuity. Timing settings in the design layer never change shipment speed, construction or economic outcomes.

Verify the guide, island crossing, storm, outage, night and metropolis scenarios with isolated development demo URLs. Preserve scene insertion order and model names during maintenance. Compare the same seed, camera, time and viewport when reviewing screenshots.
