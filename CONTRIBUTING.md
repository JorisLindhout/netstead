# Contributing to Netstead

Read the [architecture map](docs/ARCHITECTURE.md). Run `npm ci` and `npm run dev`. Use `?demo=guide&studio` to browse the design and content catalogs. Test with isolated demo URLs to protect existing saves.

- Use [design conventions](docs/DESIGN_SYSTEM.md) and [domain copy](docs/CONTENT_GUIDE.md). Keep persistent IDs independent of display labels.
- Preserve deterministic tick order. Add a small seeded check for changed rules. Record economy changes in the [balancing notes](docs/BALANCING.md).
- For a save change, follow the [migration guide](docs/SAVE_FORMAT.md). Check loading an older island before relying on a round trip.
- Format edited source files with `npx prettier --write <files>`. Follow the [test guide](docs/TESTING.md) and review the [budgets](docs/PERFORMANCE.md).
- Keep behavior changes separate from mechanical moves. Include tests, observed results and remaining risks with the change. Never deploy without approval.
