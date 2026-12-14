# Simulation boundaries
World owns serializable living state. Tile occupancy is authoritative for land. The physical economy runs at 30 Hz. One-second steps handle service, demand and construction. All event times use world.time. Save maps in insertion order, and keep render objects outside World. Browser previews must opt out of local storage.
