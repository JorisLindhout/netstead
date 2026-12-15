import { GOALS } from '../config/progression';
import { forecastLead, repairRate } from './weather';
import { toWorld } from '../hex';
import { mulberry32, pick, type Rng } from '../rng';
import type { Fault, Front } from './living';
import type { Building, Segment, World } from './world';

import { weatherName, messages } from '../content/en/simulation';
import { DAMAGE, OUTAGE, causeLabel, type Incident, type Damage } from './events';
import { MAINTENANCE } from '../config/network';
import { WEATHER } from '../config/weather';
import { DIFFICULTY } from '../config/difficulty';

export { causeLabel };

// Random rolls are keyed to the simulation second, never to the render rate.
// Separate streams keep a spare repair or extra client from changing forecasts.
function rolls(w: World, salt: number) {
  return mulberry32(w.seed ^ Math.imul(Math.round(w.time), 0x9e3779b1) ^ salt);
}

function notice(w: World, text: string, incident: Incident) {
  w.events.push({ type: 'toast', text, incident });
}

export function startWeather(w: World, kind: Front['kind'], land: number): void {
  const island = w.lands[land];
  if (!island) return;
  const l = w.living;
  const center = toWorld(island.center);
  const duration = DIFFICULTY[w.mode].frontDuration;
  const radius = kind === 'storm' ? 9 : 7;
  delete l.warning;
  l.weather = { kind, land, x: center.x - 12, z: center.z, radius, duration, remaining: duration };
  delete l.stormTrial;
  if (kind === 'storm') {
    l.storms++;
    if (
      l.online === l.population &&
      l.population >= GOALS.first &&
      [...l.clients.values()].some((c) => c.land === land && c.population)
    ) {
      l.stormTrial = { land, damaged: false };
    }
  }
  const gap = DIFFICULTY[w.mode].gap;
  l.nextWeather = w.time + duration + gap + Math.floor(rolls(w, 43)() * 60);
  notice(w, messages.weather(weatherName[kind], island.name), { kind: 'frontArrived', land });
}

// Faults disable digital service only. The physical graph stays intact for
// repair dispatch, deliveries and crew movement, including across a cut.
export function damage(w: World, segment: number, cause: Damage): void {
  const s = w.segments.get(segment);
  const l = w.living;
  if (!s || l.faults.has(segment)) return;
  const scale = DIFFICULTY[w.mode].repairScale;
  const mitigation = cause === DAMAGE.storm && w.time < l.protectedUntil ? MAINTENANCE.protection : 1;
  const duration = Math.round(mitigation * scale * ((s.span ? 65 : 46) + Math.min(30, s.len * 2)));
  l.faults.set(segment, { segment, cause, duration, remaining: duration, priority: false, depot: null });
  if (cause === DAMAGE.storm && l.stormTrial) l.stormTrial.damaged = true;
  const backup = l.links.get(segment)?.redundant;
  notice(w, messages.damaged(s.span, segment, backup), { kind: 'linkDamaged', segment, cause });
}

function exposed(s: Segment, f: Front) {
  return s.path.some((h) => {
    const p = toWorld(h);
    return Math.hypot(p.x - f.x, p.z - f.z) <= f.radius;
  });
}

// Sample by length and utilization. Express routes have reinforced shielding.
function failure(w: World, rng: Rng, front?: Front) {
  const l = w.living;
  const max = DIFFICULTY[w.mode].maxFaults;
  if (l.faults.size >= max) return;
  let candidate: Segment | undefined;
  let total = 0;
  for (const s of w.segments.values()) {
    if (l.faults.has(s.id) || (front && !exposed(s, front))) continue;
    const stats = l.links.get(s.id);
    const usage = stats && stats.capacity ? stats.load / stats.capacity : 0;
    const risk = Math.sqrt(s.len) * (1 + 2 * usage) * (s.span ? 3 : 1) * (s.express ? 0.55 : 1);
    total += risk;
    if (rng() * total < risk) candidate = s;
  }
  if (candidate) damage(w, candidate.id, front ? DAMAGE.storm : candidate.span ? DAMAGE.cable : DAMAGE.fiber);
}

function weather(w: World, crossing: Segment | undefined) {
  const l = w.living;
  const f = l.weather;
  if (f) {
    f.remaining--;
    const progress = 1 - f.remaining / f.duration;
    const center = toWorld(w.lands[f.land].center);
    f.x = center.x - 12 + progress * 24;
    f.z = center.z + Math.sin(progress * Math.PI * 2) * 1.5;
    if (f.kind === 'storm') {
      const strike = Math.ceil(f.duration * 0.6);
      if (f.remaining === strike || (w.mode === 'challenge' && f.remaining === 15)) {
        failure(w, rolls(w, 71), f);
      }
    }
    if (f.remaining <= 0) l.weather = null;
    return;
  }
  const first = crossing && l.storms === 0;
  if (first && l.warning?.kind !== 'storm') {
    delete l.warning;
    l.nextWeather = Math.min(l.nextWeather, w.time + WEATHER.firstWarning);
  }
  if (w.time + forecastLead(w) < l.nextWeather) return;
  if (!l.warning) {
    // Revealing the forecast early must not reroll the front.
    const rng = mulberry32(w.seed ^ Math.imul(Math.round(l.nextWeather), 0x9e3779b1) ^ 54);
    const chance = DIFFICULTY[w.mode].stormChance;
    const kind = first || (crossing && rng() < chance) ? 'storm' : pick(rng, ['fog', 'heat', 'rain'] as const);
    const land = first
      ? w.tile(crossing.path[0])!.land
      : pick(
          rng,
          w.lands.filter((island) => island.reached),
        ).id;
    const message = messages.forecast(weatherName[kind], w.lands[land].name);
    l.warning = { kind, at: l.nextWeather, land, message };
    notice(w, messages.approaching(message, Math.ceil(l.nextWeather - w.time)), { kind: 'frontForecast', land });
  }
  if (w.time + 1e-6 >= l.warning.at) startWeather(w, l.warning.kind, l.warning.land);
}

function canReach(w: World, b: Building, s: Segment) {
  return b.state === 'active' && b.kind === (s.span ? 'cableYard' : 'depot') && w.compOf(b.door) === w.compOf(s.a);
}

// A dispatched crew keeps its job until completion. A priority order jumps
// the waiting queue and accelerates progress even if funds or materials run out.
function dispatch(w: World, f: Fault, s: Segment, busy: Set<number>) {
  let best: Building | undefined;
  let nearest = Infinity;
  if (s.span && w.living.balance < MAINTENANCE.boatCost) return;
  for (const b of w.buildings.values()) {
    if (busy.has(b.id) || !canReach(w, b, s) || (!s.span && b.inv.hardware < 1)) continue;
    const distance = Math.min(w.distTo(s.a).get(b.door) ?? Infinity, w.distTo(s.b).get(b.door) ?? Infinity);
    if (distance < nearest) {
      nearest = distance;
      best = b;
    }
  }
  if (!best) return;
  if (s.span) w.living.balance -= MAINTENANCE.boatCost;
  else best.inv.hardware--;
  best.pulse = 1;
  f.depot = best.id;
  busy.add(best.id);
}

function repairs(w: World) {
  const l = w.living;
  if (!l.faults.size) return;
  const busy = new Set<number>();
  for (const f of l.faults.values()) {
    const link = w.segments.get(f.segment);
    if (!link) {
      l.faults.delete(f.segment);
      continue;
    }
    if (f.depot === null) continue;
    const facility = w.buildings.get(f.depot);
    if (!facility || !canReach(w, facility, link)) f.depot = null;
    else busy.add(f.depot);
  }
  const jobs = [...l.faults.values()].sort((a, b) => Number(b.priority) - Number(a.priority));
  for (const f of jobs) {
    if (f.depot === null) dispatch(w, f, w.segments.get(f.segment)!, busy);
    // Every fault progresses without expenditure, even in an isolated district.
    f.remaining -= repairRate(w, f);
    if (f.remaining > 0) continue;
    l.faults.delete(f.segment);
    l.repairs++;
    notice(w, messages.restored(f.segment), { kind: 'linkRestored', segment: f.segment });
  }
}

// Only mature networks risk a digital equipment outage. All have a timed
// automatic restart, even when the only route to a district is down.
function equipmentFailure(w: World, rng: Rng) {
  const l = w.living;
  const choice = rng();
  const remaining = DIFFICULTY[w.mode].outageDuration;
  if (choice < 0.25) {
    const nodes = [...w.junctions.values()].filter((j) => j.segs.length && j.door === null);
    if (!nodes.length) return false;
    const node = pick(rng, nodes).id;
    l.nodeFault = { node, remaining };
    notice(w, messages.node(node, remaining), { kind: 'nodeOffline', node });
    return true;
  }
  if (choice < 0.6) {
    const power = choice < 0.4;
    const sites = [...w.buildings.values()].filter(
      (b) =>
        b.state === 'active' &&
        (power ? b.kind === 'powerStation' && b.working : b.kind === 'streamer' || b.kind === 'datacenter'),
    );
    if (!sites.length) return false;
    const site = pick(rng, sites);
    const cause = power ? OUTAGE.power : OUTAGE.server;
    l.blackout = { building: site.id, remaining, cause };
    notice(w, messages.outage(causeLabel(cause), w.lands[site.land].name, power, remaining), {
      kind: 'providerOffline',
      building: site.id,
      cause,
    });
    return true;
  }
  return false;
}

/** Called once per simulation second before allocating digital traffic. */
export function tickIncidents(w: World): void {
  const l = w.living;
  if (l.blackout && (!w.buildings.has(l.blackout.building) || --l.blackout.remaining <= 0)) delete l.blackout;
  if (l.nodeFault && (!w.junctions.has(l.nodeFault.node) || --l.nodeFault.remaining <= 0)) delete l.nodeFault;
  repairs(w);
  const crossing = [...w.segments.values()].find((s) => s.span);
  weather(w, crossing);
  if (w.time + 1e-6 >= l.nextFault) {
    const rng = rolls(w, 102);
    const chance = DIFFICULTY[w.mode].faultChance;
    const risk = chance * (crossing ? 1 : 0.5) * (w.time < l.protectedUntil ? MAINTENANCE.protection : 1);
    if (w.segments.size >= 3 && rng() < risk && !(crossing && equipmentFailure(w, rng))) failure(w, rng);
    const interval = DIFFICULTY[w.mode].faultInterval;
    l.nextFault = w.time + interval + Math.floor(rng() * 100);
  }
  // The evening peak is on the same 300-second cycle as the sun. Demand
  // surges apply to mature districts only, leaving the opening undisturbed.
  if (Math.round(w.time) % 300 === 120 && l.population >= 10 && w.time >= l.surgeUntil) {
    const chance = DIFFICULTY[w.mode].surgeChance;
    if (rolls(w, 139)() < chance) {
      l.surgeUntil = w.time + DIFFICULTY[w.mode].surgeDuration;
      notice(w, messages.surge, { kind: 'eveningRush' });
    }
  }
}
