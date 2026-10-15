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
import { World, type Building } from './sim/world';
import { Hud, type ToolId } from './ui/hud';

type Selection =
  | { kind: 'building'; id: number }
  | { kind: 'junction'; id: number }
  | { kind: 'segment'; id: number }
  | { kind: 'patch'; q: number; r: number };

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || Math.floor(Math.random() * 1e9);
document.title = copy.title;

const canvas = document.getElementById('game') as HTMLCanvasElement;
const world = new World(seed);
const { loadModels } = await import('./render/prefabs');
await loadModels();
const demo = params.get('demo');
if (import.meta.env.DEV && (demo === 'home' || demo === 'span' || demo === 'wide')) {
  const { autobuild } = await import('./dev/autobuild');
  autobuild(world, demo, (s) => console.info('[demo]', s));
}
const renderer = new Renderer(canvas, world);

let tool: ToolId = 'look';
let selection: Selection | null = null;
let speed = 1;
let drawPath: Hex[] | null = null;
let spanFrom: Hex | null = null;
let highlightKey = '';

const hud = new Hud(document.getElementById('hud')!, {
  selectTool(id) {
    tool = id;
    hud.setTool(id);
    if (id !== 'look') select(null);
    highlightKey = '';
  },
  cycleSpeed() {
    speed = speed === 1 ? 2 : speed === 2 ? 4 : 1;
    hud.setSpeed(speed);
  },
  action(name) {
    const b = selection?.kind === 'building' ? world.buildings.get(selection.id) : undefined;
    if (name === 'close') return select(null);
    if (name === 'upgrade' && b) return report(world.upgrade(b));
    if (name === 'clear') {
      const h = selectionHex();
      if (h) report(world.demolishAt(h));
      select(null);
    }
  },
});

function report(err: string | null) {
  if (err) hud.toast(err);
  else navigator.vibrate?.(8);
}

function select(s: Selection | null) {
  selection = s;
  renderer.setSelection(selectionHex());
  refreshInspect();
}

function selectionHex(): Hex | null {
  if (!selection) return null;
  if (selection.kind === 'building') return world.buildings.get(selection.id) ?? null;
  if (selection.kind === 'junction') return world.junctions.get(selection.id) ?? null;
  if (selection.kind === 'patch') return selection;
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
        const patch = world.tile(h)?.patch;
        if (b) select({ kind: 'building', id: b.id });
        else if (j) select({ kind: 'junction', id: j.id });
        else if (s) select({ kind: 'segment', id: s.id });
        else if (patch) select({ kind: 'patch', q: h.q, r: h.r });
        else select(null);
        return;
      }
      case 'path':
        return hud.toast(copy.toast.dragLink);
      case 'span':
        return hud.toast(copy.toast.dragSpan);
      case 'junction':
        return report(world.placeJunction(h));
      case 'clear':
        return report(world.demolishAt(h));
      default:
        return report(world.placeBuilding(tool, h));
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
      const start = snapOrigin(x, y, snap, spanOrigin);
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
      renderer.setPreview(path, err === null, true);
    }
  },

  drawEnd(x, y) {
    if (drawPath) {
      if (drawPath.length >= 2) report(world.buildPath(drawPath));
    } else if (spanFrom) {
      const h = renderer.hexAt(x, y);
      if (h && !eq(h, spanFrom)) {
        const err = world.commissionSpan(spanFrom, h);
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
  if (e.key === 'Escape') {
    tool = 'look';
    hud.setTool('look');
    hud.closeTray();
    select(null);
    highlightKey = '';
  }
});

window.addEventListener('resize', () => renderer.resize());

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
    if (b.got < b.need) return t.buildNeed(verb, GOOD_NAMES.fittings, b.got, b.need, connected ? '' : t.linkToNetwork);
    const stage = b.buildProgress < 0.34 ? t.scaffolding : b.buildProgress < 0.67 ? t.raisingWalls : t.fittingOut;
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
  if (b.kind === 'heart') {
    const out = b.tier === 2 ? TUNING.heartWarmthT2 : TUNING.heartWarmth;
    return b.working ? t.heartOnline(out, b.inv.ember, slack) : t.heartOffline;
  }
  if (def.storeCap) {
    const goods = GOODS.filter((g) => b.inv[g] > 0).map((g) => `${GOOD_NAMES[g]} ${b.inv[g]}`);
    return t.storeStock(goods.join(' · ') || t.empty, Math.round(b.charge));
  }
  if (b.kind === 'lodging') {
    const bunks = def.room ?? 0;
    const here = [...world.workers.values()].filter((w) => w.home === b.id);
    const atHome = here.filter((w) => w.state === 'home').length;
    if (!here.length) return t.lodgingWaiting(bunks);
    if (atHome) return t.lodgingHome(here.length, bunks, atHome);
    return t.lodgingAtWork(here.length, bunks);
  }
  if (b.kind === 'spanworks') {
    const p = world.project;
    if (!p) return t.spanworksReady;
    return t.spanworksLaying(
      pct(p.progress),
      p.pearl,
      TUNING.spanPearl,
      p.fittings,
      TUNING.spanFittings,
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
  if (selection.kind === 'building') {
    const b = world.buildings.get(selection.id);
    if (!b) return null;
    const def = BUILDINGS[b.kind];
    title = def.name + (b.tier === 2 ? copy.inspect.tier2 : '');
    status = buildingStatus(b);
    blurb = def.blurb;
    if (world.canUpgrade(b)) actions.push(`<button data-action="upgrade">${copy.hud.upgrade(TUNING.upgradeCost)}</button>`);
    if (b.kind !== 'nest') actions.push(`<button data-action="clear" class="soft">${copy.inspect.clear}</button>`);
  } else if (selection.kind === 'junction') {
    const j = world.junctions.get(selection.id);
    if (!j) return null;
    const door = j.door != null ? world.buildings.get(j.door) : undefined;
    title = door ? copy.inspect.buildingNode(BUILDINGS[door.kind].name) : copy.inspect.node;
    status = j.items.length
      ? copy.inspect.goodsQueued(j.items.length) + (j.items.length >= 6 ? copy.inspect.congested : '')
      : copy.inspect.nodeClear;
    blurb = copy.inspect.nodeBlurb;
    if (!door || door.kind !== 'nest') actions.push(`<button data-action="clear" class="soft">${copy.inspect.clear}</button>`);
  } else if (selection.kind === 'segment') {
    const s = world.segments.get(selection.id);
    if (!s) return null;
    const c = s.carrier;
    const t = copy.inspect;
    const load = c.load.map((i) => GOOD_NAMES[i.good]).join(', ') || t.goodsFallback;
    title = s.span ? t.seaCable : t.link;
    status =
      c.blocked > 0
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
    blurb = s.span ? t.spanBlurb : t.linkBlurb(s.len);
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
    renderer.setSelection(null);
  }
  hud.showInspect(html);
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
  if (!has('heart')) return h.power;
  if (!has('bench')) return h.hardware;
  if (!has('hearth')) return h.streams;
  if (world.lost) return h.riot;
  if (world.riotAge > 0) return h.riotWarn;
  if (world.stats.jobs > world.stats.neighbors) return h.emptyJobs;
  if (m.comfort < 0.5) return h.phones;
  if (m.warmth < 0.35) return h.lowPower;
  if (m.flow < 0.4) return h.congestion;
  if (!far.reached) {
    const p = world.project;
    if (p) return h.layingSpan(p.pearl, TUNING.spanPearl, p.fittings, TUNING.spanFittings, pct(p.progress));
    if (has('spanworks', true)) return h.dragSpan;
    if (m.balance >= 80) return h.humming;
    return h.readySpan;
  }
  if (world.stats.jobs > world.stats.staffed) return h.farEmpty;
  if (m.comfort < 0.6) return h.farStreams;
  if (m.balance >= 80) return h.stable;
  return h.watch;
}

// ------------------------------------------------------------------- loop

const STEP = 1 / 30;
let acc = 0;
let last = performance.now();
let uiTimer = 0;

function retryIsland() {
  location.href = `${location.pathname}?seed=${Math.floor(Math.random() * 1e9)}`;
}

function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!world.lost) {
    acc += dt * speed;
    let steps = 0;
    while (acc >= STEP && steps < 16) {
      world.tick(STEP);
      acc -= STEP;
      steps++;
    }
    if (steps === 16) acc = 0;
  }

  for (const e of world.events.splice(0)) {
    if (e.type === 'toast') hud.toast(e.text);
    if (e.type === 'riot') hud.showRiot(retryIsland);
  }
  if (world.lost) hud.showRiot(retryIsland);

  refreshHighlight();
  renderer.render(dt);
  renderer.draw();

  uiTimer -= dt;
  if (uiTimer <= 0) {
    uiTimer = 0.25;
    hud.setMeters(world.meters, world.stock('fittings'));
    hud.setHint(currentHint());
    refreshInspect();
  }
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

Object.assign(window, { netstead: { world, renderer } });
