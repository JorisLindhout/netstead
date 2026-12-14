import { distance, toWorld, type Hex } from '../hex';
import type { World, Building, Segment } from './world';
import type { Fault, Front } from './living';

export const WEATHER_COST = 180;

export function weatherStation(w: World): Building | undefined {
  const hub = [...w.buildings.values()].find((b) => b.kind === 'hub');
  if (!hub) return;
  const component = w.compOf(hub.door);
  for (const b of w.buildings.values()) {
    if (b.kind === 'depot' && b.state === 'active' && b.working && w.compOf(b.door) === component) return b;
  }
}

// Research stays unlocked if the original depot is demolished. Live telemetry
// still needs at least one staffed, powered depot on the Hub's physical network.
export function researchWeather(w: World): string | null {
  if (w.living.weatherResearch) return 'Weather Station already researched.';
  if (!weatherStation(w)) return 'Connect a working Maintenance Depot to the Hub first.';
  if (w.living.balance < WEATHER_COST) return 'Weather Station research costs ' + WEATHER_COST + ' credits.';
  w.living.balance -= WEATHER_COST;
  w.living.weatherResearch = true;
  return null;
}

export function forecastLead(w: World): number {
  return w.living.weatherResearch && weatherStation(w) ? 100 : 45;
}

function covered(f: Front, h: Hex) {
  const p = toWorld(h);
  return Math.hypot(p.x - f.x, p.z - f.z) <= f.radius;
}

export function productionRate(w: World, b: Building): number {
  const f = w.living.weather;
  if (!f) return 1;
  if (b.kind === 'solarPanel' && covered(f, b)) return { rain: 0.75, storm: 0.55, fog: 0.85, heat: 1 }[f.kind];
  if (f.kind !== 'heat' || (b.kind !== 'datacenter' && b.kind !== 'streamer') || !covered(f, b)) return 1;
  for (const cooler of w.buildings.values()) {
    if (
      cooler.kind === 'cooler' &&
      cooler.state === 'active' &&
      cooler.working &&
      distance(b, cooler) <= 3 &&
      w.compOf(b.door) === w.compOf(cooler.door)
    )
      return 1;
  }
  return 0.75;
}

export function seaSpeed(w: World, s: Segment, position: number): number {
  const f = w.living.weather;
  if (!s.span || f?.kind !== 'fog') return 1;
  // Use the current point on the route so the vessel speeds back up as it
  // emerges from a fog bank, even on a very long cable.
  const t = position * (s.path.length - 1);
  const i = Math.min(Math.floor(t), s.path.length - 2);
  const a = s.path[i],
    b = s.path[i + 1];
  return covered(f, { q: a.q + (b.q - a.q) * (t - i), r: a.r + (b.r - a.r) * (t - i) }) ? 0.65 : 1;
}

export function repairRate(w: World, f: Fault): number {
  const s = w.segments.get(f.segment);
  return (f.depot === null ? 1 : 4) * (f.priority ? 1.5 : 1) * (s ? seaSpeed(w, s, 0.5) : 1);
}
