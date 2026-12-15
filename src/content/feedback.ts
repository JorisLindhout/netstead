import { copy } from '../copy';
import { PATCH_NAMES, BUILDINGS } from '../defs';
import { SPECIALTY, type Land } from '../sim/mapgen';
import { DAMAGE, OUTAGE, type Damage, type Outage } from '../sim/events';
import type { GameMessage } from '../sim/messages';
import { storageText } from './en/storage';
import { alerts, feedback, messages, perks, specialties, clientNames, weatherName } from './en/simulation';
import type { Front } from '../sim/living';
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

export function specialtyLabel(value: string) {
  const key = (Object.keys(SPECIALTY) as (keyof typeof SPECIALTY)[]).find((k) => SPECIALTY[k] === value);
  return key ? specialties[key] : value;
}

export function forecastText(weather: Front['kind'], island: string) {
  return messages.forecast(weatherName[weather], island);
}
const fixed: Record<Extract<GameMessage, string>, string> = {
  advanced: feedback.advanced,
  cantPlace: copy.place.cantPlace,
  cantSplitSpan: copy.place.cantSplitSpan,
  cantUpgrade: copy.place.cantUpgrade,
  doorOnSpan: copy.place.doorOnSpan,
  doorTaken: copy.place.doorTaken,
  dragFurther: copy.place.dragFurther,
  extraction: feedback.extraction,
  farEndOpen: copy.place.farEndOpen,
  hardware: feedback.hardware,
  hexTaken: copy.place.hexTaken,
  industry: feedback.industry,
  islandOffline: copy.place.islandOffline,
  landOnIsland: copy.place.landOnIsland,
  landing: feedback.landing,
  linkBlocked: copy.place.linkBlocked,
  linkLoops: copy.place.linkLoops,
  linksNeedEnds: copy.place.linksNeedEnds,
  linksNoLoop: copy.place.linksNoLoop,
  linksStep: copy.place.linksStep,
  maintenanceActive: storageText.maintenanceActive,
  missingBuilding: storageText.missingBuilding,
  missingClient: storageText.missingClient,
  missingLink: storageText.missingLink,
  mustCrossSea: copy.place.mustCrossSea,
  nearby: feedback.nearby,
  needDoorLand: copy.place.needDoorLand,
  needLand: copy.place.needLand,
  needShoreNode: copy.place.needShoreNode,
  needSpanworks: copy.place.needSpanworks,
  noClient: feedback.noClient,
  noDepot: feedback.noDepot,
  noPlot: feedback.noPlot,
  nodeExists: copy.place.nodeExists,
  nodesNeedLand: copy.place.nodesNeedLand,
  notShore: copy.place.notShore,
  nothingToClear: copy.place.nothingToClear,
  recharging: storageText.recharging,
  regular: feedback.regular,
  relief: feedback.relief,
  repairComplete: storageText.repairComplete,
  researched: feedback.researched,
  slowdown: feedback.slowdown,
  spanBusy: copy.place.spanBusy,
  spanLandingLost: copy.toast.spanLandingLost,
  spanOpenSea: copy.place.spanOpenSea,
  spanTooFar: copy.place.spanTooFar,
  spare: feedback.spare,
  tooClose: copy.place.tooClose,
  unhappy: feedback.unhappy,
  viable: feedback.viable,
};
export function gameText(m: GameMessage, lands: readonly Land[]): string {
  if (typeof m === 'string') return fixed[m];
  switch (m.id) {
    case 'hubStays':
    case 'hubDoor':
      return copy.place[m.id](BUILDINGS[m.building].name);
    case 'patchHex':
      return copy.place.patchHex(PATCH_NAMES[m.patch]);
    case 'needPatch':
      return copy.place.needPatch(PATCH_NAMES[m.patch], m.reach);
    case 'crewMovedIn':
      return copy.toast.crewMovedIn(m.count);
    case 'recycled':
      return messages.recycled(m.count);
    case 'upgrade':
    case 'research':
      return messages[m.id](m.cost);
    case 'relocation':
      return messages.relocation(m.price);
    case 'maintenanceCost':
      return storageText.maintenanceCost(m.price);
    case 'online': {
      const land = lands[m.land];
      const perk =
        land.specialty === SPECIALTY.geothermal
          ? perks.geothermal
          : land.specialty === SPECIALTY.content
            ? perks.content
            : land.specialty === SPECIALTY.solar
              ? perks.solar
              : specialtyLabel(land.specialty);
      return messages.online(land.name, perk);
    }
    case 'planned':
      return messages.planned(clientNames[m.client], lands[m.land].name);
    case 'riotWarning':
      return copy.toast.riotWarning(m.line);
    case 'wear':
      if (m.track === 'digital')
        return m.grade === 2 ? messages.fiberHardened(m.segment) : messages.fiberConditioned(m.segment);
      return m.grade === 2 ? messages.roadPaved(m.segment) : messages.roadPacked(m.segment);
  }
}
