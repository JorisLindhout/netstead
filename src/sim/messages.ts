import type { BuildingKind, PatchKind } from '../defs';
import type { ClientKind } from './living';
// Commands return IDs, or structured data when a label needs arguments.
export type GameMessage =
  | 'advanced'
  | 'cantPlace'
  | 'cantSplitSpan'
  | 'cantUpgrade'
  | 'doorOnSpan'
  | 'doorTaken'
  | 'dragFurther'
  | 'extraction'
  | 'farEndOpen'
  | 'hardware'
  | 'hexTaken'
  | 'industry'
  | 'islandOffline'
  | 'landOnIsland'
  | 'landing'
  | 'linkBlocked'
  | 'linkLoops'
  | 'linksNeedEnds'
  | 'linksNoLoop'
  | 'linksStep'
  | 'maintenanceActive'
  | 'missingBuilding'
  | 'missingClient'
  | 'missingLink'
  | 'mustCrossSea'
  | 'nearby'
  | 'needDoorLand'
  | 'needLand'
  | 'needShoreNode'
  | 'needSpanworks'
  | 'noClient'
  | 'noDepot'
  | 'noPlot'
  | 'nodeExists'
  | 'nodesNeedLand'
  | 'notShore'
  | 'nothingToClear'
  | 'recharging'
  | 'regular'
  | 'relief'
  | 'repairComplete'
  | 'researched'
  | 'slowdown'
  | 'spanBusy'
  | 'spanLandingLost'
  | 'spanOpenSea'
  | 'spanTooFar'
  | 'spare'
  | 'tooClose'
  | 'unhappy'
  | 'viable'
  | { id: 'hubStays' | 'hubDoor'; building: BuildingKind }
  | { id: 'patchHex'; patch: PatchKind }
  | { id: 'needPatch'; patch: PatchKind; reach: number }
  | { id: 'crewMovedIn' | 'recycled'; count: number }
  | { id: 'upgrade' | 'research'; cost: number }
  | { id: 'relocation' | 'maintenanceCost'; price: number }
  | { id: 'online'; land: number }
  | { id: 'planned'; client: ClientKind; land: number }
  | { id: 'riotWarning'; line: number }
  | { id: 'wear'; track: 'digital' | 'road'; grade: 1 | 2; segment: number };
