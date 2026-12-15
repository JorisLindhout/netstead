import { ObjectivePresenter } from './objectivePresenter';
import { hudText } from '../content/en/hudText';
import { el, statusChip, resourceCounter, control, toastSurface, endOverlay } from './components';
import { toolInfo, type ToolId, GROUPS, ADVANCED } from './tools';
export { type ToolId } from './tools';

import { copy } from '../copy';
import { BUILDINGS, type BuildingKind, TUNING } from '../defs';
import { icon } from './icons';
import { diagnostics, type Target } from './diagnostics';
import type { Meters, World } from '../sim/world';

interface HudCallbacks {
  findSite(id: number): void;
  selectTool(id: ToolId): void;
  cycleSpeed(): void;
  action(name: string): void;
}

export class Hud {
  private fittingsLabel: HTMLElement;
  private healthWarn: HTMLButtonElement;
  private objectives: ObjectivePresenter;
  private world?: World;
  private late = false;
  private endEl: HTMLElement;
  private endShown = false;
  private toastEl: HTMLElement;
  private toastTimer = 0;
  private toastQueue: { text: string; ms: number }[] = [];
  private toastShowing = false;
  private inspect: HTMLElement;
  private groupRow: HTMLElement;
  private toolRow: HTMLElement;
  private openGroup: string | null = null;
  private tool: ToolId = 'look';
  private lastInspect = '';
  private speed = 1;

  constructor(
    root: HTMLElement,
    private cb: HudCallbacks,
  ) {
    const top = el('div', 'hud-top');

    // Warning-only Health chip; full meters live in the Island report.
    this.healthWarn = statusChip('health-warn-chip hidden', 'pulse', hudText.joyLow, hudText.healthAlert);
    this.healthWarn.addEventListener('click', () => this.cb.action('openHealth'));

    this.fittingsLabel = el('span', 'hw-label', copy.hud.hardwareCount(0));
    const hardware = resourceCounter('hardware', 'soft', hudText.hardware, copy.hud.hardwareTitle, this.fittingsLabel);
    top.append(hardware, this.healthWarn);
    this.objectives = new ObjectivePresenter({
      findSite: (id) => this.cb.findSite(id),
      action: (name) => this.cb.action(name),
      selectTool: (id) => this.cb.selectTool(id),
      closeTray: () => this.closeTray(),
      toast: (text) => this.toast(text),
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.objectives.dismiss();
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || this.endShown || document.querySelector('dialog[open]'))
        return;
      if ((e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]')) return;
      if (/^[1-5]$/.test(e.key)) this.toggleGroup(GROUPS[Number(e.key) - 1].id);
    });
    this.toastEl = toastSurface();
    this.inspect = el('div', 'inspect hidden');
    this.inspect.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest('[data-action]') as HTMLElement | null;
      const action = t?.dataset.action;
      if (action?.startsWith('tool:')) this.cb.selectTool(action.slice(5) as ToolId);
      else if (action) this.cb.action(action);
    });

    const bottom = el('div', 'hud-bottom');
    this.groupRow = el('div', 'group-row');
    this.toolRow = el('div', 'tool-row hidden');
    bottom.append(this.inspect, this.toolRow, this.groupRow);

    this.endEl = endOverlay(copy.end.title);

    root.append(top, this.objectives.hint, this.toastEl, bottom, this.endEl);
    this.renderGroups();
    this.renderTools();
  }

  private renderGroups() {
    this.groupRow.replaceChildren();
    for (const g of GROUPS) {
      const b = control(`group ${this.openGroup === g.id ? 'on' : ''}`, undefined, {
        expanded: this.openGroup === g.id,
        title: `${g.label} (${GROUPS.indexOf(g) + 1})`,
      });
      b.dataset.family = g.family;

      const mark = el('span', 'group-mark');
      mark.append(icon(g.id, 19));
      b.append(mark, document.createTextNode(g.label));
      b.addEventListener('click', () => this.toggleGroup(g.id));
      this.groupRow.append(b);
    }
  }

  private toggleGroup(id: string) {
    if (this.openGroup === id) {
      this.openGroup = null;
      this.cb.selectTool('look');
      this.renderGroups();
      this.renderTools();
      return;
    }
    this.openGroup = id;
    const g = GROUPS.find((x) => x.id === id)!;
    if (![...g.tools, ...(ADVANCED[g.family] ?? [])].includes(this.tool)) this.cb.selectTool('look');
    this.renderGroups();
    this.renderTools();
  }

  private renderTools() {
    this.toolRow.replaceChildren();
    const g = GROUPS.find((x) => x.id === this.openGroup);
    if (!g) {
      this.toolRow.classList.add('hidden');
      return;
    }
    this.toolRow.classList.remove('hidden');
    this.toolRow.dataset.family = g.family;
    const advanced = ADVANCED[g.family] ?? [];
    for (const id of this.late ? [...g.tools, ...advanced] : g.tools) {
      const info = toolInfo(id);
      const b = control(`tool ${this.tool === id ? 'on' : ''}`, undefined, {
        pressed: this.tool === id,
        title: id in BUILDINGS ? BUILDINGS[id as BuildingKind].blurb : info.label,
      });
      b.append(icon(id, 22), el('span', 'tool-name', info.label));
      if (info.cost) b.append(el('span', 'tool-cost', `◆${info.cost}`));
      b.addEventListener('click', () => this.cb.selectTool(this.tool === id ? 'look' : id));
      this.toolRow.append(b);
    }
    const done = control('tool done', copy.hud.done);
    done.addEventListener('click', () => {
      this.openGroup = null;
      this.cb.selectTool('look');
      this.renderGroups();
      this.renderTools();
    });
    this.toolRow.append(done);
  }

  setTool(id: ToolId) {
    this.tool = id;
    this.objectives.tool = id;
    if (id !== 'look') {
      const g = GROUPS.find((x) => x.tools.includes(id) || ADVANCED[x.family]?.includes(id));
      if (g) this.openGroup = g.id;
    }
    this.renderGroups();
    this.renderTools();
  }

  finishGuideOrder() {
    this.objectives.finishGuideOrder();
  }
  closeTray() {
    this.openGroup = null;
    this.renderGroups();
    this.renderTools();
  }

  setMeters(m: Meters, hardware: number) {
    this.objectives.updateRelief();
    const warn = m.joy * 100 < TUNING.riotJoy;
    this.healthWarn.classList.toggle('hidden', !warn);
    this.healthWarn.classList.toggle('riot', warn);
    this.healthWarn.replaceChildren(icon('pulse', 18), el('span', '', hudText.joyRisk(m.uptime)));
    this.fittingsLabel.textContent = copy.hud.hardwareCount(hardware);
  }

  showRiot(onRetry: () => void) {
    if (this.endShown) return;
    this.endShown = true;
    this.endEl.classList.remove('hidden');
    const card = el('div', 'end-card');
    card.append(
      el('p', 'end-kicker', copy.end.kicker),
      el('h2', 'end-title', copy.end.title),
      el('p', 'end-blurb', copy.end.blurb),
    );
    const retry = control('end-retry', copy.end.retry);
    retry.addEventListener('click', onRetry);
    card.append(retry);
    this.endEl.replaceChildren(card);
    retry.focus();
  }

  setSpeed(n: number) {
    this.speed = n;
  }

  speedLabel() {
    return this.speed === 0.5 ? '½×' : `${this.speed}×`;
  }

  setWorld(world: World) {
    this.world = world;
    this.objectives.setWorld(world);
    this.endShown = false;
    this.endEl.classList.add('hidden');
  }
  setHint(showStaffing = true) {
    if (!this.world) return;
    const reached = this.world.lands.filter((l) => l.reached).length;
    if (this.late !== reached > 1) {
      this.late = reached > 1;
      this.renderTools();
    }
    this.objectives.setHint(showStaffing, reached);
  }
  toast(text: string, ms = 3600) {
    this.toastQueue.push({ text, ms });
    if (this.toastQueue.length > 4) this.toastQueue.splice(0, this.toastQueue.length - 4);
    this.pumpToast();
  }

  private pumpToast() {
    if (this.toastShowing) return;
    const next = this.toastQueue.shift();
    if (!next) return;
    this.toastShowing = true;
    this.toastEl.textContent = next.text;
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('show');
      this.toastTimer = window.setTimeout(() => {
        this.toastShowing = false;
        this.pumpToast();
      }, 280);
    }, next.ms);
  }

  showInspect(html: string | null, selection?: Target | null) {
    if (html === null) {
      this.inspect.classList.add('hidden');
      this.lastInspect = '';
      return;
    }
    this.inspect.classList.remove('hidden');
    if (this.world && selection) {
      const details = diagnostics(this.world, selection);
      if (details) html += `<div class="diagnostics">${details}</div>`;
    }
    if (html !== this.lastInspect) {
      const focused = this.inspect.contains(document.activeElement)
        ? (document.activeElement as HTMLElement).dataset.action
        : undefined;
      this.inspect.innerHTML = html;
      if (focused)
        this.inspect.querySelector<HTMLElement>(`[data-action="${focused}"]`)?.focus({ preventScroll: true });
      this.lastInspect = html;
    }
  }
}
