import type { World } from './world';

export const achievements = [
  { id: 'settlers', name: 'First neighborhood', goal: 'Bring 10 residents online.' },
  { id: 'growth', name: 'Small town', goal: 'Grow the population to 100.' },
  { id: 'metropolis', name: 'Metropolis', goal: 'Bring 1,000 residents online at once.' },
  { id: 'regional', name: 'Island hopping', goal: 'Serve residents on three islands.' },
  { id: 'loop', name: 'Second way home', goal: 'Build a redundant Link with a backup route.' },
  { id: 'recovery', name: 'Back in business', goal: 'Complete a repair.' },
  { id: 'profitable', name: 'In the black', goal: 'Earn positive net income.' },
  { id: 'reliable', name: 'Steady signal', goal: 'Keep service at 95% or higher for two minutes with 10 residents.' },
  {
    id: 'stormproof',
    name: 'Stormproof',
    goal: 'Keep everyone online through a damaging storm on a populated island with 10+ residents across the network. Earn 180 credits.',
  },
  {
    id: 'nines',
    name: 'Five nines',
    goal: 'Maintain 99.999% uptime over ten minutes with 50+ residents. Earn 300 credits.',
  },
] as const;

// Sample on the simulation clock so saving, undo and fast-forward all agree.
export function recordAchievements(w: World) {
  const l = w.living;
  const earned = l.achievements;
  if (l.online >= 10) earned.settlers ??= w.time;
  if (l.population >= 100) earned.growth ??= w.time;
  if (l.online >= 1000) earned.metropolis ??= w.time;
  if (l.repairs > 0) earned.recovery ??= w.time;
  if (l.income > 0) earned.profitable ??= w.time;
  if (!('loop' in earned) && [...l.links.values()].some((s) => s.redundant)) earned.loop = w.time;
  if (!('regional' in earned)) {
    const islands = new Set<number>();
    for (const c of l.clients.values()) if (c.population && c.served > 0) islands.add(c.land);
    if (islands.size >= 3) earned.regional = w.time;
  }
}

// Evaluate each simulated second: the ten-second chart can hide short outages.
export function trackReliability(w: World) {
  const l = w.living;
  const earned = l.achievements;
  l.qualitySeconds = l.population >= 10 && l.uptime >= 0.95 ? l.qualitySeconds + 1 : 0;
  if (l.qualitySeconds >= 120) earned.reliable ??= w.time;

  const trial = l.stormTrial;
  if (trial) {
    if (
      l.population < 10 ||
      l.online !== l.population ||
      ![...l.clients.values()].some((c) => c.land === trial.land && c.population)
    ) {
      delete l.stormTrial;
    } else if (!l.weather) {
      if (trial.damaged && !('stormproof' in earned)) {
        earned.stormproof = w.time;
        l.balance += 180;
      }
      delete l.stormTrial;
    }
  }

  if ('nines' in earned) return;
  const window = l.availability;
  if (l.population < 50) {
    window.length = 0;
    return;
  }
  window.push({ residents: l.population, offline: l.population - l.online });
  if (window.length > 600) window.shift();
  if (window.length === 600) {
    let residents = 0,
      offline = 0;
    for (const sample of window) {
      residents += sample.residents;
      offline += sample.offline;
    }
    if (offline * 100000 <= residents) {
      earned.nines = w.time;
      l.balance += 300;
      window.length = 0;
    }
  }
}
