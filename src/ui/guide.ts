import { guideText } from '../content/en/guideText';
import { lessons } from '../content/en/onboarding';
import { BUILDINGS, GOOD_NAMES } from '../defs';
import type { World } from '../sim/world';
import { chain, type Objective } from './objectives';
import type { ToolId } from './tools';

export function lesson(w: World, goals: Objective[], tool: ToolId) {
  const index = w.living.guideStep;
  if (index === undefined || index < 0 || index >= lessons.length) return;
  const goal = goals[index];
  const [chapter, title, why, effect] = lessons[index];
  const kind = chain[index - 1] ?? 'hub';
  const buildings = [...w.buildings.values()];
  const hub = buildings.find((b) => b.kind === 'hub')!;
  const same = buildings.filter((b) => b.kind === kind);
  const needed = index ? chain.slice(0, index).filter((k) => k === kind).length : 1;
  const connected = same.filter((b) => w.compOf(b.door) === w.compOf(hub.door));
  const target = goal.done
    ? connected[needed - 1]
    : same.length >= needed
      ? same.find((b) => !connected.includes(b))
      : undefined;
  const site = goal.done && target?.state === 'site';
  const placing = !goal.done && goal.tool === tool;
  const route = goal.tool === 'path';
  let description: string = why;
  let status = '';
  let action = route ? guideText.drawLink : guideText.place(BUILDINGS[kind].name);
  if (goal.done && target) {
    description = effect;
    action = index === lessons.length - 1 ? guideText.explore : guideText.next;
    const output = BUILDINGS[kind].output;
    if (site) {
      description = target.got < target.need ? guideText.deliveryTip : guideText.frameTip;
      status =
        target.got < target.need
          ? guideText.hardwareDelivered(target.got, target.need)
          : guideText.construction(Math.floor(target.buildProgress * 100));
      action = '';
    } else if (index === 0)
      status = w.living.population
        ? guideText.residentsOnline(w.living.online)
        : w.living.clients.size
          ? guideText.firstNeighborsBuilding
          : guideText.connectedWaitingForNeighbors;
    else if (target.state === 'empty') status = guideText.builtWaitingForCrew;
    else if (output)
      status = w.produced[output]
        ? guideText.produced(GOOD_NAMES[output], w.produced[output])
        : target.working
          ? guideText.firstBatch(Math.floor(target.progress * 100))
          : guideText.waitingForTheFirstBatch;
    else if (kind === 'hotspot') status = guideText.crewLivingHere(w.occupantsOf(target.id));
    else if (kind === 'powerStation')
      status = target.working ? guideText.generatingPower : guideText.waitingForBatteries;
    else status = guideText.cableYardConnected;
  } else if (route) {
    if (index) description = guideText.siteConnectionTip;
    else if (placing) description = guideText.firstLinkTip;
  } else if (placing) {
    description = BUILDINGS[kind].blurb + guideText.placementTip;
  }
  return {
    index,
    chapter,
    title,
    description,
    status,
    action: placing ? '' : action,
    target: target?.id ?? (index === 0 ? hub.id : undefined),
    goal,
    total: lessons.length,
  };
}
