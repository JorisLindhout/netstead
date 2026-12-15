import { DAMAGE, type Incident } from './events';
import { GOALS } from '../config/progression';
import type { World } from './world';

import { achievements } from '../content/en/simulation';
export { achievements };
// This listener runs synchronously, even in a headless simulation or a multi-tick frame.
export function trackIncident(w: World, event: Incident) {
  const l = w.living;
  if (event.kind === 'frontArrived') {
    delete l.stormTrial;
    if (
      event.weather === 'storm' &&
      l.online === l.population &&
      l.population >= GOALS.first &&
      [...l.clients.values()].some((c) => c.land === event.land && c.population)
    ) {
      l.stormTrial = { land: event.land, damaged: false };
    }
  } else if (event.kind === 'linkDamaged' && event.cause === DAMAGE.storm && l.stormTrial) {
    l.stormTrial.damaged = true;
  }
}
// Sample on the simulation clock so saving, undo and fast-forward all agree.
export function recordAchievements(w: World) {
  const l = w.living;
  const earned = l.achievements;
  if (l.online >= GOALS.first) earned.settlers ??= w.time;
  if (l.population >= GOALS.town) earned.growth ??= w.time;
  if (l.online >= GOALS.metropolis) earned.metropolis ??= w.time;
  if (l.repairs > 0) earned.recovery ??= w.time;
  if (l.income > 0) earned.profitable ??= w.time;
  if (!('loop' in earned) && [...l.links.values()].some((s) => s.redundant)) earned.loop = w.time;
  if (!('regional' in earned)) {
    const islands = new Set<number>();
    for (const c of l.clients.values()) if (c.population && c.served > 0) islands.add(c.land);
    if (islands.size >= GOALS.islands) earned.regional = w.time;
  }
}

// Evaluate each simulated second: the ten-second chart can hide short outages.
export function trackReliability(w: World) {
  const l = w.living;
  const earned = l.achievements;
  l.qualitySeconds = l.population >= GOALS.first && l.uptime >= GOALS.steady ? l.qualitySeconds + 1 : 0;
  if (l.qualitySeconds >= GOALS.steadySeconds) earned.reliable ??= w.time;

  const trial = l.stormTrial;
  if (trial) {
    if (
      l.population < GOALS.first ||
      l.online !== l.population ||
      ![...l.clients.values()].some((c) => c.land === trial.land && c.population)
    ) {
      delete l.stormTrial;
    } else if (!l.weather) {
      if (trial.damaged && !('stormproof' in earned)) {
        earned.stormproof = w.time;
        l.balance += GOALS.stormReward;
      }
      delete l.stormTrial;
    }
  }

  if ('nines' in earned) return;
  const window = l.availability;
  if (l.population < GOALS.uptimeResidents) {
    window.length = 0;
    return;
  }
  window.push({ residents: l.population, offline: l.population - l.online });
  if (window.length > GOALS.uptimeSeconds) window.shift();
  if (window.length === GOALS.uptimeSeconds) {
    let residents = 0,
      offline = 0;
    for (const sample of window) {
      residents += sample.residents;
      offline += sample.offline;
    }
    if (offline * GOALS.uptimeDenominator <= residents) {
      earned.nines = w.time;
      l.balance += GOALS.uptimeReward;
      window.length = 0;
    }
  }
}
