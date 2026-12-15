import { inspectButton } from './components';
import { inspectorText } from '../content/en/inspectorText';
import { GROWTH } from '../config/clients';
import { MAINTENANCE } from '../config/network';
import { clientStatus } from '../content/en/glossary';
import { acquisition, plotInfo } from '../sim/growth';
import { causeLabel, gameText } from '../content/feedback';
import { clientNames } from '../content/en/simulation';
import { FRAME_AT } from '../render/construction';
import { copy } from '../copy';
import type { World, Building } from '../sim/world';
import { digitalProgress, roadProgress } from '../sim/wear';
import {
  BUILDINGS,
  GOODS,
  GOOD_NAMES,
  PATCH_FLOW_NAMES,
  PATCH_GRADE_NAMES,
  PATCH_HARVESTER,
  PATCH_NAMES,
  TUNING,
  patchGrade,
} from '../defs';
export type Selection =
  | { kind: 'client'; id: number }
  | { kind: 'plot'; q: number; r: number }
  | { kind: 'building'; id: number }
  | { kind: 'junction'; id: number }
  | { kind: 'segment'; id: number }
  | { kind: 'patch'; q: number; r: number };

function pct(v: number) {
  return `${Math.round(v * 100)}%`;
}

function buildingStatus(world: World, b: Building): string {
  const def = BUILDINGS[b.kind];
  const door = world.junctions.get(b.door);
  const connected = !!door && door.segs.length > 0;
  const t = copy.inspect;
  if (b.state === 'site' || b.state === 'upgrading') {
    const verb = b.state === 'site' ? t.beingBuilt : t.upgrading;
    if (b.got < b.need) return t.buildNeed(verb, GOOD_NAMES.hardware, b.got, b.need, connected ? '' : t.linkToNetwork);
    const stage = b.state === 'upgrading' ? t.fittingOut : b.buildProgress < FRAME_AT ? t.scaffolding : t.raisingWalls;
    return t.buildProgress(verb, stage, pct(b.buildProgress));
  }
  if (b.state === 'empty') {
    const coming = [...world.workers.values()].some((w) => w.job === b.id);
    if (!connected) return t.finishedLink;
    if (coming) return t.finishedComing;
    if (world.stats.neighbors <= world.stats.staffed) return t.finishedNoCrew;
    return t.finishedWaiting;
  }
  const crew = world.crewAt(b);
  const slack = crew && crew.sat < 0.55 ? t.crewWantsStreams : '';
  if (b.kind === 'powerStation') {
    const out = TUNING.tiers[b.tier].stationPower;
    return b.working ? t.heartOnline(out, b.inv.battery, slack) : t.heartOffline;
  }
  if (def.storeCap) {
    const goods = GOODS.filter((g) => b.inv[g] > 0).map((g) => `${GOOD_NAMES[g]} ${b.inv[g]}`);
    return t.storeStock(goods.join(' · ') || t.empty, Math.round(b.charge));
  }
  if (b.kind === 'hotspot') {
    const bunks = def.capacity ?? 0;
    const here = [...world.workers.values()].filter((w) => w.home === b.id);
    const atHome = here.filter((w) => w.state === 'home').length;
    if (!here.length) return t.lodgingWaiting(bunks);
    if (atHome) return t.lodgingHome(here.length, bunks, atHome);
    return t.lodgingAtWork(here.length, bunks);
  }
  if (b.kind === 'cableYard') {
    const p = world.project;
    if (!p) return t.spanworksReady;
    return t.spanworksLaying(
      pct(p.progress),
      p.copper,
      p.copperNeed ?? TUNING.spanCopper,
      p.hardware,
      p.hardwareNeed ?? TUNING.spanHardware,
      b.working && b.warm < 1 ? t.slowedPower : '',
    );
  }
  if (!connected) return t.offlineLink;
  if (b.wantWork && b.warm < 0.12) return t.noPower;
  if (b.working) {
    const why = [b.warm < 1 ? t.shortOnPower : '', slack ? t.crewScrolling : ''].filter(Boolean);
    return why.length ? t.workingSlowed(why.join(', ')) : t.working;
  }
  if (b.out >= TUNING.outputCap) return t.pilingUp(GOOD_NAMES[def.output!]);
  if (def.input && b.inv[def.input] === 0) return t.waitingFor(GOOD_NAMES[def.input]);
  return crew?.phone ? t.phoneBreak : t.resting;
}

export function inspectHtml(world: World, selection: Selection | null): string | null {
  if (!selection) return null;
  const actions: string[] = [];
  let title = '';
  let status = '';
  let blurb = '';
  if (selection.kind === 'plot') {
    const t = world.tile(selection);
    if (!t || t.occ) return null;
    const [score, reason] = plotInfo(world, t);
    title = inspectorText.developmentPotential;
    status = score ? inspectorText.suitability(Math.round(score * 100)) : inspectorText.unavailable;
    blurb = gameText(reason, world.lands);
  } else if (selection.kind === 'client') {
    const c = world.living.clients.get(selection.id);
    if (!c) return null;
    title = clientNames[c.kind] + (c.annex ? inspectorText.campus : '') + ' · ' + world.lands[c.land].name;
    status =
      c.age < GROWTH.surveyUntil
        ? inspectorText.surveying
        : c.age < GROWTH.settledAge
          ? inspectorText.building(Math.ceil(GROWTH.settledAge - c.age))
          : c.status === 'abandoned'
            ? inspectorText.vacancy
            : inspectorText.clients(c.population, clientStatus[c.status], Math.round(c.satisfaction * 100));
    blurb =
      c.age < GROWTH.settledAge
        ? inspectorText.settlementTip
        : c.served
          ? inspectorText.mbps(c.served.toFixed(1), c.demand.toFixed(1)) +
            inspectorText.service(Math.round(c.latency), c.income.toFixed(1))
          : inspectorText.noService;
    if (c.age >= GROWTH.settledAge)
      actions.push(
        inspectButton('clientPriority', c.priority ? inspectorText.priority : inspectorText.prioritize, {
          pressed: c.priority,
        }),
      );
    actions.push(
      inspectButton('clear', acquisition(c) ? inspectorText.relocate(acquisition(c)) : inspectorText.clear, {
        cls: 'soft',
      }),
    );
  } else if (selection.kind === 'building') {
    const b = world.buildings.get(selection.id);
    if (!b) return null;
    const def = BUILDINGS[b.kind];
    title = b.tier > 1 ? inspectorText.tier(def.name, b.tier) : def.name;
    status = buildingStatus(world, b);
    blurb = def.blurb;
    if (b.state === 'site' || b.state === 'upgrading')
      actions.push(
        inspectButton('priority', b.priority ? inspectorText.prioritized : inspectorText.prioritize, {
          pressed: b.priority,
        }),
      );
    if (b.kind === 'cache')
      actions.push(inspectButton('cache', inspectorText.reserve(b.cached ? GOOD_NAMES[b.cached] : inspectorText.auto)));
    if (world.canUpgrade(b)) actions.push(inspectButton('upgrade', copy.hud.upgrade(TUNING.tiers[b.tier].upgradeCost)));
    if (b.kind !== 'hub') actions.push(inspectButton('clear', copy.inspect.clear, { cls: 'soft' }));
  } else if (selection.kind === 'junction') {
    const j = world.junctions.get(selection.id);
    if (!j) return null;
    const door = j.door != null ? world.buildings.get(j.door) : undefined;
    title = door ? copy.inspect.buildingNode(BUILDINGS[door.kind].name) : copy.inspect.node;
    status = j.items.length
      ? copy.inspect.goodsQueued(j.items.length) + (j.items.length >= 6 ? copy.inspect.congested : '')
      : copy.inspect.nodeClear;
    blurb = copy.inspect.nodeBlurb;
    for (const id of j.segs) actions.push(inspectButton(`segment:${id}`, inspectorText.link(id)));
    if (!door || door.kind !== 'hub') actions.push(inspectButton('clear', copy.inspect.clear, { cls: 'soft' }));
  } else if (selection.kind === 'segment') {
    const s = world.segments.get(selection.id);
    if (!s) return null;
    const c = s.carrier;
    const t = copy.inspect;
    const load = c.load.map((i) => GOOD_NAMES[i.good]).join(', ') || t.goodsFallback;
    title = (s.express ? inspectorText.express : '') + (s.span ? t.seaCable : t.link) + ' #' + s.id;
    if (!s.express) actions.push(inspectButton('express', inspectorText.expressPrice));
    actions.push(
      inspectButton('cargo', inspectorText.cargoPriority(s.priority ? GOOD_NAMES[s.priority] : inspectorText.auto)),
    );
    status =
      (s.foul ?? 0) > 0
        ? t.cableFouled
        : c.blocked > 0
          ? t.carrierWaiting
          : c.phone && !c.moving
            ? t.carrierPhone
            : c.sat < 0.55
              ? c.state === 'fetch'
                ? t.carrierFetchSlow
                : t.carryingSlow(load)
              : c.state === 'idle'
                ? t.carrierResting
                : c.state === 'fetch'
                  ? t.carrierFetching
                  : t.carrying(load);
    blurb = (s.span ? t.spanBlurb : t.linkBlurb(s.len)) + inspectorText.expressEffect;
    const stats = world.living.links.get(s.id);
    const fault = world.living.faults.get(s.id);
    const fiber = digitalProgress(s.digitalWear);
    const surface = roadProgress(s.roadWear);
    const wear = s.span
      ? `${inspectorText.fiberGrades[fiber.grade]} ${Math.round(fiber.progress * 100)}% · `
      : inspectorText.wearLine(
          inspectorText.fiberGrades[fiber.grade],
          Math.round(fiber.progress * 100),
          inspectorText.roadGrades[surface.grade],
          Math.round(surface.progress * 100),
        );
    if (stats)
      blurb =
        wear +
        inspectorText.mbps(stats.load.toFixed(1), stats.capacity.toFixed(1)) +
        (stats.redundant ? inspectorText.backupRoute : inspectorText.singleRoute) +
        ' · ' +
        blurb;
    else blurb = wear + blurb;
    if (fault) {
      status = inspectorText.repairTime(
        causeLabel(fault.cause),
        Math.ceil(
          fault.remaining /
            (fault.depot === null ? 1 : MAINTENANCE.crewRate) /
            (fault.priority ? MAINTENANCE.priorityRate : 1),
        ),
      );
      actions.push(
        inspectButton('faultPriority', fault.priority ? inspectorText.repairFirst : inspectorText.prioritizeRepair, {
          pressed: fault.priority,
        }),
      );
    }
    if (!s.span) actions.push(inspectButton('clear', t.clear, { cls: 'soft' }));
  } else {
    const tile = world.tile(selection);
    if (!tile?.patch) return null;
    const harv = BUILDINGS[PATCH_HARVESTER[tile.patch]];
    const grade = patchGrade(tile.wealth);
    const good = harv.output ? GOOD_NAMES[harv.output] : copy.inspect.goodsFallback;
    title = PATCH_NAMES[tile.patch];
    status = copy.inspect.patchStatus(PATCH_GRADE_NAMES[grade], PATCH_FLOW_NAMES[grade], good);
    blurb = copy.inspect.patchBlurb(harv.name, TUNING.harvestReach);
  }
  return `<div class="inspect-head"><strong>${title}</strong>${inspectButton('close', '×', { cls: 'x', label: copy.hud.close })}</div>
    <div class="inspect-status">${status}</div>
    <div class="inspect-blurb">${blurb}</div>
    ${actions.length ? `<div class="inspect-actions">${actions.join('')}</div>` : ''}`;
}
