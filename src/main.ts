import { acquisition, plotInfo } from './sim/growth';
import { clientNames } from './sim/living';
import { FRAME_AT } from './render/construction';
import './style.css';
import { copy } from './copy';
import {
  BUILDINGS,
  GOODS,
  GOOD_NAMES,
  PATCH_FLOW_NAMES,
  PATCH_GRADE_NAMES,
  PATCH_HARVESTER,
  PATCH_NAMES,
  TUNING,
  type BuildingKind,
  patchGrade,
} from './defs';
import { type Hex, adjacent, eq, line, neighbors, toWorld } from './hex';
import { Input } from './input';
import { Renderer } from './render/renderer';
import { controls } from './controls';
import { openIsland } from './persistence';
import { History, type Command } from './session';
import { type Building } from './sim/world';
import { Hud, type ToolId } from './ui/hud';

type Selection =
  | { kind: 'client'; id: number }
  | { kind: 'plot'; q: number; r: number }
  | { kind: 'building'; id: number }
  | { kind: 'junction'; id: number }
  | { kind: 'segment'; id: number }
  | { kind: 'patch'; q: number; r: number };

const params = new URLSearchParams(location.search);
const island = openIsland(params);
document.title = copy.title;

const canvas = document.getElementById('game') as HTMLCanvasElement;
const { world } = island;
if (
  (!island.demo || params.get('demo') === 'guide') &&
  world.living.guideStep === undefined &&
  !world.segments.size &&
  world.buildings.size === 1
)
  world.living.guideStep = 0;
const orders = new History(world);
const { loadModels } = await import('./render/prefabs');
await loadModels();
const demo = params.get('demo');
const stage = demo === 'riot' && params.get('town') === '1' ? 'home' : demo;
if (import.meta.env.DEV && (stage === 'home' || stage === 'span' || stage === 'wide' || stage === 'archipelago')) {
  const { autobuild } = await import('./dev/autobuild');
  autobuild(world, stage, (s) => console.info('[demo]', s));
  world.events.length = 0;
}
if (island.demo && demo === 'riot') {
  world.mode = 'standard';
  world.meters.joy = 0;
  world.riotAge = world.riotGrace - 4;
  for (const b of world.buildings.values()) b.inv.streams = 0;
  for (const worker of world.workers.values()) worker.sat = 0;
}
const demoFocus =
  import.meta.env.DEV && island.demo && demo && !['guide', 'wide', 'archipelago', 'home', 'span', 'riot'].includes(demo)
    ? (await import('./dev/town')).townDemo(world, demo)
    : null;
const renderer = new Renderer(canvas, world);
if (demoFocus) {
  const p = toWorld(demoFocus);
  renderer.target.set(p.x, 0, p.z);
  renderer.viewH = Math.max(18, (18 * innerHeight) / innerWidth);
  renderer.updateCamera();
}

let tool: ToolId = 'look';
let selection: Selection | null = null;
// Start busy showcase towns at a pace where Express carriers are easy to follow.
let speed = demoFocus && (demo === 'city' || demo === 'metropolis') ? 0.5 : 1;
let drawPath: Hex[] | null = null;
let spanFrom: Hex | null = null;
let highlightKey = '';

let desk: ReturnType<typeof controls>;
const hud = new Hud(document.getElementById('hud')!, {
  selectTool(id) {
    renderer.setBlueprint(null, null, false);
    tool = id;
    hud.setTool(id);
    if (id !== 'look') select(null);
    highlightKey = '';
  },
  cycleSpeed() {
    speed = speed === 1 ? 2 : speed === 2 ? 4 : speed === 4 ? 0.5 : 1;
    hud.setSpeed(speed);
  },
  findSite(id) {
    const b = world.buildings.get(id);
    if (!b) return;
    const p = toWorld(b);
    renderer.target.set(p.x, 0, p.z);
    renderer.viewH = Math.min(renderer.viewH, Math.max(12, (9 * canvas.clientHeight) / canvas.clientWidth));
    renderer.updateCamera();
  },
  action(name) {
    const b = selection?.kind === 'building' ? world.buildings.get(selection.id) : undefined;
    if (name === 'clientPriority' && selection?.kind === 'client')
      return order({ type: 'clientPriority', id: selection.id });
    if (name === 'faultPriority' && selection?.kind === 'segment')
      return order({ type: 'faultPriority', id: selection.id });
    if (name.startsWith('follow:')) {
      const id = Number(name.slice(7));
      if (!world.allItems().some((f) => f.item.id === id)) return hud.toast('Already delivered');
      select(null);
      renderer.followItem = id;
      return hud.toast('Following cargo · pan to stop');
    }
    if (name === 'cache' && b) return order({ type: 'cache', id: b.id });
    if ((name === 'express' || name === 'cargo') && selection?.kind === 'segment')
      return order({ type: name, id: selection.id });
    if (name.startsWith('segment:')) return select({ kind: 'segment', id: Number(name.slice(8)) });
    if (name.startsWith('inspect:')) return inspect(Number(name.slice(8)));
    if (name === 'recover') return order({ type: 'recover' });
    if (name === 'openHealth') return desk.openReport('report');
    if (name === 'priority' && b) return order({ type: 'priority', id: b.id });
    if (name === 'close') return select(null);
    if (name === 'upgrade' && b) return order({ type: 'upgrade', id: b.id });
    if (name === 'clear') {
      if (selection?.kind === 'segment') {
        if (confirm('Remove this Link? Its Nodes will stay in place.')) order({ type: 'unlink', id: selection.id });
      } else {
        const h = selectionHex();
        if (h) clearAt(h);
      }
      select(null);
    }
  },
});

hud.setWorld(world);
hud.setSpeed(speed);
desk = controls(world, renderer, {
  inspect,
  client: (id) => focus({ kind: 'client', id }),
  segment: (id) => focus({ kind: 'segment', id }),
  weatherResearch: () => order({ type: 'weatherResearch' }),
  satelliteMode: () => order({ type: 'satelliteMode' }),
  preventive: () => order({ type: 'preventive' }),
  clientPriority: (id) => order({ type: 'clientPriority', id }),
  faultPriority: (id) => order({ type: 'faultPriority', id }),
  classPriority: (kind) => order({ type: 'classPriority', kind }),
  priority: (id) => order({ type: 'priority', id }),
  cycleSpeed() {
    speed = speed === 1 ? 2 : speed === 2 ? 4 : speed === 4 ? 0.5 : 1;
    hud.setSpeed(speed);
  },
  speedLabel: () => hud.speedLabel(),
  recover: () => order({ type: 'recover' }),
  save: () => hud.toast(island.save() ? 'Island saved' : island.demo ? 'Demos are temporary' : 'Save unavailable'),
  restart: island.restart,
  list: island.list,
  load: island.load,
  rewind(redo) {
    if (!orders.rewind(redo)) return hud.toast(redo ? 'Nothing to redo' : 'Nothing to undo');
    select(null);
    highlightKey = '';
    hud.toast(redo ? 'Order restored' : 'Rewound to before your order');
  },
});

let saveWarning = island.failed;
if (island.failed) hud.toast('Local save unavailable. Playing without autosave.');
function autosave() {
  if (world.lost || island.demo || saveWarning) return;
  if (!island.save()) {
    saveWarning = true;
    hud.toast('Autosave failed. Check browser storage.');
  }
}
setInterval(autosave, 20000);
window.addEventListener('pagehide', autosave);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) autosave();
});
function inspect(id: number) {
  const b = world.buildings.get(id);
  if (!b) return;
  const p = toWorld(b);
  renderer.target.set(p.x, 0, p.z);
  renderer.updateCamera();
  select({ kind: 'building', id });
}
function focus(s: Selection) {
  tool = 'look';
  hud.setTool(tool);
  select(s);
  const h = selectionHex();
  if (h) {
    const p = toWorld(h);
    renderer.target.set(p.x, 0, p.z);
    renderer.updateCamera();
  }
}
function clearAt(h: Hex) {
  const occ = world.tile(h)?.occ;
  if (occ?.kind === 'client') {
    const c = world.living.clients.get(occ.id);
    if (!c) return;
    const cost = acquisition(c);
    if (
      confirm(
        cost
          ? 'Relocate for ' + cost + ' credits? Nearby satisfaction will fall by 10 points.'
          : 'Clear this vacant plot?',
      )
    )
      order({ type: 'clear', at: h });
    return;
  }
  if (confirm('Clear this structure and its connections?')) order({ type: 'clear', at: h });
}
function order(c: Command) {
  if (world.lost) return;
  const err = orders.execute(c);
  if (!err && (c.type === 'place' || c.type === 'link')) hud.finishGuideOrder();
  desk.audio.cue(err ? 'error' : c.type);
  report(err);
}
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || !(tool in BUILDINGS)) return;
  const h = renderer.hexAt(e.clientX, e.clientY);
  const kind = tool as BuildingKind;
  renderer.setBlueprint(kind, h, !!h && !world.canPlace(kind, h));
});
canvas.addEventListener('pointerleave', () => renderer.setBlueprint(null, null, false));

function report(err: string | null) {
  if (err) hud.toast(err);
  else navigator.vibrate?.(8);
}

function select(s: Selection | null) {
  renderer.followItem = null;
  selection = s;
  renderer.focusClient = s?.kind === 'client' ? s.id : null;
  renderer.focusBuilding = s?.kind === 'building' ? s.id : null;
  renderer.setSelection(selectionHex());
  refreshInspect();
}

function selectionHex(): Hex | null {
  if (!selection) return null;
  if (selection.kind === 'building') return world.buildings.get(selection.id) ?? null;
  if (selection.kind === 'junction') return world.junctions.get(selection.id) ?? null;
  if (selection.kind === 'client') return world.living.clients.get(selection.id) ?? null;
  if (selection.kind === 'patch' || selection.kind === 'plot') return selection;
  const s = world.segments.get(selection.id);
  return s ? s.path[Math.floor(s.path.length / 2)] : null;
}

// --------------------------------------------------------------- gestures

new Input(canvas, renderer, {
  tap(x, y) {
    const h = renderer.hexAt(x, y);
    if (!h) return;
    switch (tool) {
      case 'look': {
        const b = world.buildingAt(h);
        const j = world.junctionAt(h);
        const s = world.segmentAt(h);
        const tile = world.tile(h);
        const patch = tile?.patch;
        if (tile?.occ?.kind === 'client') return select({ kind: 'client', id: tile.occ.id });
        if (b) select({ kind: 'building', id: b.id });
        else if (j) select({ kind: 'junction', id: j.id });
        else if (s) select({ kind: 'segment', id: s.id });
        else if (patch) select({ kind: 'patch', q: h.q, r: h.r });
        else if (tile && tile.land >= 0 && renderer.overlay === 'development') select({ kind: 'plot', q: h.q, r: h.r });
        else select(null);
        return;
      }
      case 'path':
        return hud.toast(copy.toast.dragLink);
      case 'span':
        return hud.toast(copy.toast.dragSpan);
      case 'junction':
        return order({ type: 'node', at: h });
      case 'clear':
        return clearAt(h);
      default:
        return order({ type: 'place', kind: tool, at: h });
    }
  },

  drawStart(x, y, snap) {
    if (tool === 'path') {
      const start = snapOrigin(x, y, snap, pathOrigin);
      if (!start) return false;
      drawPath = [{ q: start.q, r: start.r }];
      renderer.setPreview(drawPath, false);
      return true;
    }
    if (tool === 'span') {
      // Always snap — a miss on the shore Node used to pan the camera instead.
      const start = snapOrigin(x, y, true, spanOrigin);
      if (!start) return false;
      spanFrom = start;
      return true;
    }
    return false;
  },

  drawMove(x, y) {
    const h = renderer.hexAt(x, y);
    if (!h) return;
    if (drawPath) {
      extendPath(drawPath, h);
      renderer.setPreview(drawPath, world.checkPath(drawPath) === null);
    } else if (spanFrom) {
      const { err, path } = world.checkSpan(spanFrom, h);
      // Keep the accent preview while the pointer is still over water.
      const ok = err === null || err === copy.place.landOnIsland;
      renderer.setPreview(path, ok, true);
    }
  },

  drawEnd(x, y) {
    if (drawPath) {
      if (drawPath.length >= 2) order({ type: 'link', path: drawPath });
    } else if (spanFrom) {
      const h = renderer.hexAt(x, y);
      if (h && !eq(h, spanFrom)) {
        const err = orders.execute({ type: 'span', from: spanFrom, to: h });
        report(err);
        if (!err) hud.toast(copy.toast.spanPlanned);
      }
    }
    this.drawCancel();
  },

  drawCancel() {
    drawPath = null;
    spanFrom = null;
    renderer.setPreview([], true);
  },
});

function pathOrigin(h: Hex): Hex | null {
  const b = world.buildingAt(h);
  if (b) return world.junctions.get(b.door)!;
  return world.pathStep(h) === 'end' ? h : null;
}

function spanOrigin(h: Hex): Hex | null {
  const b = world.buildingAt(h);
  if (b) {
    const door = world.junctions.get(b.door);
    if (door && world.isShore(door)) return door;
  }
  return world.junctionAt(h) && world.isShore(h) ? h : null;
}

function snapOrigin(x: number, y: number, snap: boolean, origin: (h: Hex) => Hex | null): Hex | null {
  const h = renderer.hexAt(x, y);
  if (!h) return null;
  const hit = origin(h);
  if (hit || !snap) return hit;
  const p = renderer.groundAt(x, y);
  if (!p) return null;
  let best: Hex | null = null;
  let bestD = Infinity;
  for (const n of neighbors(h)) {
    const start = origin(n);
    if (!start) continue;
    const w = toWorld(n);
    const d = (w.x - p.x) ** 2 + (w.z - p.z) ** 2;
    if (d < bestD) {
      bestD = d;
      best = start;
    }
  }
  return best;
}

function extendPath(path: Hex[], h: Hex) {
  const last = path[path.length - 1];
  if (eq(h, last)) return;
  const idx = path.findIndex((p) => eq(p, h));
  if (idx >= 0) {
    path.length = idx + 1;
    return;
  }
  if (path.length > 1 && world.pathStep(last) === 'end') return;
  const steps = adjacent(last, h) ? [h] : line(last, h).slice(1);
  for (const s of steps) {
    if (path.some((p) => eq(p, s))) break;
    const kind = world.pathStep(s);
    if (kind === 'blocked') break;
    path.push(s);
    if (kind === 'end') break;
  }
}

window.addEventListener('keydown', (e) => {
  if (world.lost || document.querySelector('dialog[open]')) return;
  if (e.key === 'Escape') {
    renderer.setBlueprint(null, null, false);
    tool = 'look';
    hud.setTool('look');
    hud.closeTray();
    select(null);
    highlightKey = '';
  }
});

new ResizeObserver(() => renderer.resize()).observe(canvas);

// ------------------------------------------------------------ highlights

function refreshHighlight() {
  const key = `${tool}:${world.version}`;
  if (key === highlightKey) return;
  highlightKey = key;
  const hexes: Hex[] = [];
  if (tool === 'path') {
    for (const j of world.junctions.values()) hexes.push(j);
  } else if (tool === 'span') {
    for (const j of world.junctions.values()) if (world.isShore(j)) hexes.push(j);
  } else if (tool !== 'look' && tool !== 'clear' && tool !== 'junction') {
    for (const t of world.tiles.values()) if (t.land >= 0 && !world.canPlace(tool, t)) hexes.push(t);
  }
  renderer.setHighlight(hexes);
}

// --------------------------------------------------------------- inspect

function pct(v: number) {
  return `${Math.round(v * 100)}%`;
}

function buildingStatus(b: Building): string {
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

function inspectHtml(): string | null {
  if (!selection) return null;
  const actions: string[] = [];
  let title = '';
  let status = '';
  let blurb = '';
  if (selection.kind === 'plot') {
    const t = world.tile(selection);
    if (!t || t.occ) return null;
    const [score, reason] = plotInfo(world, t);
    title = 'Development potential';
    status = score ? Math.round(score * 100) + '% suitability' : 'Unavailable';
    blurb = reason;
  } else if (selection.kind === 'client') {
    const c = world.living.clients.get(selection.id);
    if (!c) return null;
    title = clientNames[c.kind] + (c.annex ? ' campus' : '') + ' · ' + world.lands[c.land].name;
    status =
      c.age < 5
        ? 'Surveying'
        : c.age < 16
          ? 'Building · ' + Math.ceil(16 - c.age) + 's'
          : c.status === 'abandoned'
            ? 'Vacant · restore service to attract residents'
            : c.population + ' clients · ' + c.status + ' · ' + Math.round(c.satisfaction * 100) + '% happy';
    blurb =
      c.age < 16
        ? 'Clients move in automatically. Keep a Node nearby on open land.'
        : c.served
          ? c.served.toFixed(1) +
            ' / ' +
            c.demand.toFixed(1) +
            ' Mbps · ' +
            Math.round(c.latency) +
            ' ms · ' +
            c.income.toFixed(1) +
            ' credits/min'
          : 'No service. Check the nearest Node and its route to a provider.';
    if (c.age >= 16)
      actions.push('<button data-action="clientPriority">' + (c.priority ? '★ Priority' : 'Prioritize') + '</button>');
    actions.push(
      '<button class="soft" data-action="clear">' +
        (acquisition(c) ? 'Relocate · ' + acquisition(c) : 'Clear') +
        '</button>',
    );
  } else if (selection.kind === 'building') {
    const b = world.buildings.get(selection.id);
    if (!b) return null;
    const def = BUILDINGS[b.kind];
    title = def.name + (b.tier > 1 ? ' · Tier ' + b.tier : '');
    status = buildingStatus(b);
    blurb = def.blurb;
    if (b.state === 'site' || b.state === 'upgrading')
      actions.push(`<button data-action="priority">${b.priority ? '★ First' : 'Prioritize'}</button>`);
    if (b.kind === 'cache')
      actions.push(`<button data-action="cache">Reserve · ${b.cached ? GOOD_NAMES[b.cached] : 'Auto'} ↻</button>`);
    if (world.canUpgrade(b))
      actions.push(`<button data-action="upgrade">${copy.hud.upgrade(TUNING.tiers[b.tier].upgradeCost)}</button>`);
    if (b.kind !== 'hub') actions.push(`<button data-action="clear" class="soft">${copy.inspect.clear}</button>`);
  } else if (selection.kind === 'junction') {
    const j = world.junctions.get(selection.id);
    if (!j) return null;
    const door = j.door != null ? world.buildings.get(j.door) : undefined;
    title = door ? copy.inspect.buildingNode(BUILDINGS[door.kind].name) : copy.inspect.node;
    status = j.items.length
      ? copy.inspect.goodsQueued(j.items.length) + (j.items.length >= 6 ? copy.inspect.congested : '')
      : copy.inspect.nodeClear;
    blurb = copy.inspect.nodeBlurb;
    for (const id of j.segs) actions.push(`<button data-action="segment:${id}">Link #${id}</button>`);
    if (!door || door.kind !== 'hub')
      actions.push(`<button data-action="clear" class="soft">${copy.inspect.clear}</button>`);
  } else if (selection.kind === 'segment') {
    const s = world.segments.get(selection.id);
    if (!s) return null;
    const c = s.carrier;
    const t = copy.inspect;
    const load = c.load.map((i) => GOOD_NAMES[i.good]).join(', ') || t.goodsFallback;
    title = (s.express ? 'Express ' : '') + (s.span ? t.seaCable : t.link) + ' #' + s.id;
    if (!s.express) actions.push('<button data-action="express">Express · 2 Hardware</button>');
    actions.push(`<button data-action="cargo">First · ${s.priority ? GOOD_NAMES[s.priority] : 'Auto'} ↻</button>`);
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
    blurb = (s.span ? t.spanBlurb : t.linkBlurb(s.len)) + ' Express doubles speed and adds one cargo slot.';
    const stats = world.living.links.get(s.id);
    const fault = world.living.faults.get(s.id);
    if (stats)
      blurb =
        stats.load.toFixed(1) +
        ' / ' +
        stats.capacity.toFixed(1) +
        ' Mbps · ' +
        (stats.redundant ? 'Backup route' : 'Single route') +
        ' · ' +
        blurb;
    if (fault) {
      status =
        fault.cause +
        ' · ' +
        Math.ceil(fault.remaining / (fault.depot === null ? 1 : 4) / (fault.priority ? 1.5 : 1)) +
        's to repair';
      actions.push(
        '<button data-action="faultPriority">' +
          (fault.priority ? '★ Repair first' : 'Prioritize repair') +
          '</button>',
      );
    }
    if (!s.span) actions.push(`<button data-action="clear" class="soft">${t.clear}</button>`);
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
  return `<div class="inspect-head"><strong>${title}</strong><button data-action="close" class="x" aria-label="${copy.hud.close}">×</button></div>
    <div class="inspect-status">${status}</div>
    <div class="inspect-blurb">${blurb}</div>
    ${actions.length ? `<div class="inspect-actions">${actions.join('')}</div>` : ''}`;
}

function refreshInspect() {
  const html = inspectHtml();
  if (html === null && selection) {
    selection = null;
    renderer.focusBuilding = null;
    renderer.focusClient = null;
    renderer.setSelection(null);
  }
  hud.showInspect(html, selection?.kind === 'plot' ? null : selection);
}

// ------------------------------------------------------------------ hints

function has(kind: BuildingKind, activeOnly = false): boolean {
  for (const b of world.buildings.values()) if (b.kind === kind && (!activeOnly || b.state === 'active')) return true;
  return false;
}

function currentHint(): string {
  const far = world.lands[1];
  const m = world.meters;
  const h = copy.hint;
  if (world.segments.size === 0) return h.firstLink;
  if (!has('powerStation')) return h.power;
  if (!has('workshop')) return h.hardware;
  if (!has('streamer')) return h.streams;
  if (world.lost) return h.riot;
  if (world.riotAge > 0) return h.riotWarn;
  if (world.stats.jobs > world.stats.neighbors) return h.emptyJobs;
  if (m.joy < 0.5) return h.phones;
  if (m.power < 0.35) return h.lowPower;
  if (m.flow < 0.4) return h.congestion;
  if (!far.reached) {
    const p = world.project;
    if (p)
      return h.layingSpan(
        p.copper,
        p.copperNeed ?? TUNING.spanCopper,
        p.hardware,
        p.hardwareNeed ?? TUNING.spanHardware,
        pct(p.progress),
      );
    if (has('cableYard', true)) return h.dragSpan;
    if (m.uptime >= 80) return h.humming;
    return h.readySpan;
  }
  if (world.stats.jobs > world.stats.staffed) return h.farEmpty;
  if (m.joy < 0.6) return h.farStreams;
  if (m.uptime >= 80) return h.stable;
  return h.watch;
}

// ------------------------------------------------------------------- loop

const STEP = 1 / 30;
let acc = 0;
let last = performance.now();
let uiTimer = 0;

function retryIsland() {
  island.restart(true);
}

function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const simStart = performance.now();
  if (!world.lost && !desk.paused && !document.hidden) {
    acc += dt * speed;
    let steps = 0;
    while (acc >= STEP && steps < 16) {
      world.tick(STEP);
      if (world.riotAge > 0 && speed > 1) hud.setSpeed((speed = 1));
      if (world.lost) {
        acc = 0;
        break;
      }
      acc -= STEP;
      steps++;
    }
    if (steps === 16) acc = 0;
  }

  for (const e of world.events.splice(0)) {
    if (e.type === 'built') desk.audio.cue('built');
    if (e.type === 'landReached') {
      desk.audio.cue('land');
      const banner = document.createElement('div');
      banner.className = 'land-banner';
      banner.textContent = '✦  ' + world.lands[e.land].name + ' online  ✦';
      document.body.append(banner);
      setTimeout(() => banner.remove(), 3200);
    }
    if (e.type === 'toast') hud.toast(e.text);
  }
  if (world.lost) {
    document.body.classList.add('riot');
    if (renderer.riotElapsed >= 5) hud.showRiot(retryIsland);
  }

  const renderStart = performance.now();
  if (!world.lost) refreshHighlight();
  renderer.render(dt, acc);
  renderer.draw();
  desk.measure(renderStart - simStart, performance.now() - renderStart);

  uiTimer -= dt;
  if (uiTimer <= 0) {
    uiTimer = 0.25;
    desk.update();
    hud.setMeters(world.meters, world.stock('hardware'));
    hud.setHint(currentHint());
    refreshInspect();
  }
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

if (import.meta.env.DEV) Object.assign(window, { netstead: { world, renderer, audio: desk.audio } });
