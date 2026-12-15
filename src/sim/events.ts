import { alerts } from '../content/en/simulation';

// Wire values are part of existing saves. Only edit the displayed labels in content.
export const DAMAGE = { storm: 'Storm damage', cable: 'Cable wear', fiber: 'Fiber cut' } as const;
export const OUTAGE = { power: 'Power outage', server: 'Server outage' } as const;
export type Damage = (typeof DAMAGE)[keyof typeof DAMAGE];
export type Outage = (typeof OUTAGE)[keyof typeof OUTAGE];

const causes: Record<Damage | Outage, string> = {
  [DAMAGE.storm]: alerts.storm,
  [DAMAGE.cable]: alerts.cable,
  [DAMAGE.fiber]: alerts.fiber,
  [OUTAGE.power]: alerts.power,
  [OUTAGE.server]: alerts.server,
};
export function causeLabel(cause: string) {
  return Object.hasOwn(causes, cause) ? causes[cause as keyof typeof causes] : cause;
}

export type Incident =
  | { kind: 'linkDamaged'; segment: number; cause: Damage }
  | { kind: 'linkRestored'; segment: number }
  | { kind: 'nodeOffline'; node: number }
  | { kind: 'providerOffline'; building: number; cause: Outage }
  | { kind: 'frontArrived' | 'frontForecast'; land: number }
  | { kind: 'eveningRush' };

export type WorldEvent =
  | { type: 'built' }
  | { type: 'toast'; text: string; incident?: Incident }
  | { type: 'landReached'; land: number }
  | { type: 'riot' };
