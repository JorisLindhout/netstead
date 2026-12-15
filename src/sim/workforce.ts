import { DIFFICULTY } from '../config/difficulty';
import { BUILDINGS, TUNING, moodPace, needsCrew, type BuildingKind } from '../defs';
import type { World, Worker, Building, Segment } from './world';
function hireScore(kind: BuildingKind): number {
  switch (kind) {
    case 'powerStation':
      return 0;
    case 'solarPanel':
    case 'batteryWorks':
    case 'sifter':
    case 'glassworks':
    case 'workshop':
    case 'diver':
      return 1;
    case 'streamer':
    case 'editor':
    case 'recorder':
      return 2;
    case 'cableYard':
      return 3;
    default:
      return 4;
  }
}

export function sendHome(world: World, w: Worker): void {
  const jobDoor = w.job != null ? world.buildings.get(w.job)?.door : undefined;
  w.job = null;
  const home = world.buildings.get(w.home);
  if (!home) {
    rehome(world, w);
    return;
  }
  if (jobDoor && w.state === 'job') {
    w.state = 'walk';
    w.path = [jobDoor];
    w.pathI = 0;
    w.along = 0;
  }
  startWalk(world, w, home.door);
}

export function rehome(world: World, w: Worker): void {
  for (const b of world.buildings.values()) {
    if (!world.bedsOf(b) || world.occupantsOf(b.id) >= world.bedsOf(b)) continue;
    w.home = b.id;
    sendHome(world, w);
    return;
  }
  world.workers.delete(w.id);
}

function startWalk(world: World, w: Worker, destDoor: number): void {
  const from =
    w.state === 'walk' && w.path[w.pathI]
      ? w.path[w.pathI]
      : w.state === 'job' && w.job
        ? (world.buildings.get(w.job)?.door ?? destDoor)
        : (world.buildings.get(w.home)?.door ?? destDoor);
  const path = world.junctionPath(from, destDoor);
  if (!path) {
    w.path = [];
    w.pathI = 0;
    w.along = 0;
    if (w.job && destDoor !== world.buildings.get(w.home)?.door) {
      w.job = null;
    }
    w.state = 'home';
    return;
  }
  if (path.length === 1) {
    w.path = path;
    w.pathI = 0;
    w.along = 0;
    arriveCrew(world, w);
    return;
  }
  w.path = path;
  w.pathI = 0;
  w.along = 0;
  w.state = 'walk';
}

export function segmentBetween(world: World, a: number, b: number): Segment | undefined {
  const j = world.junctions.get(a);
  if (!j) return;
  for (const sid of j.segs) {
    const s = world.segments.get(sid)!;
    if ((s.a === a && s.b === b) || (s.a === b && s.b === a)) return s;
  }
}

function arriveCrew(world: World, w: Worker): void {
  if (w.job) {
    const job = world.buildings.get(w.job);
    if (job?.state === 'empty') {
      job.state = 'active';
      job.pulse = 1;
      w.state = 'job';
      world.version++;
      return;
    }
    w.job = null;
  }
  w.state = 'home';
  w.path = [];
}

export function tickCrew(world: World, dt: number): void {
  const empty = [...world.buildings.values()].filter((b) => b.state === 'empty' && needsCrew(b.kind));
  empty.sort((a, b) => Number(b.priority) - Number(a.priority) || hireScore(a.kind) - hireScore(b.kind));
  for (const b of empty) {
    let claimed = false;
    for (const w of world.workers.values()) if (w.job === b.id) claimed = true;
    if (claimed) continue;
    const dest = world.junctions.get(b.door);
    if (!dest || dest.segs.length === 0) continue;
    const root = world.compOf(b.door);
    let hire: Worker | undefined;
    for (const w of world.workers.values()) {
      if (w.state !== 'home' || w.job) continue;
      const home = world.buildings.get(w.home);
      if (!home || world.compOf(home.door) !== root) continue;
      hire = w;
      break;
    }
    if (!hire) {
      for (const w of world.workers.values()) {
        if (!canPullCrew(world, w, root, b.kind)) continue;
        hire = w;
        break;
      }
    }
    if (!hire) continue;
    assignJob(world, hire, b);
  }

  for (const w of world.workers.values()) {
    if (w.state === 'walk') {
      stepWalk(world, w, dt);
      w.phone = w.sat < TUNING.crewPhoneBelow;
    } else if (w.state === 'job') tickCrewJob(world, w, dt);
    else tickCrewHome(world, w, dt);
  }
}

/** Idle at a piled-up lower-priority job? Pull them to something more important. */
function canPullCrew(world: World, w: Worker, root: number, emptyKind: BuildingKind): boolean {
  if (w.state !== 'job' || w.job == null) return false;
  const job = world.buildings.get(w.job);
  if (!job || job.wantWork || job.working) return false;
  const def = BUILDINGS[job.kind];
  if (!def.output || job.out < TUNING.outputCap) return false;
  if (world.compOf(job.door) !== root) return false;
  return hireScore(emptyKind) < hireScore(job.kind);
}

function assignJob(world: World, w: Worker, dest: Building): void {
  const prev = w.job != null ? world.buildings.get(w.job) : undefined;
  if (w.state === 'job' && prev) {
    w.state = 'walk';
    w.path = [prev.door];
    w.pathI = 0;
    w.along = 0;
    if (prev !== dest && prev.state === 'active' && needsCrew(prev.kind)) {
      prev.state = 'empty';
      world.version++;
    }
  }
  w.job = dest.id;
  startWalk(world, w, dest.door);
}

function stepWalk(world: World, w: Worker, dt: number): void {
  if (w.pathI >= w.path.length - 1) {
    arriveCrew(world, w);
    return;
  }
  const a = w.path[w.pathI];
  const b = w.path[w.pathI + 1];
  const seg = segmentBetween(world, a, b);
  if (!seg) {
    if (w.job) startWalk(world, w, world.buildings.get(w.job)?.door ?? a);
    else sendHome(world, w);
    return;
  }
  w.along += ((TUNING.workerSpeed * moodPace(w.sat)) / Math.max(1, seg.len)) * dt;
  if (w.along >= 1) {
    w.pathI++;
    w.along = 0;
    if (w.pathI >= w.path.length - 1) arriveCrew(world, w);
  }
}

function crewDecay(world: World): number {
  return TUNING.crewDecay * DIFFICULTY[world.mode].crewDecay;
}

function tickCrewJob(world: World, w: Worker, dt: number): void {
  const b = world.buildings.get(w.job!);
  if (b?.state === 'upgrading') return;
  if (!b || b.state !== 'active') {
    sendHome(world, w);
    return;
  }
  const def = BUILDINGS[b.kind];
  w.sat = Math.max(0, w.sat - dt * crewDecay(world) * (b.working ? TUNING.workingDecay : TUNING.idleDecay));
  const snack = !b.working || w.sat < TUNING.breakThreshold;
  if (snack && w.sat < TUNING.streamThreshold && b.inv.streams > 0) {
    b.inv.streams--;
    w.sat = Math.min(1, w.sat + TUNING.crewScrollGain);
    b.pulse = Math.max(b.pulse, 0.45);
  } else if (def.output === 'streams' && b.working) {
    w.sat = Math.min(1, w.sat + dt * TUNING.restGain);
  }
  w.phone = !b.working || w.sat < TUNING.crewPhoneBelow;
  b.sat = w.sat;
}

/** Idle crew collect Streams from their nearest home. */
function tickCrewHome(world: World, w: Worker, dt: number): void {
  w.sat = Math.max(0, w.sat - dt * crewDecay(world) * TUNING.idleDecay);
  if (w.sat < TUNING.streamThreshold) {
    const home = world.buildings.get(w.home);
    if (home && home.inv.streams > 0) {
      home.inv.streams--;
      w.sat = Math.min(1, w.sat + TUNING.crewScrollGain);
    }
  }
  w.phone = true;
}
