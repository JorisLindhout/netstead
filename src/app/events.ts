import { mainText } from '../content/en/mainText';
import { messages, weatherName } from '../content/en/simulation';
import { causeLabel, gameText, forecastText } from '../content/feedback';
import { OUTAGE, type Incident, type WorldEvent } from '../sim/events';
import type { World } from '../sim/world';
import { landBanner } from '../ui/components';

function nodeIsland(world: World, id: number): string | undefined {
  const j = world.junctions.get(id);
  const land = j ? world.tile(j)?.land : undefined;
  return land !== undefined && land >= 0 ? world.lands[land]?.name : undefined;
}

function segmentIslands(world: World, id: number): [string | undefined, string | undefined] {
  const s = world.segments.get(id);
  if (!s) return [undefined, undefined];
  const a = nodeIsland(world, s.a);
  const b = nodeIsland(world, s.b);
  return [a, b && b !== a ? b : undefined];
}

function incidentMessage(e: Incident, world: World): string {
  switch (e.kind) {
    case 'linkDamaged': {
      const [a, b] = segmentIslands(world, e.segment);
      return messages.damaged(e.span, a, b, e.backup);
    }
    case 'linkRestored': {
      const s = world.segments.get(e.segment);
      const [a, b] = segmentIslands(world, e.segment);
      return messages.restored(Boolean(s?.span), a, b);
    }
    case 'nodeOffline':
      return messages.node(nodeIsland(world, e.node), e.remaining);
    case 'providerOffline':
      return messages.outage(causeLabel(e.cause), world.lands[e.land].name, e.cause === OUTAGE.power, e.remaining);
    case 'frontArrived':
      return messages.weather(weatherName[e.weather], world.lands[e.land].name);
    case 'frontForecast':
      return messages.approaching(forecastText(e.weather, world.lands[e.land].name), e.seconds);
    case 'eveningRush':
      return messages.surge;
  }
}

type Listener = (event: WorldEvent) => void;
// Drain once after fixed steps. Events queued by listeners belong to the next frame.
export function dispatchEvents(world: World, ...listeners: Listener[]) {
  return () => {
    for (const event of world.events.splice(0)) for (const listener of listeners) listener(event);
  };
}

export function presentEvents(
  world: World,
  cue: (sound: string) => void,
  toast: (message: string, ms?: number) => void,
  ...incidentListeners: ((incident: Incident) => void)[]
) {
  return dispatchEvents(
    world,
    (event) => {
      if (event.type === 'built') cue('built');
      if (event.type === 'landReached') cue('land');
    },
    (event) => {
      if (event.type === 'incident') for (const listener of incidentListeners) listener(event.incident);
    },
    (event) => {
      switch (event.type) {
        case 'incident':
          toast(incidentMessage(event.incident, world));
          break;
        case 'toast':
          toast(gameText(event.message, world.lands));
          break;
        case 'landReached': {
          const banner = landBanner(mainText.online(world.lands[event.land].name));
          document.body.append(banner);
          setTimeout(() => banner.remove(), 3200);
          break;
        }
      }
    },
  );
}
