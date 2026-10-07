# Netstead — Design Bible

**Working title: Netstead** (network + homestead). This document is the build plan for a later implementation agent. **No game code yet.**

## Vision

A cozy, Settlers II–souled browser game where you grow a soft abstract “internet settlement.”

You place producers, paths, junctions, stores, and spans. Little carriers hand goods along segments. Demand rises because *you* reach new neighbors. There is no combat. The joy is watching a living supply machine stay calm — then choosing whether to risk that calm by expanding.

**Mechanical soul:** Settlers II logistics  
**Fiction:** growing a gentle network (not a datacenter sim)  
**Look:** Metamorphabet / Vectorpark — flat, shape-driven, motion over models  

### Stack (locked)

| Choice | Decision |
|---|---|
| Bundler | **Vite** |
| Language | **TypeScript** |
| 3D | **Three.js** (primitives / procedural glyphs only; no imported models) |
| UI framework | **None for v1** — plain TypeScript + thin DOM/CSS overlay for meters and build menu |
| Platform | **Mobile-first** browser (touch primary; mouse/trackpad also work) |
| Persistence | **Skip in first slice**; tracked in post–Phase 3 backlog |

**Why no framework:** gameplay lives in the canvas. The HUD is a few soft meters and a place/select strip. React/Svelte/Vue would add weight without helping the sim. Revisit only if the overlay UI grows painful.

### First build scope (locked)

Implement **Phase 0 → Phase 3** (through Deep Span identity beat).  
Do **not** implement Phase 4+ in the first build pass — leave those as todos in this doc.

---

## Design pillars

1. **Watch the machine** — goods move physically; bottlenecks are visible.
2. **Soft language** — Comfort, Warmth, Flow, Room, Murmur, Span. No ops jargon in UI.
3. **Local perfection is valid** — a tiny calm network can be “done.”
4. **Growth is a choice that creates demand** — Spans unlock new lands and new Neighbors.
5. **Spread pays off under stress** — soft outages punish single points of failure.
6. **No modeling** — glyphs, soft bodies, weighty motion; abstraction is the subject.

---

## Player verbs (v1)

- Place buildings (on Land)
- Place path segments and junctions (flag analogues)
- Place a Store
- Demolish / rebuild (for higher archetypes)
- Upgrade in place (tier 1→2→3 where allowed)
- Commission a **Deep Span** across Deep water
- Pan/zoom a nearly orthographic camera
- Read soft meters + Balance

### Controls (mobile-first)

Touch is the primary input; desktop mouse should map cleanly to the same gestures.

| Action | Mobile | Desktop |
|---|---|---|
| Pan | one-finger drag on empty ground | click-drag / middle-drag |
| Zoom | pinch | scroll wheel |
| Select tool | bottom/side soft tool strip | same strip + optional hotkeys later |
| Place building | tap valid cell/spot | click |
| Draw path | tap junctions / drag along route (pick one and keep it consistent) | same |
| Inspect | tap entity | click |
| Cancel / back | clear affordance in UI | Esc |

Large tap targets. No hover-only information. HUD chrome stays thumb-friendly and sparse.

Not in first slice: combat, diplomacy, tech tree screens, multiplayer, literal Earth map, save/load.

---

## Growth, demand, and why expand

### Core rule
**Demand is created by connection, not by a global timer alone.**

- Start with a small home land and a few Neighbors.
- Perfecting that local loop is a legitimate cozy win (“call it a day”).
- To grow, you build a **Deep Span** to another land.
- Newly connected land sprouts Neighbors / demand sinks → Comfort pressure rises.
- You expand infrastructure to restore Balance → eventually eye the next Span.

Optional light ambient demand creep on *already connected* lands can exist later; it must stay secondary to Span-driven growth.

### Why not stay tiny forever? Soft outages

Without some pressure, the optimal strategy is eternal hamlet. Introduce **soft outages** (not disasters):

| Event | Fiction | Mechanical effect |
|---|---|---|
| Dim spell | Warmth flickers in a region | Local Hearts / processors pause or slow |
| Knot | A junction clogs briefly | Carriers wait; Flow dips |
| Single-heart hitch | Over-reliance on one Warmth plant | Bigger hit if only one plant exists |

**Resilience payoff:** multiple Warmth sources, buffers in Stores, and multi-land presence reduce outage severity. Spreading is insurance, not conquest.

Outages should feel like weather in a toy world — dim pulses, quieter hums — never punitive fail-states in v1.

---

## Carriers and paths (Settlers II heart)

**v1 rule:** classic segmentation —

- One carrier per path segment between junctions.
- Goods hand off at junctions (rings/posts).
- More segments ⇒ more parallel handoffs ⇒ higher throughput.
- Congestion = soft piles waiting at a junction.

**Future upgrade (not v1):** “Swift step” / better shoes — carriers move faster, or a segment may support a second carrier. Tracked in the implementation backlog below.

Roads cannot cross **Deep**. Only a Deep Span bridges Deep. **Shoals** may allow slow ordinary paths (optional; can ship as Deep-only water in the first slice).

---

## Production chains

Soft names. Settlers grammar: source → worker building → good → next building → sink.

### v1 chains (ship these)

#### 1) Warmth (power)

```
Spring → Gatherer → Glow
Glow   → Kiln     → Ember
Ember  → Heart    → Warmth  → feeds buildings
```

#### 2) Softgoods (construction / fittings)

```
Grove  → Picker → Fiber
Fiber  → Loom   → Thread
Thread → Bench  → Fittings  → builds & upgrades
```

#### 3) Murmur (what Neighbors want)

```
Wellspring → Listener → Whisper
Whisper    → Weaver   → Murmur
Murmur     → Hearth   → Comfort → Neighbors
```

#### 4) Span (inter-land triumph)

```
Shell → Diver → Pearlstrand
Pearlstrand + Fittings + large Warmth cost
         → Spanworks → Deep Span (link between two lands)
```

Deep Span is a construction project with a visible build phase, then a high-throughput soft tube carriers/packets travel along.

### Post-v1 chains (planned)

#### 5) Clearwater (cooling / cleanup for high tiers)

```
Mist → Collector → Vapor
Vapor → Condenser → Clearwater → stabilizes upgraded buildings
```

#### 6) Later spice (only if v1 sings)

- **Echo** — redundant copies / buffers that soften outages  
- **Quilt** — stitching many small links into a resilient mesh bonus  

---

## Buildings (v1 set)

| Glyph role | Examples | Notes |
|---|---|---|
| HQ / Nest | Nest | Starting hub, small Store |
| Sources | Spring, Grove, Wellspring, Shell | Map-placed resource patches + harvester buildings |
| Processors | Gatherer, Kiln, Heart, Picker, Loom, Bench, Listener, Weaver, Hearth, Diver, Spanworks | Placeable on Land |
| Logistics | Path, Junction, Store | Junction = flag handoff |
| Demand | Neighbor | Appears on connected lands; consumes Comfort |
| Dwelling | Lodging | Provides Room for Neighbors |
| Wonder link | Deep Span | Built via Spanworks project |

Exact counts can trim for the vertical slice (see Implementation plan).

---

## Upgrades and rebuilds

| Stage | Action | Cost / effect |
|---|---|---|
| Tier 1 → 2 | In-place upgrade | Fittings + Warmth draw↑, speed/capacity↑ |
| Tier 2 → 3 | In-place upgrade | Larger jump, hungrier |
| Beyond | **Tear down & rebuild** as higher archetype | Downtime; partial Fittings refund; must re-supply site |

Fiction: a glyph can only stretch so far; then it must be reborn.

Higher tiers also increase Clearwater need once that chain exists.

---

## Soft meters → Balance

Visible soft marks:

| Meter | Question |
|---|---|
| Comfort | Are Neighbors receiving enough Murmur? |
| Warmth | Is power keeping up? |
| Flow | Are routes clear vs congested/starving? |
| Room | Is there capacity for current Neighbors? |

```
Balance = average(Comfort, Warmth, Flow, Room)
```

### Warmth (power)

- Produced by the Warmth chain: Hearts burn Ember and emit Warmth into a **local supply** = the road-connected network they sit on (a Deep Span joins networks). The Nest has a tiny built-in glow so the first chain can bootstrap.
- Nest / Stores buffer some spare Warmth.
- Most working buildings draw Warmth (processors, Hearths, Spanworks; upgraded tiers draw more).
- Meter = supply vs demand over a short window: plenty spare → high; barely enough → middling; deficit → low and buildings slow or pause (dim pulse), never explode.
- Upgrades and Deep Spans are Warmth-hungry on purpose.
- Player read: dim/slow glyphs when short; bright steady Hearts when healthy.

### Room (Neighbor capacity)

- Each Neighbor needs 1 Room. Room comes from the Nest (some at start) and **Lodgings** (soft roosts).
- Meter = Room provided ÷ Neighbors present (capped at 100%).
- Spanning to a new land spawns Neighbors → Room drops until you build Lodgings.
- When short: Balance suffers and overcrowded Neighbors lose Comfort faster. No death / fail state.
- Player read: snug Neighbors when fine; restless jitter when cramped.

**Comfort is separate** — "are Neighbors getting enough Murmur?" You can have Room for everyone and still fail Comfort if the Murmur chain is broken.

UI: four tiny indicators + one number. World-readability first (piles, dim Hearts, slow carriers).

---

## Map generation (Settlers-like, not Earth)

At game start, procedurally generate a **toy archipelago**:

- **Lands** — soft rounded buildable plates (2–5 in a normal map)
- **Deep** — uncrossable without Deep Span
- **Shoals** (optional) — slow ordinary crossings
- **Rises** — block or bend paths
- **Resource bias per land** — Grove-heavy, Spring-rich, Shell on a far shore, etc.
- Starting Nest + few Neighbors on home land
- At least one tempting Deep gap toward a richer land

No continents, countries, or globe. Geography exists to create logistics and Span decisions.

**Growth loop with map:**

1. Stabilize home land  
2. Optional: enjoy calm hamlet ending  
3. Or commit to Span → new land → new Neighbors → new chains/layout  
4. Soft outages reward multi-Heart / multi-land resilience  

---

## Visual language (Metamorphabet-cozy)

- Nearly orthographic camera, generous negative space  
- Limited warm palette (cream, clay, leaf, soft ink, one accent)  
- Buildings = rounded glyphs that breathe / squeeze / exhale goods  
- Carriers = soft capsules with weight and bob  
- Goods = colored soft bodies (pebble / capsule types)  
- Junctions = rings where handoffs are obvious  
- Deep Span = long soft tube with slow proud motion  
- Congestion = gentle piles, not red alert spam  
- Motion and sound carry more meaning than UI chrome  

**Do not** pursue medieval town models or cyberpunk server rooms.

---

## Naming

**Settled for now: Netstead** — network + homestead; Settlers claim-land energy + internet infra.

Earlier candidates kept for history only: Nestwork, Softspan, Fiberstead, Cable Landing, Flag & Fiber, Last Mile, Hearthnet, Murmurlands, Little Mesh.

Signature mechanic name stays **Deep Span**. Averaged health word stays **Balance** unless we later prefer something like **Ease**.

---

## Fiction glossary (soft)

| Term | Means in play |
|---|---|
| Nest | Your starting hub |
| Neighbor | Demand sink / “user” |
| Warmth | Power |
| Murmur | Satisfying traffic / content |
| Fittings | Construction parts |
| Junction | Flag / handoff point |
| Store | Buffer / cache |
| Deep Span | Costly inter-land link (ocean cable analogue) |
| Balance | Averaged health |
| Dim spell | Soft outage weather |

Never required in UI: server, packet, bandwidth, ISP, TCP, cable landing station.

---

## Implementation plan (for the build agent)

**First delivery = Phases 0–3 only.** Phases 4+ stay checked off as future todos.

### Phase 0 — Skeleton
- [x] Vite + TypeScript + Three.js app on an uncommon port
- [x] No UI framework; thin DOM overlay
- [x] Orthographic scene, soft ground, **mobile-first** pan/zoom (touch + mouse)
- [x] README with run instructions
- [x] Palette + primitive glyph helpers (no external models)

### Phase 1 — Logistics vertical slice
- [x] Land plate + place Nest, path, junction, Store (touch-friendly placement)
- [x] **One carrier per segment**, handoff at junctions
- [x] Visible goods as soft bodies; congestion piles
- [x] One mini-chain only to prove logistics: Grove → Picker → Fiber → Loom → Thread (or even shorter)

### Phase 2 — v1 economy (home land)
- [x] Warmth chain end-to-end
- [x] Softgoods chain end-to-end
- [x] Murmur chain + Neighbors + Comfort
- [x] Buildings consume Warmth
- [x] Soft meters + Balance (DOM overlay)
- [x] Tier 1→2 in-place upgrade on 1–2 building types

### Phase 3 — Span identity beat *(end of first build)*
- [x] Procedural 2-land map with Deep gap
- [x] Shell → Diver → Pearlstrand
- [x] Spanworks project → Deep Span
- [x] Connecting land **spawns new Neighbors** (demand creation)
- [x] High throughput across Span

---

### Post–Phase 3 backlog *(do not build in first pass)*

#### Phase 4 — Calm pressure
- [ ] Soft outages (Dim spell) favoring multi-Heart / buffers
- [ ] Tear-down & rebuild to higher archetype
- [ ] “Call it a day” calm ending if Balance held on a small nest
- [ ] Carrier speed upgrade (future; after core feels good)

#### Phase 5 — Expand chains & map richness
- [ ] Clearwater chain + upgraded buildings need it
- [ ] Shoals / Rises richness
- [ ] 3–5 land maps
- [ ] More upgrade tiers / archetypes
- [ ] Audio pass (handoff clicks, warm hums, dim spells)

#### Phase 6 — Persistence & session quality
- [ ] **Save / resume** (local; refresh should not always wipe a long session)
- [ ] New-map / restart flow distinct from resume
- [ ] Optional seed display for sharing maps later

#### Phase 7 — Polish & reach
- [ ] Stronger mobile layout pass (safe areas, landscape/portrait)
- [ ] Onboarding / first-span teaching beats
- [ ] Desktop hotkeys (optional)
- [ ] Performance pass on denser nets
- [ ] Consider a UI framework **only if** DOM overlay becomes hard to maintain

### Chain backlog

| Priority | Chain | Depends on | Notes |
|---|---|---|---|
| P0 | Warmth | Phase 2 | Required in first build |
| P0 | Softgoods | Phase 2 | Required in first build |
| P0 | Murmur | Phase 2 | Required in first build |
| P0 | Span | Phase 3 | Required in first build |
| P1 | Clearwater | Phase 5 | Gates greedy tiers |
| P2 | Echo | after outages | Resilience buffer goods |
| P2 | Quilt | after multi-land | Mesh bonus fantasy |
| P2 | Swift carriers | Phase 4+ | Second carrier or speed |

---

## Vertical slice definition of done (Phases 0–3)

A player can, **on a phone-sized viewport**:

1. Start on a cozy home land with Nest + resources  
2. Build Warmth + Softgoods + Murmur enough to keep Neighbors calm  
3. See carriers hand off at junctions and diagnose a bottleneck by watching  
4. Stockpile for a Deep Span, bridge to a second land, and watch new demand appear  
5. Restore Balance on the wider nest — or refuse the Span and enjoy a small calm ending  

Visuals stay glyph-based and soft throughout. No save/load yet.

---

## Decisions for the first build

- **Hex grid.** Buildings sit on a hex; each has a door Junction on its lower-right neighbor (Settlers flag). Paths run hex to hex between Junctions.
- **Path gesture: drag.** Drag from a Junction (or building) along hexes; releasing on open land auto-places a Junction. Tapping a path hex with the Junction tool splits the segment (more carriers, more throughput).
- **Construction is carried.** New sites request Fittings, which carriers deliver; the Nest starts with a stockpile to bootstrap.
- **Harvesters** (Gatherer, Picker, Listener, Diver) must sit within 2 hexes of their source patch.
- **Comfort is a carried good**: Hearth → Comfort → delivered to each Neighbor's door.
- **Deep Span**: drag with the Span tool from a shore Junction across Deep to another land. A Spanworks on the same network gathers Pearlstrand + Fittings and draws heavy Warmth while building. The finished Span is one fast segment that carries several goods per trip.
- **Upgrades**: Heart and Bench can go Tier 1 → 2.
- Deep-only water, equal Balance weights, invented cozy pacing.

## Open choices (minor; builder may pick defaults)

1. Deep-only water in first build (shoals in Phase 5).  
2. Exact Balance formula weights (default equal average).  
3. Exact production rates, carrier speeds, Span costs (invent sensible cozy pacing; tune later).  
4. Path drawing gesture: tap-to-waypoints vs drag-to-draw (pick one; prefer whichever feels best on touch).  
5. Rename later if Netstead stops fitting after a playable slice.  

---

## Non-goals (first build)

- Combat, enemies, PvP  
- Realistic Earth / geopolitics  
- Imported asset packs / modeled buildings  
- Heavy HUD / spreadsheet UI  
- UI framework (React/Svelte/Vue/etc.)  
- Save/load (tracked for Phase 6)  
- Simulating real internet protocols  
- Phase 4+ features  

---

## Source of truth

This file captures decisions from the design conversation. When implementation starts, update this doc only when design changes — do not invent combat, Earth maps, or hard ops terminology without a design revision.
