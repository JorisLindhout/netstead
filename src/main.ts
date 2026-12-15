import { townDemos } from './dev/scenarios';
import { storageText } from './content/en/storage';
import { mainText } from './content/en/mainText';
import { acquisition } from './sim/growth';
import { BUILDINGS, type BuildingKind } from './defs';
import { inspectHtml, type Selection } from './ui/inspector';
import './style.css';
import { copy } from './copy';
import { type Hex, adjacent, eq, line, neighbors, toWorld } from './hex';
import { Input } from './input';
import { Renderer } from './render/renderer';
import { controls } from './controls';
import { openIsland } from './persistence';
import { History, type Command } from './session';
import { Hud, type ToolId } from './ui/hud';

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
  import.meta.env.DEV && island.demo && demo && townDemos.some((name) => name === demo)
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
function cycleSpeed() {
  speed = speed === 1 ? 2 : speed === 2 ? 4 : speed === 4 ? 0.5 : 1;
  hud.setSpeed(speed);
}
const hud = new Hud(document.getElementById('hud')!, {
  selectTool(id) {
    renderer.setBlueprint(null, null, false);
    tool = id;
    hud.setTool(id);
    if (id !== 'look') select(null);
    highlightKey = '';
  },
  cycleSpeed,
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
      if (!world.allItems().some((f) => f.item.id === id)) return hud.toast(mainText.alreadyDelivered);
      select(null);
      renderer.followItem = id;
      return hud.toast(mainText.followingCargo);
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
        if (confirm(mainText.confirmRemoveLink)) order({ type: 'unlink', id: selection.id });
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
  cycleSpeed,
  speedLabel: () => hud.speedLabel(),
  recover: () => order({ type: 'recover' }),
  save: () =>
    hud.toast(
      island.save() ? mainText.islandSaved : island.demo ? mainText.demosAreTemporary : mainText.saveUnavailable,
    ),
  restart: island.restart,
  list: island.list,
  load: island.load,
  rewind(redo) {
    if (!orders.rewind(redo)) return hud.toast(redo ? mainText.nothingToRedo : mainText.nothingToUndo);
    select(null);
    highlightKey = '';
    hud.toast(redo ? mainText.orderRestored : mainText.undoComplete);
  },
});

let saveWarning = island.failed;
if (island.failed) hud.toast(mainText.localSaveError);
else if (island.recovered) hud.toast(storageText.recovered);
function autosave() {
  if (world.lost || island.demo || saveWarning) return;
  if (!island.save()) {
    saveWarning = true;
    hud.toast(mainText.autosaveError);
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
    if (confirm(cost ? mainText.relocate(cost) : mainText.confirmVacancy)) order({ type: 'clear', at: h });
    return;
  }
  if (confirm(mainText.confirmClear)) order({ type: 'clear', at: h });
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
      const { err, path, code } = world.checkSpan(spanFrom, h);
      // Keep the accent preview while the pointer is still over water.
      const ok = err === null || code === 'landOnIsland';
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

function refreshInspect() {
  const html = inspectHtml(world, selection);
  if (html === null && selection) {
    selection = null;
    renderer.focusBuilding = null;
    renderer.focusClient = null;
    renderer.setSelection(null);
  }
  hud.showInspect(html, selection?.kind === 'plot' ? null : selection);
}

// ------------------------------------------------------------------ hints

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
      banner.textContent = mainText.online(world.lands[e.land].name);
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
    hud.setHint();
    refreshInspect();
  }
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

if (import.meta.env.DEV) Object.assign(window, { netstead: { world, renderer, audio: desk.audio } });
