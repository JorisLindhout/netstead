# Design decisions
Keep physical roads passable during fiber cuts so workers can repair faults. Digital routes and carrier routes share node IDs but have distinct costs. Preserve the Hub as a small initial provider. Keep a free slow repair fallback. Use client occupancy outside the player-building clearance test. Avoid land conversion during save migration.

Health preserves the original weighted settlement score and its save key. Service tracks current latency-adjusted demand fulfillment. Client uptime divides cumulative online resident-seconds by total resident-seconds from the first tracked tick. Existing saves start these counters at zero. Local spare routes and satisfaction determine plot eligibility so an outage on one island does not freeze all growth.

After the first crossing the campaign asks for a redundant route and customers on three islands. The final goal checks all islands reached, 50 residents currently online and both Health and Service at 90% or higher.

Staffing ignores idle-at-home crew until workplaces exist, so a fresh Hub starts near full Health. Player-facing copy says tiles or nearby lots instead of hexes. Night darkens the scene background and fog, not only the sun. The Network tray shortens Maintenance Depot to Depot.

Toasts are for emergencies and easy-to-miss state changes only. Do not toast outcomes that already have clear map or inspector feedback (organic road packing, fiber conditioning, and similar).
