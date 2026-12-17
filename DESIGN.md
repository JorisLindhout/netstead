# Netstead — Design Bible

**Working title: Netstead** (network + homestead). This is the original design archive. See [the current game guide](README.md) for shipped mechanics, names, tuning and controls.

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
2. **Friendly internet language** — Joy, Power, Flow, Staffing, Uptime, Nodes, Links, Sea Cable. Recognizably internet, but no heavy protocol jargon (see the glossary).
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

Internet-flavored names (shown in UI). Settlers grammar: source → worker building → good → next building → sink. Older sections of this doc may still use the original soft names; the glossary maps them.

### v1 chains (ship these)

#### 1) Power

```
Sunspot → Solar Panel   → Charge
Charge  → Battery Works → Battery
Battery → Power Station → Power  → feeds buildings
```

#### 2) Hardware (construction parts)

```
Sand Dune → Sand Sifter     → Silica
Silica    → Glassworks → Fiber
Fiber     → Hardware Factory   → Hardware  → builds & upgrades
```

#### 3) Content (what Users want)

```
Idea Pool → Recording Studio → Bits
Bits      → Editing Suite   → Content
Content   → Broadcast Studio → Streams → Users (Joy)
```

#### 4) Sea Cable (inter-island triumph)

```
Copper Reef → Copper Mine → Copper
Copper + Hardware + large Power cost
         → Cable Yard → Sea Cable (link between two islands)
```

The Sea Cable is a construction project with a visible build phase, then a high-throughput cable that carriers travel along.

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
Uptime = 0.50×Joy + 0.20×Power + 0.15×Flow + 0.15×Staffing
```

Joy is sat across **all** crew. Power, Flow, and Staffing score waste (idle generation / Hub trickle, unused Links, idle bunks and home crew). The crew riot if Joy stays under 50% for a short grace period — not if the Uptime average dips. Details: [`README.md`](README.md) (Uptime and riots).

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

The signature mechanic is the **Sea Cable** (was "Deep Span"). The averaged health number is **Uptime** (was "Balance").

---

## Glossary (UI names)

Playtesting showed the original soft names (Ring, Heart, Kiln, Spring…) were confusing, so the UI now uses internet-flavored names. Code ids still use the original names.

| UI name | Means in play | Original design name | Code id |
|---|---|---|---|
| Hub | Your starting base | Nest | `nest` |
| User | Demand sink | Neighbor | `neighbor` |
| Crew House | Provides 3 beds | Lodging | `lodging` |
| Warehouse | Buffer store | Store | `store` |
| Node | Flag / handoff point | Ring / Junction | junction |
| Link | Path segment | Path | segment |
| Power | Power supply | Warmth | `warmth` |
| Joy | Users getting enough Streams | Comfort | `comfort` meter |
| Staffing | Balance of crew, jobs and beds | Room | `room` |
| Uptime | Averaged health | Balance | `balance` |
| Sunspot / Solar Panel / Charge | Power source / harvester / raw good | Spring / Gatherer / Glow | `spring` / `gatherer` / `glow` |
| Battery Works / Battery / Power Station | Power processing | Kiln / Ember / Heart | `kiln` / `ember` / `heart` |
| Sand Dune / Sand Sifter / Silica | Hardware source | Grove / Picker / Fiber | `grove` / `picker` / `fiber` |
| Glassworks / Fiber / Hardware Factory / Hardware | Hardware processing | Loom / Thread / Bench / Fittings | `loom` / `thread` / `bench` / `fittings` |
| Idea Pool / Recording Studio / Bits | Content source | Wellspring / Listener / Whisper | `wellspring` / `listener` / `whisper` |
| Editing Suite / Content / Broadcast Studio / Streams | Content processing | Weaver / Murmur / Hearth / Comfort | `weaver` / `murmur` / `hearth` / `comfort` |
| Copper Reef / Copper Mine / Copper | Cable materials | Shell / Diver / Pearlstrand | `shell` / `diver` / `pearl` |
| Cable Yard / Sea Cable | Inter-island link | Spanworks / Deep Span | `spanworks` / span segment |
| Dim spell | Soft outage weather (Phase 4) | Dim spell | — |

Keep it friendly: avoid hard protocol jargon in the UI (TCP, ISP, packet loss, etc.).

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
- [x] Rises + ocean-connected fjords + exhaustible deposits (Shoals still optional)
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
- Deep-only water, Joy-weighted Uptime, invented cozy pacing.

## Open choices (minor; builder may pick defaults)

1. Deep-only water in first build (shoals in Phase 5).  
2. Uptime weights (Joy-weighted; see README).  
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
