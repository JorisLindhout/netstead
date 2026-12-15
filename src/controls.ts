import { controlsText } from './content/en/controlsText';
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
import { dockIcons as icons } from './ui/icons';
import { layers, modes, layerNames } from './content/en/layers';
import { button } from './ui/components';
import { healthBlock } from './ui/health';
import { islandMap } from './ui/islandMap';

const dockOrder = [
  { id: 'pause', label: controlsText.pauseSpace, path: icons.pause },
  { id: 'layers', label: controlsText.networkLayers, path: icons.layers },
  { id: 'map', label: controlsText.islandMap, path: icons.map },
] as const;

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
  dock.ariaLabel = controlsText.settlementControls;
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
  menuBtn.title = controlsText.menu;
  menuBtn.setAttribute('aria-label', controlsText.menu);
  menuBtn.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons.menu}"/><circle cx="12" cy="12" r="3"/></svg>`;
  top.append(menuBtn);

  let paused = false,
    low = false;
  const pause = dock.querySelector<HTMLButtonElement>('[data-id=pause]')!;
  function toggle() {
    paused = !paused;
    pause.classList.toggle('active', paused);
    pause.title = paused ? controlsText.resumeSpace : dockOrder[0].label;
    pause.ariaLabel = pause.title;
    pause.querySelector('path')!.setAttribute('d', paused ? icons.play : icons.pause);
  }
  function show(title: string, body: string) {
    panel.innerHTML =
      `<header><h2>${title}</h2><button data-id="close" aria-label="${controlsText.close}">✕</button></header>` + body;
    panel.setAttribute('aria-label', title);
    if (!panel.open) panel.showModal();
    panel.scrollTop = 0;
  }
  function menu() {
    show(
      controlsText.island(w.seed),
      `
      <section class="menu-play">
        ${button('speed', controlsText.speed(callbacks.speedLabel()))}
        ${button('audio', audio.enabled ? controlsText.soundOn : controlsText.soundOff, audio.enabled)}
        ${button('quality', low ? controlsText.graphicsLow : controlsText.graphicsHigh)}
        ${button('report', controlsText.trendsConstruction, false, true)}
      </section>
      <section>${Object.entries(modes)
        .map(([id, label]) => button(id, label, id === w.mode))
        .join('')}
      <small>${w.mode === 'cozy' ? controlsText.cozyDescription : w.mode === 'standard' ? controlsText.standardDescription : controlsText.challengeDescription}</small></section>
      <section>${button('undo', controlsText.undo)}${button('redo', controlsText.redo)}${button('save', controlsText.saveNow)}
      <small>${controlsText.undoHint}</small></section>
      <section>${button('retry', controlsText.restartIsland)}${button('new', controlsText.newIsland)}${button('saved', controlsText.saves)}</section>
      <small>${controlsText.shortcuts}</small>`,
    );
  }
  let simMs = 0,
    renderMs = 0;
  const samples: { time: number; uptime: number; stock: number[]; produced: number[] }[] = [];
  const updateServiceChip = serviceChip(top, w, report);
  function report(tab: ReportTab = 'report') {
    const pages = { customers: clientReport, repairs: incidentReport, history: historyReport, awards: awardReport };
    if (tab !== 'report') return show(controlsText.networkReport, reportTabs(tab, w) + pages[tab](w));
    const queue = [...w.buildings.values()]
      .filter((b) => b.state === 'site' || b.state === 'upgrading')
      .sort((a, b) => Number(b.priority) - Number(a.priority));
    const first = samples[0];
    const rows = GOODS.map((g, i) => {
      const n = w.stock(g),
        delta = n - (first?.stock[i] ?? n);
      return `<section><span>${GOOD_NAMES[g]}<small>${controlsText.made(w.produced[g] - (first?.produced[i] ?? 0))}</small></span><b>${n} &nbsp; (${delta > 0 ? '+' : ''}${delta})</b></section>`;
    }).join('');
    show(
      controlsText.islandReport,
      reportTabs(tab, w) +
        healthBlock(w) +
        `<svg viewBox="0 0 304 58" width="100%"><path d="M2 28H302" stroke="#ded6c3" stroke-dasharray="4 4"/><polyline fill="none" stroke="#287368" stroke-linejoin="round" stroke-width="3" points="${samples.map((s, i) => [2 + (300 * i) / Math.max(1, samples.length - 1), 54 - s.uptime * 0.5].join(',')).join(' ')}"/></svg>
      <h3>${controlsText.construction(queue.length)}</h3>${queue.map((b) => `<section>${button('inspect' + b.id, BUILDINGS[b.kind].name)} ${b.got}/${b.need} ${button('priority' + b.id, b.priority ? controlsText.first : controlsText.prioritize, b.priority)}</section>`).join('')}
      <h3>${controlsText.stockTrend(Math.round(w.time - (first?.time ?? w.time)))}</h3>${rows}<small>${controlsText.frameTimes(simMs.toFixed(2), renderMs.toFixed(2))}</small>`,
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
        controlsText.savedIslands,
        seeds.length
          ? seeds.map((seed) => button('load' + seed, controlsText.island(seed), seed === w.seed, true)).join('')
          : `<p>${controlsText.emptySaves}</p>`,
      );
    }
    if (id.startsWith('load')) return callbacks.load(Number(id.slice(4)));
    if (id === 'map') return islandMap(w, r, panel, show, focus);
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
        controlsText.networkLayers,
        Object.entries(layers)
          .map(([k, v]) =>
            button(k, layerNames[k as keyof typeof layers] + `<small>` + v + `</small>`, r.overlay === k, true),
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
