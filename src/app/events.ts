import { mainText } from '../content/en/mainText';
import { messages, weatherName } from '../content/en/simulation';
import { causeLabel, OUTAGE, type Incident, type WorldEvent } from '../sim/events';
import type { World } from '../sim/world';

function incidentMessage(e: Incident, lands: World['lands']): string {
  switch (e.kind) {
    case 'linkDamaged':
      return messages.damaged(e.span, e.segment, e.backup);
    case 'linkRestored':
      return messages.restored(e.segment);
    case 'nodeOffline':
      return messages.node(e.node, e.remaining);
    case 'providerOffline':
      return messages.outage(causeLabel(e.cause), lands[e.land].name, e.cause === OUTAGE.power, e.remaining);
    case 'frontArrived':
      return messages.weather(weatherName[e.weather], lands[e.land].name);
    case 'frontForecast':
      return messages.approaching(messages.forecast(weatherName[e.weather], lands[e.land].name), e.seconds);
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
  toast: (message: string) => void,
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
          toast(incidentMessage(event.incident, world.lands));
          break;
        case 'toast':
          toast(event.text);
          break;
        case 'landReached': {
          const banner = document.createElement('div');
          banner.className = 'land-banner';
          banner.textContent = mainText.online(world.lands[event.land].name);
          document.body.append(banner);
          setTimeout(() => banner.remove(), 3200);
          break;
        }
      }
    },
  );
}
