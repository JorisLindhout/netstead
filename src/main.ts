import { gameText } from './content/feedback';
import type { GameMessage } from './sim/messages';
import { townDemos } from './dev/scenarios';
import { installAutosave } from './app/autosave';
import { startLoop } from './app/loop';
import { mainText } from './content/en/mainText';
import { acquisition } from './sim/growth';
import { BUILDINGS, type BuildingKind } from './defs';
import { inspectHtml, type Selection } from './ui/inspector';
import './style.css';
import { copy } from './copy';
import { type Hex, adjacent, eq, hkey, line, neighbors, toWorld } from './hex';
import { Input } from './input';
import { Renderer } from './render/renderer';
import { controls } from './controls';
import { openIsland } from './persistence';
import { History, type Command } from './session';
import { Hud, type ToolId } from './ui/hud';
import { showErrorScreen } from './ui/errorScreen';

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
canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  showErrorScreen('contextLost');
});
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
let anchorPath: Hex | null = null;
let anchorSpan: Hex | null = null;
let highlightKey = '';

let desk: ReturnType<typeof controls>;
function clearAnchors() {
  anchorPath = null;
  anchorSpan = null;
  renderer.setPreview([], true);
}
function cycleSpeed() {
  speed = speed === 1 ? 2 : speed === 2 ? 4 : speed === 4 ? 0.5 : 1;
  hud.setSpeed(speed);
}
const hud = new Hud(document.getElementById('hud')!, {
  selectTool(id) {
    renderer.setBlueprint(null, null, false);
    clearAnchors();
    tool = id;
    hud.setTool(id);
    desk?.setClearActive(id === 'clear');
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
  toggleClear() {
    const next: ToolId = tool === 'clear' ? 'look' : 'clear';
    renderer.setBlueprint(null, null, false);
    clearAnchors();
    tool = next;
    if (next === 'clear') hud.closeTray();
    hud.setTool(next);
    desk.setClearActive(next === 'clear');
    if (next !== 'look') select(null);
    highlightKey = '';
  },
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

installAutosave(island, (text) => hud.toast(text));
function inspect(id: number) {
  const b = world.buildings.get(id);
  if (!b) return;
  const p = toWorld(b);
  renderer.target.set(p.x, 0, p.z);
  renderer.updateCamera();
  select({ kind: 'building', id });
}
function focus(s: Selection) {
  clearAnchors();
  tool = 'look';
  hud.setTool(tool);
  desk.setClearActive(false);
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

function report(err: GameMessage | null) {
  if (err) hud.toast(gameText(err, world.lands));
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
      case 'path': {
        const hit = snapOrigin(x, y, true, pathOrigin, 0.85);
        if (!anchorPath) {
          if (!hit) return hud.toast(copy.toast.dragLink);
          anchorPath = hit;
          renderer.setPreview([hit], true);
          return;
        }
        const target = hit ?? h;
        if (eq(target, anchorPath)) return clearAnchors();
        const routed = routePath(anchorPath, target);
        clearAnchors();
        if (routed && routed.length >= 2) return order({ type: 'link', path: routed });
        return hud.toast(copy.toast.dragLink);
      }
      case 'span': {
        if (!anchorSpan) {
          const hit = snapOrigin(x, y, true, spanOrigin, 0.95);
          if (!hit) return hud.toast(copy.toast.dragSpan);
          anchorSpan = hit;
          renderer.setPreview([hit], true, true);
          return;
        }
        if (eq(h, anchorSpan)) return clearAnchors();
        const from = anchorSpan;
        clearAnchors();
        const err = orders.execute({ type: 'span', from, to: h });
        report(err);
        if (!err) hud.toast(copy.toast.spanPlanned);
        return;
      }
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
      if (anchorPath) return false;
      const start = snapOrigin(x, y, snap, pathOrigin, 0.85);
      if (!start) return false;
      drawPath = [{ q: start.q, r: start.r }];
      renderer.setPreview(drawPath, false);
      return true;
    }
    if (tool === 'span') {
      if (anchorSpan) return false;
      const start = snapOrigin(x, y, snap, spanOrigin, 0.95);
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
      if (drawPath.length >= 2) {
        order({ type: 'link', path: drawPath });
      } else {
        // A short tap on a start node anchors it so the player can pan/zoom and tap the destination.
        anchorPath = drawPath[0];
        drawPath = null;
        renderer.setPreview([anchorPath], true);
        return;
      }
    } else if (spanFrom) {
      const h = renderer.hexAt(x, y);
      if (h && !eq(h, spanFrom)) {
        const err = orders.execute({ type: 'span', from: spanFrom, to: h });
        report(err);
        if (!err) hud.toast(copy.toast.spanPlanned);
      } else {
        anchorSpan = spanFrom;
        spanFrom = null;
        renderer.setPreview([anchorSpan], true, true);
        return;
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

function snapOrigin(x: number, y: number, snap: boolean, origin: (h: Hex) => Hex | null, maxRadius = 0.85): Hex | null {
  const h = renderer.hexAt(x, y);
  if (!h) return null;
  const hit = origin(h);
  if (hit || !snap) return hit;
  const p = renderer.groundAt(x, y);
  if (!p) return null;
  let best: Hex | null = null;
  let bestD = maxRadius * maxRadius;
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

function routePath(from: Hex, to: Hex): Hex[] | null {
  const targetKey = hkey(to.q, to.r);
  const startKey = hkey(from.q, from.r);
  if (startKey === targetKey) return null;
  const prev = new Map<number, Hex | null>([[startKey, null]]);
  const queue: Hex[] = [from];
  for (let i = 0; i < queue.length && queue.length < 400; i++) {
    const cur = queue[i];
    for (const n of neighbors(cur)) {
      const k = hkey(n.q, n.r);
      if (prev.has(k)) continue;
      const step = world.pathStep(n);
      if (step === 'blocked') continue;
      prev.set(k, cur);
      if (k === targetKey) {
        const path: Hex[] = [];
        let node: Hex | null = n;
        while (node) {
          path.push({ q: node.q, r: node.r });
          node = prev.get(hkey(node.q, node.r)) ?? null;
        }
        return path.reverse();
      }
      if (step === 'open') queue.push(n);
    }
  }
  return null;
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
    clearAnchors();
    tool = 'look';
    hud.setTool('look');
    desk.setClearActive(false);
    hud.closeTray();
    select(null);
    highlightKey = '';
  }
});

function syncViewport() {
  const vv = window.visualViewport?.height ?? window.innerHeight;
  const baseHeight = Math.max(vv, window.innerHeight);
  const standalone =
    matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const landscape = window.innerWidth > window.innerHeight;
  const screenW = landscape
    ? Math.max(window.screen.width, window.screen.height)
    : Math.min(window.screen.width, window.screen.height);
  const screenH = landscape
    ? Math.min(window.screen.width, window.screen.height)
    : Math.max(window.screen.width, window.screen.height);
  // On iOS standalone PWAs with black-translucent + viewport-fit=cover, WebKit reports
  // innerHeight / visualViewport.height short by the status-bar inset, exposing a bottom strip.
  const fullscreenStandalone = standalone && Math.abs(window.innerWidth - screenW) <= 2;
  const height = fullscreenStandalone && screenH > baseHeight && screenH - baseHeight <= 120 ? screenH : baseHeight;
  document.documentElement.style.setProperty('--app-height', `${Math.round(height)}px`);
  renderer.resize();
}
syncViewport();
new ResizeObserver(syncViewport).observe(canvas);
window.addEventListener('resize', syncViewport);
window.addEventListener('pageshow', syncViewport);
window.visualViewport?.addEventListener('resize', syncViewport);
window.visualViewport?.addEventListener('scroll', syncViewport);
window.addEventListener('orientationchange', () => requestAnimationFrame(syncViewport));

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

startLoop({
  world,
  renderer,
  hud,
  desk,
  speed: () => speed,
  normalSpeed: () => hud.setSpeed((speed = 1)),
  retryIsland: () => island.restart(true),
  refreshHighlight,
  refreshInspect,
});
if (import.meta.env.DEV) Object.assign(window, { netstead: { world, renderer, audio: desk.audio } });
