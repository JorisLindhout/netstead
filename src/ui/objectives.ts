import { BUILDINGS, type BuildingKind, TUNING } from '../defs';
import { achievements } from '../sim/achievements';
import type { World } from '../sim/world';
import type { ToolId } from './hud';

export interface Objective {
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
    w.meters.uptime >= 90 &&
    l.online >= 50 &&
    l.uptime >= 0.9
  );
}

export function objectives(w: World): Objective[] {
  const buildings = Array.from(w.buildings.values());
  const hub = buildings.find((b) => b.kind === 'hub')!;
  const home = w.compOf(hub.door);
  const result: Objective[] = [
    {
      label: 'Make your first Link',
      tip: 'Drag from the Hub’s Node (lower-right) onto open ground.',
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
      label: kind === 'hotspot' ? `${def.name} ${homes}` : def.name,
      tool: placed && !online ? 'path' : kind,
      tip: placed ? 'Drag from its door to your Hub network.' : def.blurb,
      done: online,
    });
  }
  const reached = w.lands.filter((l) => l.reached).length;
  const satellite = buildings.some((b) => b.kind === 'satellite' && b.state === 'active');
  result.push(
    {
      label: 'Connect a second island',
      tip: 'Drag from a shore Node across open water.',
      tool: 'span',
      done: reached > 1,
    },
    {
      label: 'Build a backup route',
      tip: 'Join two connected Nodes by a second path so a cut can be bypassed.',
      tool: 'path',
      done: 'loop' in w.living.achievements,
    },
    {
      label: 'Serve three islands',
      tip: 'Leave open lots near Nodes and keep spare bandwidth so clients settle on three islands.',
      tool: 'path',
      done: 'regional' in w.living.achievements,
    },
    {
      label: `Connect every island · ${reached}/${w.lands.length}`,
      tip: satellite
        ? 'A powered Satellite Station steadies long Sea Cables against fouls.'
        : 'Long crossings foul more. A Satellite Station steadies them.',
      tool: 'span',
      done: reached === w.lands.length,
    },
    {
      label: 'Reach 90% Health and Service',
      tip: 'Bring 50 residents online. Keep settlement Health and Service at 90% or higher.',
      done: campaignReady(w),
    },
  );
  return result;
}

/** Home build chain finished — island / service phase starts. */
export function tutorialDone(w: World) {
  const goals = objectives(w);
  const idx = goals.findIndex((o) => o.label.startsWith('Connect a second'));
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
    label: Number.isFinite(time) ? `Riot in ${time}s` : 'Joy is low',
    tip: 'Supply Streams or call for a delivery.',
    done: false,
  };
}
