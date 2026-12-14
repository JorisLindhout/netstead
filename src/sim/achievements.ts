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
  if (!('reliable' in earned) && l.population >= 10 && l.uptime >= 0.95) {
    for (let i = l.history.length - 1; i >= 0; i--) {
      const sample = l.history[i];
      if (sample.population < 10 || sample.uptime < 0.95) break;
      if (w.time - sample.time >= 120 - 1e-6) {
        earned.reliable = w.time;
        break;
      }
    }
  }
}
