import { TUNING } from '../../config/economy';
export const guideText = {
  placementTip: ' Tap a highlighted tile. Leave its door facing open ground.',
  firstLinkTip:
    'Drag from the small Node just below and right of the Hub to open ground. Leave room on either side for homes.',
  siteConnectionTip:
    'The site needs Hardware. Drag from its door to a Node or Link on the Hub network so carriers can reach it.',
  cableYardConnected: 'Cable Yard connected',
  waitingForBatteries: 'Waiting for Batteries',
  generatingPower: 'Generating power',
  crewLivingHere: (count: number) => `Crew living here · ${count} / ${TUNING.crewHouseCapacity}`,
  waitingForTheFirstBatch: 'Waiting for the first batch',
  firstBatch: (progress: number) => `First batch · ${progress}%`,
  produced: (good: string, count: number) => `${good} produced · ${count}`,
  builtWaitingForCrew: 'Built · waiting for crew',
  connectedWaitingForNeighbors: 'Connected · waiting for neighbors',
  firstNeighborsBuilding: 'First neighbors building',
  residentsOnline: (online: number) => `${online} residents online`,
  construction: (percent: number) => `Construction · ${percent}%`,
  hardwareDelivered: (got: number, need: number) => `Hardware delivered · ${got} / ${need}`,
  frameTip: 'Look for the wooden frame. Once it’s up, the crew can finish the building.',
  deliveryTip: 'Watch the carriers bring Hardware along your Link. The crew needs every part before work begins.',
  next: 'Next',
  explore: 'Explore',
  place: (building: string) => `Place ${building}`,
  drawLink: 'Draw Link',
};
