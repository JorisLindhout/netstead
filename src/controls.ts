import './controls.css';
import type { ClientKind } from './sim/living';
import {
  awardReport,
  clientReport,
  historyReport,
  incidentReport,
  reportTabs,
  serviceChip,
  type ReportTab,
} from './ui/networkReport';
import type { Renderer } from './render/renderer';
import type { World } from './sim/world';
import { BUILDINGS, GOODS, GOOD_NAMES } from './defs';
import { toWorld } from './hex';
import { Soundscape } from './audio';
import { copy } from './copy';

const layers = {
  none: 'Natural colors',
  power: 'Gold producers · green supplied · red shortage',
  traffic: 'Blue idle · green active · red blocked',
  joy: 'Green content · red struggling',
  supply: 'Follow goods in gold. Inspect a building to focus its routes.',
  coverage: 'Green marks open building space',
  development: 'Find sites where clients can move in.',
  service: 'Compare the service reaching each client.',
  bandwidth: 'Find busy Links and spare capacity.',
  resilience: 'Check which Links have a backup route.',
  maintenance: 'Locate depots and damaged Links.',
  weather: 'See where weather affects your network.',
};

// Shorter pause bars so the glyph matches the other dock icons.
const icons = {
  pause: 'M9 7v10 M15 7v10',
  play: 'M8 6l11 6-11 6z',
  layers: 'M2 8l10-5 10 5-10 5z M3 12l9 5 9-5 M3 16l9 5 9-5',
  map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15',
  // Tooth outline — hub drawn as a circle in the menu button SVG.
  menu: 'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z',
};

const dockOrder = [
  { id: 'pause', label: 'Pause (Space)', path: icons.pause },
  { id: 'layers', label: 'Network layers', path: icons.layers },
  { id: 'map', label: 'Island map', path: icons.map },
] as const;

const button = (id: string, title: string, active = false, row = false) =>
  `<button data-id="${id}" class="${active ? 'active' : ''} ${row ? 'row' : ''}">${title}</button>`;

function healthBlock(w: World) {
  const m = w.meters;
  const s = w.stats;
  const meters: { key: keyof typeof m; label: string }[] = [
    { key: 'joy', label: copy.meters.joy },
    { key: 'power', label: copy.meters.power },
    { key: 'flow', label: copy.meters.flow },
    { key: 'capacity', label: copy.meters.capacity },
  ];
  const bars = meters
    .map((meter) => {
      const pct = Math.round(m[meter.key] * 100);
      return `<div class="health-meter${m[meter.key] < 0.4 ? ' low' : ''}"><span>${meter.label} ${pct}%</span><i style="width:${pct}%"></i></div>`;
    })
    .join('');
  const relief =
    w.recoveryCooldown > 0
      ? `<button data-id="recover" disabled>Supplies in ${Math.ceil(w.recoveryCooldown)}s</button>`
      : `<button data-id="recover">Request emergency supplies</button>`;
  return `<div class="health-card">
      <b>${m.uptime}% settlement Health</b>
      <small>Power ${Math.round(s.supply * 10) / 10} generated / ${s.demand} drawn · ${s.staffed}/${s.jobs} jobs · ${s.neighbors}/${s.capacity} crew bunks</small>
      <div class="health-meters">${bars}</div>
      ${relief}
    </div>`;
}

export function controls(
  w: World,
  r: Renderer,
  callbacks: {
    rewind: (redo: boolean) => void;
    restart: (same: boolean) => void;
    save: () => void;
    list: () => number[];
    load: (seed: number) => void;
    inspect: (id: number) => void;
    priority: (id: number) => void;
    client: (id: number) => void;
    segment: (id: number) => void;
    clientPriority: (id: number) => void;
    preventive: () => void;
    weatherResearch: () => void;
    satelliteMode: () => void;
    classPriority: (kind: ClientKind | null) => void;
    faultPriority: (segment: number) => void;
    cycleSpeed: () => void;
    speedLabel: () => string;
    recover: () => void;
  },
) {
  const audio = new Soundscape();
  const dock = document.createElement('nav');
  dock.className = 'dock';
  dock.ariaLabel = 'Settlement controls';
  const panel = document.createElement('dialog');
  panel.className = 'desk';
  document.body.append(dock, panel);
  dock.innerHTML = dockOrder
    .map(
      ({ id, label, path }) =>
        `<button data-id="${id}" title="${label}" aria-label="${label}"><svg viewBox="0 0 24 24"><path d="${path}"/></svg></button>`,
    )
    .join('');

  const top = document.querySelector<HTMLElement>('.hud-top')!;
  const menuBtn = document.createElement('button');
  menuBtn.className = 'chip chip-btn menu-chip';
  menuBtn.dataset.id = 'menu';
  menuBtn.title = 'Menu';
  menuBtn.setAttribute('aria-label', 'Menu');
  menuBtn.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons.menu}"/><circle cx="12" cy="12" r="3"/></svg>`;
  top.append(menuBtn);

  let paused = false,
    low = false;
  const pause = dock.querySelector<HTMLButtonElement>('[data-id=pause]')!;
  function toggle() {
    paused = !paused;
    pause.classList.toggle('active', paused);
    pause.title = paused ? 'Resume (Space)' : dockOrder[0].label;
    pause.ariaLabel = pause.title;
    pause.querySelector('path')!.setAttribute('d', paused ? icons.play : icons.pause);
  }
  function show(title: string, body: string) {
    panel.innerHTML = `<header><h2>${title}</h2><button data-id="close" aria-label="Close">✕</button></header>` + body;
    panel.setAttribute('aria-label', title);
    if (!panel.open) panel.showModal();
    panel.scrollTop = 0;
  }
  function menu() {
    show(
      'Island ' + w.seed,
      `
      <section class="menu-play">
        ${button('speed', 'Speed · ' + callbacks.speedLabel())}
        ${button('audio', audio.enabled ? 'Sound on' : 'Sound off', audio.enabled)}
        ${button('quality', low ? 'Graphics · Low' : 'Graphics · High')}
        ${button('report', 'Trends & construction', false, true)}
      </section>
      <section>${['cozy', 'standard', 'challenge'].map((m) => button(m, m[0].toUpperCase() + m.slice(1), m === w.mode)).join('')}
      <small>${w.mode === 'cozy' ? 'Relaxed demand and no riots.' : w.mode === 'standard' ? '90 seconds to restore Joy before a riot.' : 'Higher demand and just 24 seconds to avert a riot.'}</small></section>
      <section>${button('undo', '↶ Undo')}${button('redo', '↷ Redo')}${button('save', 'Save now')}
      <small>Undo rewinds time to your last order. ⌘ / Ctrl Z to undo. Add Shift to redo.</small></section>
      <section>${button('retry', 'Restart island')}${button('new', 'New island')}${button('saved', 'Saves')}</section>
      <small>Space pauses · 1–5 select tools · Esc cancels · Drag to pan · Pinch or scroll to zoom</small>`,
    );
  }
  let simMs = 0,
    renderMs = 0;
  const samples: { time: number; uptime: number; stock: number[]; produced: number[] }[] = [];
  const updateServiceChip = serviceChip(top, w, report);
  function report(tab: ReportTab = 'report') {
    const pages = { customers: clientReport, repairs: incidentReport, history: historyReport, awards: awardReport };
    if (tab !== 'report') return show('Network report', reportTabs(tab, w) + pages[tab](w));
    const queue = [...w.buildings.values()]
      .filter((b) => b.state === 'site' || b.state === 'upgrading')
      .sort((a, b) => Number(b.priority) - Number(a.priority));
    const first = samples[0];
    const rows = GOODS.map((g, i) => {
      const n = w.stock(g),
        delta = n - (first?.stock[i] ?? n);
      return `<section><span>${GOOD_NAMES[g]}<small>${w.produced[g] - (first?.produced[i] ?? 0)} made</small></span><b>${n} &nbsp; (${delta > 0 ? '+' : ''}${delta})</b></section>`;
    }).join('');
    show(
      'Island report',
      reportTabs(tab, w) +
        healthBlock(w) +
        `<svg viewBox="0 0 304 58" width="100%"><path d="M2 28H302" stroke="#ded6c3" stroke-dasharray="4 4"/><polyline fill="none" stroke="#287368" stroke-linejoin="round" stroke-width="3" points="${samples.map((s, i) => [2 + (300 * i) / Math.max(1, samples.length - 1), 54 - s.uptime * 0.5].join(',')).join(' ')}"/></svg>
      <h3>Construction · ${queue.length}</h3>${queue.map((b) => `<section>${button('inspect' + b.id, BUILDINGS[b.kind].name)} ${b.got}/${b.need} ${button('priority' + b.id, b.priority ? '★ First' : 'Prioritize', b.priority)}</section>`).join('')}
      <h3>Stock change · ${Math.round(w.time - (first?.time ?? w.time))}s</h3>${rows}<small>CPU per frame · Simulation ${simMs.toFixed(2)} ms · Drawing ${renderMs.toFixed(2)} ms</small>`,
    );
  }
  function map() {
    show(
      'Archipelago',
      '<canvas width="720" height="420"></canvas><p>Tap anywhere to move the camera.</p>' +
        w.lands
          .map((l) => button('land' + l.id, l.name + '<small>' + l.specialty + '</small>', l.reached, true))
          .join(''),
    );
    const c = panel.querySelector('canvas')!,
      ctx = c.getContext('2d')!;
    ctx.fillStyle = '#a4ced2';
    ctx.fillRect(0, 0, 720, 420);
    const land = [...w.tiles.values()].filter((t) => t.land >= 0);
    const pts = land.map(toWorld);
    const xs = pts.map((p) => p.x),
      zs = pts.map((p) => p.z);
    const x = Math.min(...xs),
      z = Math.min(...zs);
    const scale = Math.min(670 / (Math.max(...xs) - x), 370 / (Math.max(...zs) - z));
    function dot(px: number, pz: number, size: number, color: string) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(25 + (px - x) * scale, 25 + (pz - z) * scale, size, 0, Math.PI * 2);
      ctx.fill();
    }
    land.forEach((t, i) => dot(pts[i].x, pts[i].z, scale * 1.1, w.lands[t.land].reached ? '#fff1ce' : '#d3e0d1'));
    for (const seg of w.segments.values())
      for (const h of seg.path) {
        const p = toWorld(h);
        dot(p.x, p.z, 4, '#856753');
      }
    for (const b of w.buildings.values()) {
      const p = toWorld(b);
      dot(p.x, p.z, 6, '#25625c');
    }
    dot(r.target.x, r.target.z, 10, '#de633a');
    c.onclick = (e) =>
      focus(
        x + ((e.offsetX * 720) / c.clientWidth - 25) / scale,
        z + ((e.offsetY * 420) / c.clientHeight - 25) / scale,
      );
  }
  function focus(x: number, z: number) {
    r.followItem = null;
    r.target.set(x, 0, z);
    r.updateCamera();
    panel.close();
  }
  function click(e: MouseEvent) {
    if (e.target === panel) {
      const rect = panel.getBoundingClientRect();
      if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)
        panel.close();
      return;
    }
    const id = (e.target as Element).closest('button')?.dataset.id;
    if (!id) return;
    if (id === 'pause') return toggle();
    if (id === 'menu') return menu();
    if (id === 'speed') {
      callbacks.cycleSpeed();
      return menu();
    }
    if (id === 'recover') {
      callbacks.recover();
      return refreshReport('report', '[data-id="recover"]');
    }
    if (id === 'saved') {
      const seeds = callbacks.list();
      return show(
        'Saved islands',
        seeds.length
          ? seeds.map((seed) => button('load' + seed, 'Island ' + seed, seed === w.seed, true)).join('')
          : '<p>No local saves yet. Islands save every 20 seconds.</p>',
      );
    }
    if (id.startsWith('load')) return callbacks.load(Number(id.slice(4)));
    if (id === 'map') return map();
    if (id === 'report') return report();
    if (id.startsWith('tab-')) return report(id.slice(4) as ReportTab);
    if (id.startsWith('client:') || id.startsWith('link:')) {
      const target = Number(id.split(':')[1]);
      panel.close();
      return id.startsWith('client:') ? callbacks.client(target) : callbacks.segment(target);
    }
    if (id === 'weatherResearch' || id === 'satelliteMode') {
      callbacks[id]();
      return refreshReport('repairs', id === 'weatherResearch' ? '.weather-research' : '[data-id="satelliteMode"]');
    }
    if (id === 'preventive') {
      callbacks.preventive();
      return refreshReport('repairs', '.protection');
    }
    if (id.startsWith('favor:') || id.startsWith('dispatch:')) {
      const target = Number(id.split(':')[1]);
      const favor = id.startsWith('favor:');
      if (favor) callbacks.clientPriority(target);
      else callbacks.faultPriority(target);
      return refreshReport(favor ? 'customers' : 'repairs', `[data-id="${id}"]`);
    }
    if (id === 'layers')
      return show(
        'Network layers',
        Object.entries(layers)
          .map(([k, v]) =>
            button(
              k,
              (k === 'none' ? 'Off' : k[0].toUpperCase() + k.slice(1)) + '<small>' + v + '</small>',
              r.overlay === k,
              true,
            ),
          )
          .join(''),
      );
    if (id in layers) {
      r.overlay = id as keyof typeof layers;
      dock.querySelector('[data-id=layers]')!.classList.toggle('active', id !== 'none');
    }
    if (id === 'audio') {
      audio.toggle();
      return menu();
    }
    if (id === 'quality') {
      low = !low;
      r.setQuality(low ? 'low' : 'high');
      return menu();
    }
    if (id === 'standard' || id === 'cozy' || id === 'challenge') {
      if (w.mode !== id) {
        w.mode = id;
        w.riotAge = 0;
      }
      return menu();
    }
    if (id.startsWith('land')) {
      const p = toWorld(w.lands[Number(id.slice(4))].center);
      return focus(p.x, p.z);
    }
    if (id.startsWith('priority')) {
      callbacks.priority(Number(id.slice(8)));
      return refreshReport('report', `[data-id="${id}"]`);
    }
    panel.close();
    if (id.startsWith('inspect')) callbacks.inspect(Number(id.slice(7)));
    if (id === 'undo' || id === 'redo') callbacks.rewind(id === 'redo');
    if (id === 'save') callbacks.save();
    if (id === 'new' || id === 'retry') callbacks.restart(id === 'retry');
  }
  function refreshReport(tab: ReportTab, focus: string) {
    const scroll = panel.scrollTop;
    report(tab);
    panel.scrollTop = scroll;
    panel.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
  }
  panel.onchange = (event) => {
    const select = event.target;
    if (select instanceof HTMLSelectElement && select.name === 'class-priority') {
      callbacks.classPriority((select.value || null) as ClientKind | null);
      refreshReport('customers', '[name="class-priority"]');
    }
  };
  dock.onclick = panel.onclick = click;
  menuBtn.onclick = (e) => {
    e.stopPropagation();
    menu();
  };
  window.addEventListener('keydown', (e) => {
    if (panel.open || e.repeat || w.lost) return;
    if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible'))) {
      e.preventDefault();
      toggle();
    }
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
      e.preventDefault();
      callbacks.rewind(e.shiftKey);
    }
  });
  return {
    audio,
    openReport: report,
    measure(sim: number, render: number) {
      if (!paused && !panel.open) {
        simMs += 0.05 * (sim - simMs);
        renderMs += 0.05 * (render - renderMs);
      }
    },
    get paused() {
      return paused || panel.open;
    },
    update() {
      dock.hidden = w.lost;
      menuBtn.hidden = w.lost;
      updateServiceChip();
      if (samples.length && samples.at(-1)!.time > w.time) samples.length = 0;
      if (!samples.length || w.time - samples.at(-1)!.time >= 5) {
        samples.push({
          time: w.time,
          uptime: w.meters.uptime,
          stock: GOODS.map((g) => w.stock(g)),
          produced: GOODS.map((g) => w.produced[g]),
        });
        if (samples.length > 61) samples.shift();
      }
      audio.update(w, r.target);
    },
  };
}
