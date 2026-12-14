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

const chain: BuildingKind[] = [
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

export function objectives(w: World): Objective[] {
  const buildings = Array.from(w.buildings.values());
  const hub = buildings.find((b) => b.kind === 'hub')!;
  const home = w.compOf(hub.door);
  const result: Objective[] = [
    {
      label: 'Make your first Link',
      tip: 'Drag from the Hub to open ground.',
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
      label: `Connect every island · ${reached}/${w.lands.length}`,
      tip: satellite
        ? 'A powered Satellite Station steadies long Sea Cables against fouls.'
        : 'Long crossings foul more. A Satellite Station steadies them.',
      tool: 'span',
      done: reached === w.lands.length,
    },
    {
      label: 'Reach 90% Uptime',
      tip: 'Keep Power and Streams flowing and staff your buildings.',
      done: reached === w.lands.length && w.meters.uptime >= 90,
    },
  );
  return result;
}

// These side goals never block the original five-island campaign.
export function serviceObjectives(w: World): Objective[] {
  const depot = [...w.buildings.values()].find((b) => b.kind === 'depot');
  const steps: Record<(typeof achievements)[number]['id'], ToolId> = {
    settlers: 'junction',
    growth: 'path',
    regional: 'span',
    loop: 'path',
    recovery: depot ? 'path' : 'depot',
    profitable: 'junction',
    reliable: 'path',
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
