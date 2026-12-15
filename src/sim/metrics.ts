import { HEALTH } from '../config/health';
import { BUILDINGS, needsCrew, TUNING } from '../defs';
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
      if (b.starved > HEALTH.starvedAfter) starved++;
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
  for (const j of world.junctions.values()) for (const i of j.items) if (i.waited > HEALTH.longWait) longWait++;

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
  const longRoads = Math.max(0, Math.min(1, (meanLen - HEALTH.longRoadStart) / HEALTH.longRoadRange));

  const { supply, demand } = world.stats;
  const powerNeed = Math.max(demand, workplaces * HEALTH.workplaceNeed);
  const served = workplaces ? warmSum / workplaces : 1;
  const coverage =
    powerNeed > 0
      ? Math.min(1, supply / powerNeed)
      : supply > TUNING.hubPower + HEALTH.idleSupplyMargin
        ? HEALTH.idlePowerScore
        : 1;
  let powerRaw = Math.max(0, Math.min(1, served * coverage));
  if (powerNeed > 0 && supply / powerNeed > HEALTH.surplusLimit) {
    powerRaw *=
      1 - HEALTH.surplusPenalty * Math.min(1, (supply / powerNeed - HEALTH.surplusLimit) / HEALTH.surplusRange);
  }

  const joyRaw = crewN ? Math.min(1, satSum / crewN / TUNING.joySatFull) : jobs ? HEALTH.vacantJoy : 1;
  const emptyJobs = jobs ? 1 - staffed / jobs : 0;
  // Before workplaces exist, idle crew at the Hub are waiting — not understaffed.
  const idleCrew = jobs && crewN ? idleHome / crewN : 0;
  const emptyBunks = bunks > 0 ? Math.max(0, (bunks - crewN) / bunks) : 0;
  const capacityRaw = Math.max(
    0,
    1 - HEALTH.emptyJobs * emptyJobs - HEALTH.idleCrew * idleCrew - HEALTH.emptyBunks * emptyBunks,
  );

  const congestion = Math.min(1, longWait / (HEALTH.queueAllowance + world.junctions.size * HEALTH.queuePerJunction));
  const starve = processors ? starved / processors : 0;
  const flowRaw = Math.max(
    0,
    1 -
      HEALTH.congestion * congestion -
      HEALTH.starvation * starve -
      HEALTH.unusedRoads * unusedRoads -
      HEALTH.longRoads * longRoads,
  );

  const k = Math.min(1, dt * HEALTH.smoothing);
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
      world.events.push({ type: 'toast', message: { id: 'riotWarning', line: TUNING.riotJoy } });
    }
    const strike = world.riotGrace * TUNING.strikeFraction;
    if (world.riotAge < strike && world.riotAge + dt >= strike) {
      world.events.push({ type: 'toast', message: 'slowdown' });
    }
    world.riotAge += dt;
    if (world.riotAge >= world.riotGrace) {
      world.lost = true;
      world.events.push({ type: 'riot' });
    }
  } else {
    world.riotAge = Math.max(0, world.riotAge - dt * HEALTH.riotRecovery);
  }
}
