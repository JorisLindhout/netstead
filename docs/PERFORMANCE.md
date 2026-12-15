# Performance budgets

| Measurement | Maintenance baseline | Check |
| --- | ---: | ---: |
| Production JS and CSS, gzip | about 273 kB | ≤ 300,000 bytes |
| Metropolis draw calls | 1,280 | < 1,700 |
| Metropolis triangles | 1,023,188 | < 1,600,000 |

Run `npm run build && npm run bundle`. The size check sums separately compressed chunks, including the gallery. It excludes static assets such as GLBs. It also checks for accidental studio inclusion.

Run `npm run browser` for renderer counters at a fixed viewport and frame. These are workload indicators. For actual frame timing, profile a real device with `?demo=metropolis&seed=7`, then pan and zoom while watching CPU time and allocations. Software WebGL timing in CI varies with host load.

Use `NETSTEAD_STRESS=1 npm run sim` to exercise a large workforce. Compare repeated runs on the same hardware. Before increasing a limit, identify the changed chunk or renderer pass, check for unused imports and duplicated meshes, then record the reason and before/after measurements.
