import { forecastLead, repairRate } from './weather';
import { toWorld } from '../hex';
import { mulberry32, pick, type Rng } from '../rng';
import type { Fault, Front } from './living';
import type { Building, Segment, World } from './world';

const weatherName = { storm: 'Storm', heat: 'Heat wave', fog: 'Fog', rain: 'Rain' };

// Random rolls are keyed to the simulation second, never to the render rate.
// Separate streams keep a spare repair or extra client from changing forecasts.
function rolls(w: World, salt: number) {
  return mulberry32(w.seed ^ Math.imul(Math.round(w.time), 0x9e3779b1) ^ salt);
}

function notice(w: World, text: string) {
  w.events.push({ type: 'toast', text });
}

export function startWeather(w: World, kind: Front['kind'], land: number): void {
  const island = w.lands[land];
  if (!island) return;
  const l = w.living;
  const center = toWorld(island.center);
  const duration = w.mode === 'cozy' ? 32 : w.mode === 'challenge' ? 72 : 50;
  const radius = kind === 'storm' ? 9 : 7;
  delete l.warning;
  l.weather = { kind, land, x: center.x - 12, z: center.z, radius, duration, remaining: duration };
  delete l.stormTrial;
  if (kind === 'storm') {
    l.storms++;
    if (
      l.online === l.population &&
      l.population >= 10 &&
      [...l.clients.values()].some((c) => c.land === land && c.population)
    ) {
      l.stormTrial = { land, damaged: false };
    }
  }
  const gap = w.mode === 'cozy' ? 270 : w.mode === 'challenge' ? 115 : 180;
  l.nextWeather = w.time + duration + gap + Math.floor(rolls(w, 43)() * 60);
  notice(w, weatherName[kind] + ' moving across ' + island.name + '. Local bandwidth is reduced.');
}

// Faults disable digital service only. The physical graph stays intact for
// repair dispatch, deliveries and crew movement, including across a cut.
export function damage(w: World, segment: number, cause: string): void {
  const s = w.segments.get(segment);
  const l = w.living;
  if (!s || l.faults.has(segment)) return;
  const scale = w.mode === 'cozy' ? 0.55 : w.mode === 'challenge' ? 1.35 : 1;
  const mitigation = cause === 'Storm damage' && w.time < l.protectedUntil ? 0.5 : 1;
  const duration = Math.round(mitigation * scale * ((s.span ? 65 : 46) + Math.min(30, s.len * 2)));
  l.faults.set(segment, { segment, cause, duration, remaining: duration, priority: false, depot: null });
  if (cause === 'Storm damage' && l.stormTrial) l.stormTrial.damaged = true;
  const backup = l.links.get(segment)?.redundant;
  notice(
    w,
    (s.span ? 'Sea Cable' : 'Link') +
      ' #' +
      segment +
      ' down. ' +
      (backup ? 'Backup route available.' : 'Repairs underway.'),
  );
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
  const max = w.mode === 'challenge' ? 3 : w.mode === 'standard' ? 2 : 1;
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
  if (candidate) damage(w, candidate.id, front ? 'Storm damage' : candidate.span ? 'Cable wear' : 'Fiber cut');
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
    l.nextWeather = Math.min(l.nextWeather, w.time + 25);
  }
  if (w.time + forecastLead(w) < l.nextWeather) return;
  if (!l.warning) {
    // Revealing the forecast early must not reroll the front.
    const rng = mulberry32(w.seed ^ Math.imul(Math.round(l.nextWeather), 0x9e3779b1) ^ 54);
    const chance = w.mode === 'cozy' ? 0.12 : w.mode === 'challenge' ? 0.6 : 0.35;
    const kind = first || (crossing && rng() < chance) ? 'storm' : pick(rng, ['fog', 'heat', 'rain'] as const);
    const land = first
      ? w.tile(crossing.path[0])!.land
      : pick(
          rng,
          w.lands.filter((island) => island.reached),
        ).id;
    const message = weatherName[kind] + ' approaching ' + w.lands[land].name;
    l.warning = { kind, at: l.nextWeather, land, message };
    notice(w, message + ' in ' + Math.ceil(l.nextWeather - w.time) + 's.');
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
  if (s.span && w.living.balance < 5) return;
  for (const b of w.buildings.values()) {
    if (busy.has(b.id) || !canReach(w, b, s) || (!s.span && b.inv.hardware < 1)) continue;
    const distance = Math.min(w.distTo(s.a).get(b.door) ?? Infinity, w.distTo(s.b).get(b.door) ?? Infinity);
    if (distance < nearest) {
      nearest = distance;
      best = b;
    }
  }
  if (!best) return;
  if (s.span) w.living.balance -= 5;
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
    notice(w, 'Connection #' + f.segment + ' restored.');
  }
}

// Only mature networks risk a digital equipment outage. All have a timed
// automatic restart, even when the only route to a district is down.
function equipmentFailure(w: World, rng: Rng) {
  const l = w.living;
  const choice = rng();
  const remaining = w.mode === 'cozy' ? 10 : w.mode === 'challenge' ? 38 : 24;
  if (choice < 0.25) {
    const nodes = [...w.junctions.values()].filter((j) => j.segs.length && j.door === null);
    if (!nodes.length) return false;
    const node = pick(rng, nodes).id;
    l.nodeFault = { node, remaining };
    notice(w, 'Node #' + node + ' restarting. Links offline for ' + remaining + 's.');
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
    const cause = power ? 'Power outage' : 'Server outage';
    l.blackout = { building: site.id, remaining, cause };
    notice(
      w,
      cause +
        ' on ' +
        w.lands[site.land].name +
        '. ' +
        (power ? 'Nearby Nodes' : 'Local provider') +
        ' offline for ' +
        remaining +
        's.',
    );
    return true;
  }
  return false;
}

/** Called once per simulation second before allocating digital traffic. */
export function tickIncidents(w: World): void {
  const l = w.living;
  if (l.blackout && (!w.buildings.has(l.blackout.building) || --l.blackout.remaining <= 0)) delete l.blackout;
  if (l.nodeFault && (!w.junctions.has(l.nodeFault.node) || --l.nodeFault.remaining <= 0)) delete l.nodeFault;
  if (l.demandEvent && l.demandEvent.until <= w.time) delete l.demandEvent;
  repairs(w);
  const crossing = [...w.segments.values()].find((s) => s.span);
  weather(w, crossing);
  if (w.time + 1e-6 >= l.nextFault) {
    const rng = rolls(w, 102);
    const chance = w.mode === 'cozy' ? 0.1 : w.mode === 'challenge' ? 0.85 : 0.5;
    const risk = chance * (crossing ? 1 : 0.5) * (w.time < l.protectedUntil ? 0.5 : 1);
    if (w.segments.size >= 3 && rng() < risk && !(crossing && equipmentFailure(w, rng))) failure(w, rng);
    const interval = w.mode === 'cozy' ? 420 : w.mode === 'challenge' ? 145 : 270;
    l.nextFault = w.time + interval + Math.floor(rng() * 100);
  }
  if (crossing && Math.round(w.time) % 300 === 35 && !l.demandEvent) {
    const shows = [
      { kind: 'gaming', name: 'New game release' },
      { kind: 'office', name: 'Business conference' },
      { kind: 'hotel', name: 'Holiday arrivals' },
      { kind: 'house', name: 'Cup final' },
      { kind: 'studio', name: 'Film festival' },
    ] as const;
    const eligible = shows.filter((show) => [...l.clients.values()].some((c) => c.kind === show.kind && c.population));
    if (eligible.length) {
      const event = pick(rolls(w, 192), [...eligible]);
      l.demandEvent = { ...event, until: w.time + 40 };
      notice(w, event.name + ' · ' + event.kind + ' demand doubled for 40s.');
    }
  }
  // The evening peak is on the same 300-second cycle as the sun. Demand
  // surges apply to mature districts only, leaving the opening undisturbed.
  if (Math.round(w.time) % 300 === 120 && l.population >= 10 && w.time >= l.surgeUntil) {
    const chance = w.mode === 'cozy' ? 0.2 : w.mode === 'challenge' ? 1 : 0.65;
    if (rolls(w, 139)() < chance) {
      l.surgeUntil = w.time + (w.mode === 'cozy' ? 15 : w.mode === 'challenge' ? 55 : 35);
      notice(w, 'Evening rush. Demand is up 60%.');
    }
  }
}
