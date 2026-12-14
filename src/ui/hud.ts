import { copy } from '../copy';
import { BUILDINGS, type BuildingKind, type Family, TUNING } from '../defs';
import { PALETTE, css } from '../palette';
import { icon } from './icons';
import { campaignReady, objectives, serviceObjectives, urgentObjective, type Objective } from './objectives';
import { diagnostics, type Target } from './diagnostics';
import type { Meters, World } from '../sim/world';

export type ToolId = 'look' | 'path' | 'junction' | 'clear' | 'span' | BuildingKind;

const TRAY_LABEL: Partial<Record<BuildingKind, string>> = {
  depot: 'Depot',
};

export function toolInfo(id: ToolId): { label: string; cost?: number } {
  if (id in copy.tools) return { label: copy.tools[id as keyof typeof copy.tools] };
  const def = BUILDINGS[id as BuildingKind];
  return { label: TRAY_LABEL[id as BuildingKind] ?? def.name, cost: def.cost };
}

const GROUPS: { id: keyof typeof copy.groups; label: string; family: Family; tools: ToolId[] }[] = [
  { id: 'ways', label: copy.groups.ways, family: 'network', tools: ['path', 'junction', 'cache', 'depot', 'clear'] },
  { id: 'power', label: copy.groups.power, family: 'power', tools: ['solarPanel', 'batteryWorks', 'powerStation'] },
  { id: 'soft', label: copy.groups.soft, family: 'hardware', tools: ['sifter', 'glassworks', 'workshop'] },
  {
    id: 'neighbors',
    label: copy.groups.neighbors,
    family: 'users',
    tools: ['recorder', 'editor', 'streamer', 'hotspot'],
  },
  { id: 'span', label: copy.groups.span, family: 'cable', tools: ['diver', 'cableYard', 'span'] },
];

const ADVANCED: Partial<Record<Family, ToolId[]>> = {
  network: ['lab'],
  power: ['cooler'],
  hardware: ['fiberworks', 'recycler'],
  users: ['datacenter'],
  cable: ['satellite'],
};

const METERS: { key: keyof Omit<Meters, 'uptime'>; label: string; color: number }[] = [
  { key: 'joy', label: copy.meters.joy, color: 0x4f9972 },
  { key: 'power', label: copy.meters.power, color: 0xdfa52a },
  { key: 'flow', label: copy.meters.flow, color: PALETTE.clay },
  { key: 'capacity', label: copy.meters.capacity, color: PALETTE.leaf },
];

export interface HudCallbacks {
  selectTool(id: ToolId): void;
  cycleSpeed(): void;
  action(name: string): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export class Hud {
  private meterFills = new Map<string, HTMLElement>();
  private meterBoxes = new Map<string, HTMLElement>();
  private meterDots = new Map<string, HTMLElement>();
  private uptime: HTMLElement;
  private fittingsLabel: HTMLElement;
  private speedBtn: HTMLButtonElement;
  private uptimeValue: HTMLElement;
  private uptimePill: HTMLButtonElement;
  private hint = el('div', 'hint');
  private goal = el('button', 'goal');
  private goalList = el('div', 'goal-list');
  private goalText = el('span', 'goal-text');
  private goalTip = el('span', 'goal-tip');
  private goalAction = el('span', 'goal-action');
  private delivery = el('button', 'delivery');
  private meterTip = el('span', 'meter-tip');
  private expanded = false;
  private world?: World;
  private goalsKey = '';
  private current?: Objective;
  private late = false;
  private celebrated = false;
  private earned = new Set<string>();
  private endEl: HTMLElement;
  private endShown = false;
  private toastEl: HTMLElement;
  private toastTimer = 0;
  private inspect: HTMLElement;
  private groupRow: HTMLElement;
  private toolRow: HTMLElement;
  private openGroup: string | null = null;
  private tool: ToolId = 'look';
  private lastInspect = '';

  constructor(
    root: HTMLElement,
    private cb: HudCallbacks,
  ) {
    const top = el('div', 'hud-top');

    this.uptime = el('div', 'uptime');
    const pill = el('button', 'uptime-pill');
    this.uptimePill = pill;
    pill.setAttribute('aria-label', copy.hud.uptime);
    pill.setAttribute('aria-expanded', 'false');
    pill.addEventListener('click', () => {
      this.expandGoals(false);
      pill.setAttribute('aria-expanded', String(this.uptime.classList.toggle('open')));
    });
    this.uptimeValue = el('span', 'uptime-value', '100%');
    const dots = el('span', 'uptime-dots');
    for (const m of METERS) {
      const d = el('i', 'uptime-dot');
      d.style.setProperty('--c', css(m.color));
      d.title = m.label;
      dots.append(d);
      this.meterDots.set(m.key, d);
    }
    pill.append(icon('pulse'), el('span', 'chip-label', 'Settlement'), this.uptimeValue, dots);

    const panel = el('div', 'uptime-panel');
    const meters = el('div', 'meters');
    for (const m of METERS) {
      const box = el('div', 'meter');
      box.style.setProperty('--c', css(m.color));
      const label = el('span', 'meter-label', m.label);
      const bar = el('span', 'meter-bar');
      const fill = el('span', 'meter-fill');
      bar.append(fill);
      box.append(label, bar);
      meters.append(box);
      this.meterFills.set(m.key, fill);
      this.meterBoxes.set(m.key, box);
    }
    this.speedBtn = el('button', 'chip chip-btn speed-chip', '1×');
    this.speedBtn.addEventListener('click', () => this.cb.cycleSpeed());
    this.speedBtn.title = 'Change speed';
    this.delivery.addEventListener('click', () => this.cb.action('recover'));
    panel.append(meters, this.meterTip, this.delivery);
    this.uptime.append(pill, panel);

    this.fittingsLabel = el('span', 'hw-label', copy.hud.hardwareCount(0));
    const hardware = el('span', 'chip hardware');
    hardware.title = copy.hud.hardwareTitle;
    hardware.append(icon('soft', 18), el('span', 'chip-label', 'Hardware'), this.fittingsLabel);

    top.append(this.uptime, hardware, this.speedBtn);
    const detail = el('span', 'goal-detail');
    detail.append(this.goalText, this.goalTip);
    this.goal.append(icon('flag'), detail, this.goalAction);
    this.goal.addEventListener('click', () => {
      if (this.hint.classList.contains('urgent') && !this.delivery.disabled) this.cb.action('recover');
      else if (
        !this.world?.project &&
        this.current?.tool &&
        this.current.tool !== this.tool &&
        !this.journeyHeadline(this.current)
      )
        this.chooseGoal(this.current);
      else this.expandGoals(!this.expanded);
    });
    const toggle = el('button', 'goal-toggle');
    toggle.append(icon('down', 16));
    toggle.setAttribute('aria-label', 'Show objectives');
    toggle.addEventListener('click', () => this.expandGoals(!this.expanded));
    this.hint.append(this.goal, toggle, this.goalList);
    document.addEventListener('pointerdown', (e) => {
      if (!this.hint.contains(e.target as Node)) this.expandGoals(false);
      if (!this.uptime.contains(e.target as Node)) this.closeUptime();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.expandGoals(false);
        this.closeUptime();
      }
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || this.endShown || document.querySelector('dialog[open]'))
        return;
      if ((e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]')) return;
      if (/^[1-5]$/.test(e.key)) this.toggleGroup(GROUPS[Number(e.key) - 1].id);
    });
    this.toastEl = el('div', 'toast');

    this.toastEl.setAttribute('role', 'status');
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

    this.endEl = el('div', 'end hidden');
    this.endEl.setAttribute('role', 'dialog');
    this.endEl.setAttribute('aria-label', copy.end.title);

    root.append(top, this.hint, this.toastEl, bottom, this.endEl);
    this.renderGroups();
    this.renderTools();
  }

  private renderGroups() {
    this.groupRow.replaceChildren();
    for (const g of GROUPS) {
      const b = el('button', `group ${this.openGroup === g.id ? 'on' : ''}`);
      b.dataset.family = g.family;
      b.setAttribute('aria-expanded', String(this.openGroup === g.id));
      b.title = `${g.label} (${GROUPS.indexOf(g) + 1})`;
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
      const b = el('button', `tool ${this.tool === id ? 'on' : ''}`);
      b.setAttribute('aria-pressed', String(this.tool === id));
      b.title = id in BUILDINGS ? BUILDINGS[id as BuildingKind].blurb : info.label;
      b.append(icon(id, 22), el('span', 'tool-name', info.label));
      if (info.cost) b.append(el('span', 'tool-cost', `◆${info.cost}`));
      b.addEventListener('click', () => this.cb.selectTool(this.tool === id ? 'look' : id));
      this.toolRow.append(b);
    }
    const done = el('button', 'tool done', copy.hud.done);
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
    if (id !== 'look') {
      const g = GROUPS.find((x) => x.tools.includes(id) || ADVANCED[x.family]?.includes(id));
      if (g) this.openGroup = g.id;
    }
    this.renderGroups();
    this.renderTools();
  }

  closeTray() {
    this.openGroup = null;
    this.renderGroups();
    this.renderTools();
  }

  setMeters(m: Meters, hardware: number) {
    for (const def of METERS) {
      const v = m[def.key];
      this.meterBoxes.get(def.key)!.firstElementChild!.textContent = `${def.label}  ${Math.round(v * 100)}%`;
      this.meterFills.get(def.key)!.style.width = `${Math.round(v * 100)}%`;
      this.meterBoxes.get(def.key)!.classList.toggle('low', v < 0.4);
      const dot = this.meterDots.get(def.key)!;
      dot.style.opacity = `${0.28 + v * 0.72}`;
      dot.classList.toggle('low', v < 0.4);
    }
    const w = this.world;
    if (w) {
      const s = w.stats;
      this.meterTip.textContent = `Power ${Math.round(s.supply * 10) / 10} generated / ${s.demand} drawn · ${s.staffed}/${s.jobs} jobs filled · ${s.neighbors}/${s.capacity} crew bunks filled`;
      this.delivery.disabled = w.recoveryCooldown > 0;
      this.delivery.textContent = this.delivery.disabled
        ? `Supplies in ${Math.ceil(w.recoveryCooldown)}s`
        : 'Request emergency supplies';
    }
    this.uptimeValue.textContent = `${m.uptime}%`;
    this.uptimePill.setAttribute('aria-label', `Settlement Health ${m.uptime}%`);
    this.uptimePill.classList.toggle('riot', m.joy * 100 < TUNING.riotJoy);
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
    const retry = el('button', 'end-retry', copy.end.retry);
    retry.addEventListener('click', onRetry);
    card.append(retry);
    this.endEl.replaceChildren(card);
    retry.focus();
  }

  setSpeed(n: number) {
    this.speedBtn.textContent = n === 0.5 ? '½×' : `${n}×`;
    this.speedBtn.setAttribute('aria-label', `Change speed, currently ${n}×`);
  }

  setWorld(world: World) {
    this.world = world;
    this.earned = new Set(
      serviceObjectives(world)
        .filter((g) => g.done)
        .map((g) => g.tip),
    );
    this.goalsKey = '';
    this.endShown = false;
    this.celebrated = false;
    this.endEl.classList.add('hidden');
  }

  private closeUptime() {
    this.uptime.classList.remove('open');
    this.uptimePill.setAttribute('aria-expanded', 'false');
  }

  private expandGoals(open: boolean) {
    this.expanded = open;
    this.hint.classList.toggle('open', open);
    this.hint.querySelector('.goal-toggle')?.setAttribute('aria-expanded', String(open));
    if (open) {
      this.closeUptime();
      this.goalList.querySelector('.next-goal')?.scrollIntoView({ block: 'nearest' });
    }
  }

  private chooseGoal(goal: Objective) {
    this.expandGoals(false);
    if (goal.tool) this.cb.selectTool(goal.tool);
  }

  /** Once the home chain is running, the card headlines the place — not the next checklist item. */
  private journeyHeadline(goal: Objective | undefined): boolean {
    if (!goal) return false;
    return (
      goal.label.startsWith('Connect a second') ||
      goal.label.startsWith('Connect every') ||
      goal.label.startsWith('Reach 90%')
    );
  }

  setHint(text: string) {
    const w = this.world;
    if (!w) return;
    const reached = w.lands.filter((l) => l.reached).length;
    const late = reached > 1;
    if (late !== this.late) {
      this.late = late;
      this.renderTools();
    }
    const earned = Object.keys(w.living.achievements);
    const key = `${w.version}:${reached}:${campaignReady(w)}:${earned.join(',')}`;
    if (key !== this.goalsKey) {
      this.goalsKey = key;
      const goals = objectives(w);
      const sideGoals = serviceObjectives(w);
      const unlocked = sideGoals.filter((g) => g.done && !this.earned.has(g.tip));
      if (unlocked.length && !w.lost && !w.riotAge) this.toast('★ ' + unlocked.map((g) => g.tip).join(' · '));
      this.earned = new Set(sideGoals.filter((g) => g.done).map((g) => g.tip));
      this.current = goals.find((o) => !o.done);
      this.goalList.replaceChildren();
      for (const [i, o] of [...goals, ...sideGoals].entries()) {
        if (i === goals.length) {
          const header = el('strong', 'goal-section', `Service milestones · ${earned.length}/${sideGoals.length}`);
          this.goalList.append(header);
        }
        const entry = el('button', o === this.current ? 'next-goal' : '');
        entry.disabled = o.done || !o.tool;
        entry.title = o.tip;
        entry.append(o.done ? icon('check', 16) : el('span', '', i >= goals.length ? '☆' : String(i + 1)), o.label);
        if (!entry.disabled) entry.append(icon('next', 14));
        entry.addEventListener('click', () => this.chooseGoal(o));
        this.goalList.append(entry);
      }
    }
    const urgent = urgentObjective(w);
    const next = this.current;
    const progress = w.project;
    if (!next && !this.celebrated) {
      this.celebrated = true;
      this.toast(`★ Every island is online!`);
    }
    this.hint.classList.toggle('complete', !next && !urgent && this.tool === 'look');
    let label = next?.label ?? '★ Archipelago complete';
    let tip = next?.tip ?? `All ${reached} islands online · ${w.meters.uptime}% settlement Health`;
    if (next && !next.tool && reached === w.lands.length) {
      const lowest = METERS.reduce((a, b) => (w.meters[a.key] < w.meters[b.key] ? a : b));
      tip = {
        joy: 'Deliver Streams to homes and workplaces.',
        power: 'Match generation to demand. Check the Power layer.',
        flow: 'Split busy Links and remove unused routes.',
        capacity: 'Match crew bunks to jobs. Check the island report.',
      }[lowest.key];
    }
    if (this.tool === 'look' && next && w.stats.jobs > w.stats.neighbors && !progress) {
      tip = text === copy.hint.emptyJobs ? text : 'Need more crew? Link another Crew House.';
    }
    // Surface service issues while the player is exploring a mature network.
    if (this.tool === 'look' && !progress && !urgent && this.journeyHeadline(next)) {
      const l = w.living;
      if (l.faults.size) {
        label = l.faults.size === 1 ? 'One damaged Link' : `${l.faults.size} damaged Links`;
        tip = 'Open Incidents to prioritize repairs.';
      } else if (l.online < l.population) {
        label = `${l.population - l.online} residents offline`;
        tip = 'Check Clients for weak connections and add another route.';
      } else if (reached < w.lands.length) {
        label = reached > 1 ? `${reached} of ${w.lands.length} islands online` : 'Ready for a crossing';
        tip = reached > 1 ? next!.tip : copy.hint.humming;
      }
    }
    if (progress) {
      const landing = w.tile(progress.to)?.land;
      label = `Sea Cable to ${w.lands[landing ?? -1]?.name ?? 'new island'}`;
      tip = `Copper ${progress.copper}/${progress.copperNeed ?? TUNING.spanCopper} · Hardware ${progress.hardware}/${progress.hardwareNeed ?? TUNING.spanHardware} · ${Math.round(progress.progress * 100)}%`;
    } else if (this.tool !== 'look') {
      label = toolInfo(this.tool).label;
      if (this.tool in BUILDINGS) tip = BUILDINGS[this.tool as BuildingKind].blurb + ' Tap a highlighted tile.';
      else if (this.tool === 'path') tip = next?.tool === 'path' ? next.tip : copy.toast.dragLink;
      else if (this.tool === 'span') tip = copy.toast.dragSpan;
      else if (this.tool === 'clear') tip = 'Tap a building, Node or Link to remove it.';
      else tip = 'Tap a Link to split it or open ground to place a Node.';
    }
    this.hint.classList.toggle('urgent', !!urgent);
    if (urgent) {
      label = urgent.label;
      tip = this.delivery.disabled ? `Supply Streams. ${this.delivery.textContent}.` : 'Tap for emergency supplies.';
    }
    const action =
      urgent && !this.delivery.disabled
        ? 'Relief'
        : !progress && next?.tool && next.tool !== this.tool && !this.journeyHeadline(next)
          ? toolInfo(next.tool).label
          : '';
    if (this.goalAction.textContent !== action) this.goalAction.textContent = action;
    if (this.goalText.textContent !== label) this.goalText.textContent = label;
    if (this.goalTip.textContent !== tip) this.goalTip.textContent = tip;
  }

  toast(text: string) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('show'), 2600);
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
