import './style.css';
import { BUILDINGS, GOODS, GOOD_NAMES, TUNING, type BuildingKind } from './defs';
import { type Hex, adjacent, eq, line } from './hex';
import { Input } from './input';
import { Renderer } from './render/renderer';
import { World, type Building } from './sim/world';
import { Hud, type ToolId } from './ui/hud';

type Selection =
  | { kind: 'building'; id: number }
  | { kind: 'junction'; id: number }
  | { kind: 'segment'; id: number };

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || Math.floor(Math.random() * 1e9);

const canvas = document.getElementById('game') as HTMLCanvasElement;
const world = new World(seed);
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
        if (b) select({ kind: 'building', id: b.id });
        else if (j) select({ kind: 'junction', id: j.id });
        else if (s) select({ kind: 'segment', id: s.id });
        else select(null);
        return;
      }
      case 'path':
        return hud.toast('Drag from a Node (or a building) to lay a Link.');
      case 'span':
        return hud.toast('Drag from a shore Node across the sea to the far island.');
      case 'junction':
        return report(world.placeJunction(h));
      case 'clear':
        return report(world.demolishAt(h));
      default:
        return report(world.placeBuilding(tool, h));
    }
  },

  drawStart(x, y) {
    const h = renderer.hexAt(x, y);
    if (!h) return false;
    if (tool === 'path') {
      const b = world.buildingAt(h);
      const start = b ? world.junctions.get(b.door)! : world.pathStep(h) === 'end' ? h : null;
      if (!start) return false;
      drawPath = [{ q: start.q, r: start.r }];
      renderer.setPreview(drawPath, false);
      return true;
    }
    if (tool === 'span' && world.junctionAt(h) && world.isShore(h)) {
      spanFrom = h;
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
        if (!err) hud.toast('Sea Cable planned. Feed the Cable Yard Copper and Hardware.');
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
    hud.setTool('look');
    tool = 'look';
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
  if (b.state === 'site' || b.state === 'upgrading') {
    const verb = b.state === 'site' ? 'Being built' : 'Upgrading';
    if (b.got < b.need) return `${verb} — Hardware ${b.got}/${b.need}${connected ? '' : ' · link its Node to the network'}`;
    return `${verb} — booting ${pct(b.buildProgress)}`;
  }
  if (b.kind === 'neighbor') {
    const { room, neighbors } = world.stats;
    const mood = b.sat > 0.7 ? 'Happy' : b.sat > 0.35 ? 'Wants Streams' : 'Grumpy';
    return `${mood} · Joy ${pct(b.sat)} · Streams queued ${b.inv.comfort}${neighbors > room ? ' · crowded (short on Capacity)' : ''}${connected ? '' : ' · offline'}`;
  }
  if (b.kind === 'heart') {
    const out = b.tier === 2 ? TUNING.heartWarmthT2 : TUNING.heartWarmth;
    return b.working ? `Online · +${out} Power · Batteries ${b.inv.ember}` : 'Offline — needs Batteries';
  }
  if (def.storeCap) {
    const goods = GOODS.filter((g) => b.inv[g] > 0).map((g) => `${GOOD_NAMES[g]} ${b.inv[g]}`);
    return `${goods.join(' · ') || 'Empty'} · Power banked ${Math.round(b.charge)}`;
  }
  if (b.kind === 'lodging') return `Capacity for ${def.room} Users`;
  if (b.kind === 'spanworks') {
    const p = world.project;
    if (!p) return 'Ready. Pick the Sea Cable tool and drag from a shore Node.';
    return `Laying the Sea Cable ${pct(p.progress)} · Copper ${p.pearl}/${TUNING.spanPearl} · Hardware ${p.fittings}/${TUNING.spanFittings}${b.working && b.warm < 1 ? ' · slowed, short on Power' : ''}`;
  }
  if (!connected) return 'Offline — link its Node to the network.';
  if (b.wantWork && b.warm < 0.25) return 'No Power — can’t work';
  if (b.working) return `Working${b.warm < 1 ? ' (slowed — short on Power)' : ''}`;
  if (b.out >= TUNING.outputCap) return `${GOOD_NAMES[def.output!]} piling up — nothing needs it`;
  if (def.input && b.inv[def.input] === 0) return `Waiting for ${GOOD_NAMES[def.input]}`;
  return 'Resting';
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
    title = def.name + (b.tier === 2 ? ' · Tier 2' : '');
    status = buildingStatus(b);
    blurb = def.blurb;
    if (world.canUpgrade(b)) actions.push(`<button data-action="upgrade">Upgrade ◆${TUNING.upgradeCost}</button>`);
    if (b.kind !== 'nest' && b.kind !== 'neighbor') actions.push('<button data-action="clear" class="soft">Clear</button>');
  } else if (selection.kind === 'junction') {
    const j = world.junctions.get(selection.id);
    if (!j) return null;
    const door = j.door != null ? world.buildings.get(j.door) : undefined;
    title = door ? `${BUILDINGS[door.kind].name}’s Node` : 'Node';
    status = j.items.length ? `${j.items.length} goods queued${j.items.length >= 6 ? ' — getting congested' : ''}` : 'Clear';
    blurb = 'Goods hop between carriers here. Split long Links with more Nodes so more carriers can help.';
    if (!door || (door.kind !== 'nest' && door.kind !== 'neighbor'))
      actions.push('<button data-action="clear" class="soft">Clear</button>');
  } else {
    const s = world.segments.get(selection.id);
    if (!s) return null;
    const c = s.carrier;
    title = s.span ? 'Sea Cable' : 'Link';
    status =
      c.blocked > 0
        ? 'Carrier waiting — the next Node is full'
        : c.state === 'idle'
          ? 'Carrier resting'
          : c.state === 'fetch'
            ? 'Carrier fetching'
            : `Carrying ${c.load.map((i) => GOOD_NAMES[i.good]).join(', ')}`;
    blurb = s.span ? 'A big cable under the sea. Carries several goods at once.' : `${s.len} hexes, one carrier.`;
    if (!s.span) actions.push('<button data-action="clear" class="soft">Clear</button>');
  }
  return `<div class="inspect-head"><strong>${title}</strong><button data-action="close" class="x" aria-label="Close">×</button></div>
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
  if (world.segments.size === 0) return 'Network → Link, then drag from the Hub’s Node (just below-right of it).';
  if (!has('heart')) return 'Power: Solar Panel by a Sunspot → Battery Works → Power Station. Link their Nodes.';
  if (!has('bench')) return 'Hardware: Sifter by a Sand dune → Glassworks → Workshop keeps Hardware coming.';
  if (!has('hearth')) return 'Users want Streams: Recorder by an Idea pool → Editor → Streamer. Link each User.';
  if (m.warmth < 0.35) return 'Running low on Power. More Batteries, another Power Station, or an upgrade.';
  if (m.flow < 0.4) return 'Goods are congested at a Node. Split long Links with Nodes, or add a second route.';
  if (!far.reached) {
    const p = world.project;
    if (p) return `Laying the Sea Cable — Copper ${p.pearl}/${TUNING.spanPearl}, Hardware ${p.fittings}/${TUNING.spanFittings}, ${pct(p.progress)}.`;
    if (has('spanworks', true)) return 'Pick the Sea Cable tool and drag from a shore Node across the sea to the far island.';
    if (m.balance >= 80) return 'Your little network is stable. Log off happy — or reach the far island: Diver + Cable Yard.';
    return 'Keep Uptime high. When ready: Diver by a Copper reef, then a Cable Yard.';
  }
  if (world.stats.neighbors > world.stats.room) return 'New Users need Capacity — build Hotspots.';
  if (m.comfort < 0.6) return 'Get Streams across the Sea Cable to the new Users — Link them up on the far island too.';
  if (m.balance >= 80) return 'The wider network is stable. Rest here, or keep growing.';
  return 'Watch for congested Nodes and slowed buildings — that’s where to help.';
}

// ------------------------------------------------------------------- loop

const STEP = 1 / 30;
let acc = 0;
let last = performance.now();
let uiTimer = 0;

function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += dt * speed;
  let steps = 0;
  while (acc >= STEP && steps < 16) {
    world.tick(STEP);
    acc -= STEP;
    steps++;
  }
  if (steps === 16) acc = 0;

  for (const e of world.events.splice(0)) if (e.type === 'toast') hud.toast(e.text);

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
