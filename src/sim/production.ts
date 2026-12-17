import { WEATHER } from '../config/weather';
import { SPECIALTY } from './mapgen';
import { productionRate } from './weather';
import { BUILDINGS, TUNING, moodPace, patchYield, type PatchKind } from '../defs';
import { distance, type Hex } from '../hex';
import { tickConstruction } from './construction';
import type { World, Building, Tile } from './world';

export function tickBuilding(world: World, b: Building, dt: number): void {
  b.pulse = Math.max(0, b.pulse - dt * 2.5);
  const def = BUILDINGS[b.kind];

  if (b.state === 'site' || b.state === 'upgrading') return tickConstruction(world, b, dt);

  if (b.state === 'empty') {
    b.wantWork = false;
    b.working = false;
    return;
  }

  const w = workPace(world, b);
  const speed = TUNING.tiers[b.tier].speed;

  switch (b.kind) {
    case 'hub':
    case 'cache':
    case 'hotspot':
    case 'powerStation':
      return;
    case 'neighbor':
      return;
    case 'depot':
    case 'cooler':
    case 'satellite':
    case 'recycler':
      b.wantWork = true;
      b.working = b.warm >= TUNING.operationalPower;
      return;
    case 'lab':
      if (b.burn <= 0 && b.inv.content > 0) {
        b.inv.content--;
        b.burn = def.time!;
        b.pulse = 1;
      }
      b.wantWork = b.burn > 0;
      b.working = b.wantWork && b.warm >= TUNING.operationalPower;
      b.starved = b.wantWork ? 0 : b.starved + dt;
      if (b.working) b.burn -= dt;
      return;
    case 'cableYard': {
      const p = world.project;
      const mine = p && world.cableYardFor(p.from)?.id === b.id;
      const copperNeed = p?.copperNeed ?? TUNING.spanCopper;
      const hardwareNeed = p?.hardwareNeed ?? TUNING.spanHardware;
      const workNeed = p?.workNeed ?? TUNING.spanWork;
      const mat = p ? Math.min(p.copper / copperNeed, p.hardware / hardwareNeed) : 0;
      b.wantWork = !!mine && p!.progress < mat;
      b.working = b.wantWork && w > 0;
      if (b.working) p!.progress = Math.min(mat, p!.progress + (dt * w) / workNeed);
      return;
    }
  }

  if (def.input) {
    if (!b.busy && b.inv[def.input] > 0 && b.out + (def.batch ?? 1) <= TUNING.outputCap) {
      b.inv[def.input]--;
      b.busy = true;
    }
    b.wantWork = b.busy;
    b.starved = !b.busy && b.inv[def.input] === 0 && b.out < TUNING.outputCap ? b.starved + dt : 0;
  } else {
    b.wantWork = b.out < TUNING.outputCap;
  }
  const source = def.patch ? nearestPatch(world, b, def.patch) : null;
  if (def.patch && !source) b.wantWork = false;
  b.working = b.wantWork && w > 0;
  let yieldMul = (source ? patchYield(source.wealth) : 1) * productionRate(world, b);
  const specialty = world.lands[b.land].specialty;
  if (
    (specialty === SPECIALTY.solar && b.kind === 'solarPanel') ||
    (specialty === SPECIALTY.content && def.output && ['bits', 'content', 'streams'].includes(def.output))
  ) {
    yieldMul *= TUNING.specialtyMultiplier;
  }
  if (def.input && b.working) {
    for (const other of world.buildings.values()) {
      if (
        other.kind === 'cooler' &&
        other.working &&
        distance(b, other) <= WEATHER.coolingRadius &&
        world.compOf(b.door) === world.compOf(other.door)
      ) {
        yieldMul *= TUNING.coolerMultiplier;
        break;
      }
    }
  }
  if (b.working && def.time) {
    b.progress += (dt * w * speed * yieldMul) / def.time;
    if (source) {
      source.wealth = Math.max(0, source.wealth - dt * TUNING.patchDrain);
      if (source.wealth <= 0) world.clearExhaustedPatch(source);
    }
    if (b.progress >= 1) {
      b.progress = 0;
      b.out += def.batch ?? 1;
      if (def.output) world.produced[def.output] += def.batch ?? 1;
      b.busy = false;
      b.pulse = 1;
    }
  }
}

/** Closest matching patch in harvest range; ties go to the fatter one. */
function nearestPatch(world: World, h: Hex, kind: PatchKind): Tile | null {
  let best: Tile | null = null;
  let bestD = Infinity;
  let bestW = -1;
  for (const p of world.patchTiles) {
    if (p.patch !== kind) continue;
    const d = distance(p, h);
    if (d > TUNING.harvestReach) continue;
    if (d < bestD || (d === bestD && p.wealth > bestW)) {
      best = p;
      bestD = d;
      bestW = p.wealth;
    }
  }
  return best;
}

function workPace(world: World, b: Building): number {
  const w = b.warm < TUNING.minPower ? 0 : b.warm;
  const sat = world.crewAt(b)?.sat ?? 0;
  const striking = world.riotAge >= world.riotGrace * TUNING.strikeFraction && BUILDINGS[b.kind].output !== 'streams';
  // Two-thirds pace so watching a recipe finish feels like the journey.
  return w * moodPace(sat) * (striking ? TUNING.strikeRate : 1) * TUNING.workRate;
}
