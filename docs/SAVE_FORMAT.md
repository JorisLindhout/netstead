# Settlement saves

A settlement is local to the browser profile and origin. `netstead.v2.<seed>` remains the primary localStorage key. The suffix `.backup` identifies the previous snapshot and `netstead.v2.last` identifies the last seed. Clearing site data removes both copies. Neither copy is a cloud backup.

## Format and migration

`src/persistence/codec.ts` is shared by disk saves and command history. The root `schemaVersion` describes the JSON format. The separate `version` counter invalidates views after structural changes.

- Unversioned snapshots are schema 0. They receive defaults for missing town fields. Only an unversioned or schema 0 settlement without a town starts its growth, report, weather and fault clocks relative to the saved time.
- Schema 1 adds town defaults for unversioned settlements. A schema 1 save missing town data fails validation and triggers backup recovery. Schema 1 keeps existing IDs, the flat world shape and the tagged JSON representations for maps, sets and positive infinity. Insertion order affects simulation tie breaking.
- Schema 2 adds discrete tile `height` (`0` flat, `1` rise). Older saves receive `height: 0` on every tile without rewriting land under occupancy.
- Event queues, the patch index and connected components are transient. Restoration clears events, rebuilds the index and invalidates component data. Keep `distCache` and its age because the original distances depend on historical cargo loads.
- Restore validates the seed, clocks, collections, graph links, inventories and town data before replacing world fields. It preserves the world instance and advances its revision. A newer schema disables writes so that an older client cannot overwrite it with an older backup.

For a new schema, add a migration in `src/persistence/migrations.ts` before validating the new shape. Preserve prior migration steps. Keep a representative old fixture in `scripts/fixtures` and test its subsequent simulation.

## Recovery

On load a missing or invalid primary falls back to its backup. A failed restore with no usable copy disables saves for that session. A successful recovery leaves the original storage untouched until the next save. Restarting the same island with confirmation clears both keys.

The primary write takes priority. The first save attempts to duplicate it, then each distinct save rotates the previous trusted snapshot into the backup. Duplicate writes keep the older recovery point. If space runs out, a growing settlement can reclaim its own backup space while the known-good primary is still intact. Backup writes are best effort. A primary write failure is reported through the existing save UI.

Run `node --import tsx scripts/save-check.ts` to exercise the compressed pre-refactor fixture, replay, invalid data, fallback, quota limits and restart. Run `npm run parity` and `npm run expansion` for broader replay and gameplay checks.
