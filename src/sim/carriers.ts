import { LOGISTICS } from '../config/logistics';
import { seaSpeed } from './weather';
import { mulberry32 } from '../rng';
import { TUNING, moodPace } from '../defs';
import type { World, Segment, Item, Junction } from './world';
import { arrive } from './logistics';
import { roadEffects, tickRoadWear } from './wear';
// All carriers in a component share its crew mood and lab boost.
export function tickLogistics(world: World, dt: number): void {
  const moods = new Map<number, { total: number; n: number }>();
  const boosted = new Set<number>();
  for (const b of world.buildings.values()) {
    if (b.kind === 'lab' && b.working) boosted.add(world.compOf(b.door));
  }
  for (const w of world.workers.values()) {
    const home = world.buildings.get(w.home);
    if (!home) continue;
    const root = world.compOf(home.door);
    let mood = moods.get(root);
    if (!mood) moods.set(root, (mood = { total: 0, n: 0 }));
    mood.total += w.sat;
    mood.n++;
  }
  for (const s of world.segments.values()) {
    const root = world.compOf(s.a);
    const mood = moods.get(root);
    tickCarrier(world, s, dt, mood ? mood.total / mood.n : world.meters.joy, boosted.has(root));
  }
  tickRoadWear(world, dt);
}

function tickCarrier(world: World, s: Segment, dt: number, mood: number, boosted: boolean): void {
  const c = s.carrier;
  c.sat += (mood - c.sat) * Math.min(1, dt * LOGISTICS.moodResponse);
  if (c.load.some((i) => i.good === 'streams')) c.sat = Math.min(1, c.sat + dt * LOGISTICS.streamGain);
  c.moving = false;
  if (s.span) {
    s.foul = Math.max(0, (s.foul ?? 0) - dt);
    if (s.foul > 0) {
      c.phone = true;
      return;
    }
    const extra = Math.max(0, s.len - TUNING.spanBaseLen);
    if (extra > 0 && (c.state === 'fetch' || c.state === 'carry')) {
      const steady = world.support('satellite', s.a) ? LOGISTICS.satelliteFoulMultiplier : 1;
      // Derive each roll from saved state so reloading preserves the crossing.
      const roll = mulberry32(world.seed ^ Math.imul(s.id, 0x9e3779b1) ^ Math.round(world.time * 1000))();
      if (roll < TUNING.spanFoulRate * extra * steady * dt) {
        s.foul = TUNING.spanFoulTime;
        c.phone = true;
        return;
      }
    }
  }
  const surface = roadEffects(s);
  const speed =
    (TUNING.carrierSpeed *
      (s.express ? TUNING.expressSpeed : 1) *
      surface.speed *
      moodPace(c.sat) *
      (s.span ? TUNING.spanSpeedMult * seaSpeed(world, s, c.pos) : 1)) /
    Math.max(1, s.len);
  const cap = (s.span ? TUNING.spanLoad : boosted ? TUNING.labLoad : 1) + (s.express ? TUNING.expressSlots : 0);
  const blockLimit = LOGISTICS.blockedSeconds * surface.blockedPatience;
  const ends = [world.junctions.get(s.a)!, world.junctions.get(s.b)!];

  const moveTo = (target: number): boolean => {
    const d = target - c.pos;
    const step = speed * dt;
    if (Math.abs(d) <= step) {
      c.pos = target;
      return true;
    }
    c.pos += Math.sign(d) * step;
    c.moving = true;
    return false;
  };

  const waitingAt = (j: Junction) => j.items.filter((i) => i.nextSeg === s.id);
  // A bounded head start prevents a priority stream from starving older cargo.
  const rank = (i: Item) => i.waited + (i.good === s.priority ? LOGISTICS.prioritySeconds : 0);
  const oldest = (j: Junction) => waitingAt(j).reduce((m, i) => Math.max(m, rank(i)), -1);

  try {
    if (c.state === 'idle') {
      const wa = oldest(ends[0]);
      const wb = oldest(ends[1]);
      if (wa >= 0 || wb >= 0) {
        c.state = 'fetch';
        c.end = wa >= wb ? 0 : 1;
      } else {
        moveTo(0.5);
        return;
      }
    }

    if (c.state === 'fetch') {
      if (!moveTo(c.end)) return;
      const j = ends[c.end];
      const take = waitingAt(j)
        .sort((x, y) => rank(y) - rank(x))
        .slice(0, cap);
      if (take.length === 0) {
        c.state = 'idle';
        return;
      }
      j.items = j.items.filter((i) => !take.includes(i));
      c.load = take;
      c.state = 'carry';
      c.end = c.end === 0 ? 1 : 0;
      return;
    }

    if (c.state === 'carry') {
      if (!moveTo(c.end)) return;
      const j = ends[c.end];
      const entering = c.load.filter((i) => world.buildings.get(i.dest)?.door === j.id).length;
      const capacity = TUNING.junctionCap - j.items.length;
      if (c.load.length - entering > capacity && c.blocked < blockLimit) {
        c.blocked += dt;
        return;
      }
      c.blocked = 0;
      const load = c.load;
      c.load = [];
      for (const item of load) arrive(world, item, j);
      c.state = waitingAt(j).length > 0 ? 'fetch' : 'idle';
    }
  } finally {
    c.phone = c.state === 'idle' || c.blocked > 0 || c.sat < TUNING.crewPhoneBelow;
  }
}
