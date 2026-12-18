import type { Incident } from './sim/events';
import { controlsText } from './content/en/controlsText';
import './controls.css';
import type { ClientKind } from './sim/living';
import type { Renderer } from './render/renderer';
import type { World } from './sim/world';
import { islandReport } from './ui/islandReport';
import { settings } from './ui/settings';
import { toWorld } from './hex';
import { Soundscape } from './audio';
import { dockIcons as icons } from './ui/icons';
import { layers, layerNames } from './content/en/layers';
import { el, button, iconButton, showDialog, tooltip, control, dialogSurface } from './ui/components';
import { serviceChip, type ReportTab } from './ui/networkReport';
import { islandMap } from './ui/islandMap';

const dockOrder = [
  { id: 'pause', label: controlsText.pauseSpace, path: icons.pause },
  { id: 'layers', label: controlsText.networkLayers, path: icons.layers },
  { id: 'map', label: controlsText.islandMap, path: icons.map },
  { id: 'clear', label: controlsText.clearTool, path: icons.clear },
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
    toggleClear: () => void;
  },
) {
  const audio = new Soundscape();
  const dock = el('nav', 'dock');
  dock.ariaLabel = controlsText.settlementControls;
  const panel = dialogSurface();
  document.body.append(dock, panel);
  dock.innerHTML = dockOrder.map(({ id, label, path }) => iconButton(id, label, path)).join('');
  const top = document.querySelector<HTMLElement>('.hud-top')!;
  const menuBtn = control('chip chip-btn menu-chip', undefined, { dialog: true, label: controlsText.menu });
  menuBtn.dataset.id = 'menu';
  tooltip(menuBtn, controlsText.menu);

  menuBtn.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons.menu}"/><circle cx="12" cy="12" r="3"/></svg>`;
  top.append(menuBtn);

  let paused = false;
  const { menu, select } = settings(w, r, audio, callbacks, show);
  const pause = dock.querySelector<HTMLButtonElement>('[data-id=pause]')!;
  function toggle() {
    paused = !paused;
    pause.classList.toggle('active', paused);
    pause.title = paused ? controlsText.resumeSpace : dockOrder[0].label;
    pause.ariaLabel = pause.title;
    pause.querySelector('path')!.setAttribute('d', paused ? icons.play : icons.pause);
  }
  function show(title: string, body: string) {
    showDialog(panel, title, body, controlsText.close);
  }
  const { report, measure, sample } = islandReport(w, show, () => !paused && !panel.open);
  const updateServiceChip = serviceChip(top, w, report);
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
    if (id === 'clear') return callbacks.toggleClear();
    if (id === 'menu') return menu();
    if (select(id)) return;
    if (id === 'recover') {
      callbacks.recover();
      return refreshReport('report', '[data-id="recover"]');
    }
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
    setClearActive(active: boolean) {
      const btn = dock.querySelector<HTMLButtonElement>('[data-id=clear]');
      if (!btn) return;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    },
    onIncident(event: Incident) {
      updateServiceChip();
      // A queued incident may arrive while the user opens the report.
      if (panel.open && panel.querySelector('[data-id="tab-repairs"][aria-pressed="true"]')) {
        const target = panel.querySelector<HTMLButtonElement>('button:focus')?.dataset.id;
        const affected = event.kind === 'linkDamaged' ? 'link:' + event.segment : 'weather';
        refreshReport('repairs', '[data-id="' + (target ?? affected) + '"]');
      }
    },
    measure,
    get paused() {
      return paused || panel.open;
    },
    update() {
      dock.hidden = w.lost;
      menuBtn.hidden = w.lost;
      updateServiceChip();
      sample();
      audio.update(w, r.target);
    },
  };
}
