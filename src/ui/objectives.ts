import { objectivesText } from '../content/en/objectivesText';
import { GOALS } from '../config/progression';
import { BUILDINGS, type BuildingKind, TUNING } from '../defs';
import { achievements } from '../content/en/simulation';
import type { World } from '../sim/world';
import type { ToolId } from './tools';

export interface Objective {
  id:
    | 'firstLink'
    | 'secondIsland'
    | 'backup'
    | 'regionalService'
    | 'allIslands'
    | 'health'
    | 'riot'
    | `build:${BuildingKind}:${number}`
    | `achievement:${(typeof achievements)[number]['id']}`;
  label: string;
  tip: string;
  tool?: ToolId;
  done: boolean;
}

export const chain: BuildingKind[] = [
  'solarPanel',
  'batteryWorks',
  'powerStation',
  'hotspot',
  'sifter',
  'glassworks',
  'workshop',
  'hotspot',
  'recorder',
  'editor',
  'streamer',
  'hotspot',
  'diver',
  'cableYard',
];

export function campaignReady(w: World) {
  const l = w.living;
  return (
    'loop' in l.achievements &&
    'regional' in l.achievements &&
    w.lands.every((land) => land.reached) &&
    w.meters.uptime >= GOALS.finalHealth &&
    l.online >= GOALS.finalOnline &&
    l.uptime >= GOALS.finalService
  );
}

export function objectives(w: World): Objective[] {
  const buildings = Array.from(w.buildings.values());
  const hub = buildings.find((b) => b.kind === 'hub')!;
  const home = w.compOf(hub.door);
  const result: Objective[] = [
    {
      id: 'firstLink',
      label: objectivesText.makeYourFirstLink,
      tip: objectivesText.firstLinkTip,
      tool: 'path',
      done: !!w.junctions.get(hub.door)?.segs.length,
    },
  ];
  let homes = 0;
  for (const kind of chain) {
    const def = BUILDINGS[kind];
    const needed = kind === 'hotspot' ? ++homes : 1;
    const same = buildings.filter((b) => b.kind === kind);
    const placed = same.length >= needed;
    const online = same.filter((b) => w.compOf(b.door) === home).length >= needed;
    result.push({
      id: `build:${kind}:${needed}`,
      label: kind === 'hotspot' ? `${def.name} ${homes}` : def.name,
      tool: placed && !online ? 'path' : kind,
      tip: placed ? objectivesText.connectTip : def.blurb,
      done: online,
    });
  }
  const reached = w.lands.filter((l) => l.reached).length;
  const satellite = buildings.some((b) => b.kind === 'satellite' && b.state === 'active');
  result.push(
    {
      id: 'secondIsland',
      label: objectivesText.connectASecondIsland,
      tip: objectivesText.shoreTip,
      tool: 'span',
      done: reached > 1,
    },
    {
      id: 'backup',
      label: objectivesText.buildABackupRoute,
      tip: objectivesText.backupTip,
      tool: 'path',
      done: 'loop' in w.living.achievements,
    },
    {
      id: 'regionalService',
      label: objectivesText.regionalGoal,
      tip: objectivesText.regionalTip,
      tool: 'path',
      done: 'regional' in w.living.achievements,
    },
    {
      id: 'allIslands',
      label: objectivesText.connectEveryIsland(reached, w.lands.length),
      tip: satellite ? objectivesText.satelliteEffect : objectivesText.satelliteTip,
      tool: 'span',
      done: reached === w.lands.length,
    },
    {
      id: 'health',
      label: objectivesText.healthGoal,
      tip: objectivesText.healthTip,
      done: campaignReady(w),
    },
  );
  return result;
}

/** Home build chain finished — island / service phase starts. */
export function tutorialDone(w: World) {
  const goals = objectives(w);
  const idx = goals.findIndex((o) => o.id === 'secondIsland');
  return idx >= 0 && goals.slice(0, idx).every((o) => o.done);
}

// The campaign also uses the regional and backup route milestones.
export function serviceObjectives(w: World): Objective[] {
  const depot = [...w.buildings.values()].find((b) => b.kind === 'depot');
  const steps: Record<(typeof achievements)[number]['id'], ToolId> = {
    settlers: 'junction',
    growth: 'path',
    metropolis: 'junction',
    regional: 'path',
    loop: 'path',
    recovery: depot ? 'path' : 'depot',
    profitable: 'junction',
    reliable: 'path',
    stormproof: 'path',
    nines: 'path',
  };
  return achievements.map((a) => ({
    id: `achievement:${a.id}`,
    label: a.goal,
    tip: a.name,
    tool: steps[a.id],
    done: a.id in w.living.achievements,
  }));
}

export function urgentObjective(w: World): Objective | null {
  if (w.lost || w.meters.joy * 100 >= TUNING.riotJoy) return null;
  const time = Math.max(0, Math.ceil(w.riotGrace - w.riotAge));
  return {
    id: 'riot',
    label: Number.isFinite(time) ? objectivesText.riotCountdown(time) : objectivesText.joyIsLow,
    tip: objectivesText.joyTip,
    done: false,
  };
}
