import { feedback } from '../content/en/simulation';
import { BUILDINGS, needsCrew, TUNING } from '../defs';
import { copy } from '../copy';
import type { World } from './world';

export function tickMeters(world: World, dt: number): void {
  let bunks = 0;
  let satSum = 0;
  let processors = 0;
  let starved = 0;
  let jobs = 0;
  let staffed = 0;
  let workplaces = 0;
  let warmSum = 0;
  let idleHome = 0;
  for (const b of world.buildings.values()) {
    const def = BUILDINGS[b.kind];
    if (def.capacity && (b.state === 'active' || b.kind === 'hub')) bunks += def.capacity;
    if (needsCrew(b.kind) && (b.state === 'empty' || b.state === 'active')) {
      jobs++;
      if (b.state === 'active') staffed++;
    }
    if ((b.state === 'empty' || b.state === 'active') && def.power > 0) {
      if (b.kind !== 'cableYard' || b.wantWork) {
        workplaces++;
        warmSum += b.warm;
      }
    }
    if (b.state !== 'active') continue;
    if (def.input && b.kind !== 'powerStation') {
      processors++;
      if (b.starved > 8) starved++;
    }
  }
  for (const w of world.workers.values()) {
    satSum += w.sat;
    if (w.state === 'home') idleHome++;
  }
  const crewN = world.workers.size;
  world.stats.capacity = bunks;
  world.stats.neighbors = crewN;
  world.stats.jobs = jobs;
  world.stats.staffed = staffed;

  let longWait = 0;
  for (const j of world.junctions.values()) for (const i of j.items) if (i.waited > 6) longWait++;

  let roadN = 0;
  let idleRoads = 0;
  let roadLen = 0;
  for (const s of world.segments.values()) {
    if (s.span) continue;
    roadN++;
    roadLen += s.len;
    if (
      !world.living.links.get(s.id)?.redundant &&
      !world.living.links.get(s.id)?.load &&
      s.carrier.state === 'idle' &&
      s.carrier.load.length === 0
    )
      idleRoads++;
  }
  const busyNetwork = processors > 0 || staffed > 0 || world.allItems().length > 0;
  const unusedRoads = busyNetwork && roadN > 0 ? idleRoads / roadN : 0;
  const meanLen = roadN ? roadLen / roadN : 0;
  const longRoads = Math.max(0, Math.min(1, (meanLen - 4) / 8));

  const { supply, demand } = world.stats;
  const powerNeed = Math.max(demand, workplaces * 0.6);
  const served = workplaces ? warmSum / workplaces : 1;
  const coverage = powerNeed > 0 ? Math.min(1, supply / powerNeed) : supply > TUNING.hubPower + 0.5 ? 0.7 : 1;
  let powerRaw = Math.max(0, Math.min(1, served * coverage));
  if (powerNeed > 0 && supply / powerNeed > 2) {
    powerRaw *= 1 - 0.2 * Math.min(1, (supply / powerNeed - 2) / 3);
  }

  const joyRaw = crewN ? Math.min(1, satSum / crewN / TUNING.joySatFull) : jobs ? 0.35 : 1;
  const emptyJobs = jobs ? 1 - staffed / jobs : 0;
  // Before workplaces exist, idle crew at the Hub are waiting — not understaffed.
  const idleCrew = jobs && crewN ? idleHome / crewN : 0;
  const emptyBunks = bunks > 0 ? Math.max(0, (bunks - crewN) / bunks) : 0;
  const capacityRaw = Math.max(0, 1 - 0.45 * emptyJobs - 0.35 * idleCrew - 0.2 * emptyBunks);

  const congestion = Math.min(1, longWait / (3 + world.junctions.size * 0.5));
  const starve = processors ? starved / processors : 0;
  const flowRaw = Math.max(0, 1 - 0.35 * congestion - 0.25 * starve - 0.25 * unusedRoads - 0.15 * longRoads);

  const k = Math.min(1, dt * 0.8);
  const m = world.meters;
  m.joy += (joyRaw - m.joy) * k;
  m.power += (powerRaw - m.power) * k;
  m.flow += (flowRaw - m.flow) * k;
  m.capacity += (capacityRaw - m.capacity) * k;
  m.uptime = Math.round(
    (m.joy * TUNING.uptimeJoy +
      m.power * TUNING.uptimePower +
      m.flow * TUNING.uptimeFlow +
      m.capacity * TUNING.uptimeCapacity) *
      100,
  );

  if (world.mode === 'cozy') {
    world.riotAge = 0;
    return;
  }
  if (m.joy * 100 < TUNING.riotJoy) {
    if (world.riotAge === 0) {
      world.events.push({ type: 'toast', text: copy.toast.riotWarning(TUNING.riotJoy) });
    }
    const strike = world.riotGrace / 2;
    if (world.riotAge < strike && world.riotAge + dt >= strike) {
      world.events.push({ type: 'toast', text: feedback.slowdown });
    }
    world.riotAge += dt;
    if (world.riotAge >= world.riotGrace) {
      world.lost = true;
      world.events.push({ type: 'riot' });
    }
  } else {
    world.riotAge = Math.max(0, world.riotAge - dt * 1.5);
  }
}
