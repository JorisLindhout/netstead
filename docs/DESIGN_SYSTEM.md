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

Keep the full-bleed map in its fixed wrapper, sized with `--app-height` from `visualViewport` so installed iOS builds fill under the home indicator. Safe-area padding applies to controls. The camera uses the measured canvas dimensions for both projection and hit testing. Open-ocean swell marks extend past the tile grid so portrait framing does not show a hard water edge.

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

### Responsive rules

Use the named thresholds in `src/design/breakpoints.ts`. Keep the media rules beside their components so their position in the cascade stays stable. Native CSS media conditions require literal values. The breakpoint check compares the registry against the actual stylesheets. Exercise the 800px compact layout and 500px short layout at their threshold and one pixel on either side when changing them.

### Model profiles

Use `SHELL` for the shared building radius, wall height, foundation, roof trim, entrance and window proportions. `MODEL_COLORS` stores pigments and emitted colors. Build glass with the teal pigment and the kit lamp helper so offline, construction and night states work together. `LIGHTING` stores environmental colors and `ILLUMINATION` supplies strengths and a common solar clock for the scene, client windows and building lamps.

Choose the detail sphere or cylinder in the kit for small attached parts and the silhouette profile in glyphs for large objects. `VIEW` controls both profiles and the game and gallery framing. At the widest view, preserve the footprint, roof silhouette and family color. At the initial view, check the entry, activity markers and abundance of each resource. At the closest view, inspect the join between the shell and named machinery. Geometry stays fixed across zoom levels so a camera move cannot change the model silhouette.

Use `sceneFrame` in `src/design/animation.ts` to distinguish actor interpolation, world time, the ending sequence and decorative motion. Reduced motion freezes ornamental building and resource motion and ring pulses while preserving delivery positions, warning states and daylight. The gallery starts paused under this preference and allows manual playback. Use `advancePreview` for speed changes and `smoothStepWeight` for exponential interpolation of camera and cargo positions.

## Component previews

Use `?demo=guide&design` to inspect controls with their real styles. The examples in `src/ui/componentPreviews.ts` create shadow roots so the game layout rules stay isolated from studio navigation. Use the factories in `src/ui/components.ts` for status and resource chips, menu and icon buttons, objectives, reports, progress, tabs, dialogs and empty states. A collapsed control group must be inert while its replacement remains accessible.

### Scene materials and dimensions

Use `src/design/pigments.ts` for sRGB colors specific to a surface or effect. Its `SCENE_PALETTES` groups include weather, vegetation, buildings, residents, construction, resources, repairs and roads. Keep high-level shared pigments in `MODEL_COLORS` and map, family and goods colors in `src/palette.ts`. Keep linear RGB attributes for fiber pulses and CSS canvas gradients in their original color spaces under `ILLUMINATION`.

Use the factories in `src/render/materials.ts` for painted surfaces, baked vertex colors, self-lit cable parts and translucent overlays. They return new instances so a lamp, overlay or faded model can change independently. Share instances for immutable batches. Keep shader modifications and exceptional depth settings close to the render pass that needs them.

Use `DIMENSIONS` for shared measurements such as foundation and shadow footprints, road bed and fiber heights, door-path elevations, cable terminal height, cable ends, signal heights and worker accessories. Use `SHELL` for production-building entry and shed footprints. Use `CLIENT` for residence storey height, foundation and window panes shared with living smoke lift. The imported and procedural models must use the same footprint. Keep unique mesh coordinates in their model builders. Crowd skins in `SCENE_PALETTES.living` stay distinct from crew costume pigments in `props`. Use `VIEW.denseRoadThreshold` for the transition to narrower roads with fewer details.
