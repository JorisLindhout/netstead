import { healthText } from '../content/en/healthText';
import { hudText } from '../content/en/hudText';
import { el } from './components';
import { toolInfo, type ToolId, GROUPS, ADVANCED } from './tools';
export { toolInfo, type ToolId } from './tools';
import { lesson } from './guide';
import { copy } from '../copy';
import { BUILDINGS, type BuildingKind, TUNING } from '../defs';
import { icon } from './icons';
import {
  campaignReady,
  objectives,
  serviceObjectives,
  tutorialDone,
  urgentObjective,
  type Objective,
} from './objectives';
import { diagnostics, type Target } from './diagnostics';
import type { Meters, World } from '../sim/world';

const METER_KEYS: (keyof Omit<Meters, 'uptime'>)[] = ['joy', 'power', 'flow', 'capacity'];

export interface HudCallbacks {
  findSite(id: number): void;
  selectTool(id: ToolId): void;
  cycleSpeed(): void;
  action(name: string): void;
}

// The detailed staffing hint is reserved for a settlement with all three production chains.
function hasStaffingContext(w: World) {
  if (!w.segments.size || w.lost || w.riotAge > 0) return false;
  const built = new Set(Array.from(w.buildings.values(), (b) => b.kind));
  return built.has('powerStation') && built.has('workshop') && built.has('streamer');
}

export class Hud {
  private fittingsLabel: HTMLElement;
  private healthWarn: HTMLButtonElement;
  private hint = el('div', 'hint');
  private goalDock = el('button', 'goal-dock');
  private goalBadge = el('span', 'goal-badge hidden', '0');
  private goalPanel = el('div', 'goal-panel');
  private goal = el('button', 'goal');
  private guide = el('div', 'guide hidden');
  private lessonTitle = el('strong', 'lesson-title');
  private chapter = el('button', 'chapter');
  private why = el('div', 'lesson-why');
  private status = el('div', 'lesson-status');
  private advance = el('button', 'lesson-action');
  private locate = el('button', 'lesson-locate', hudText.findSite);
  private goals: Objective[] = [];
  private goalList = el('div', 'goal-list');
  private goalText = el('span', 'goal-text');
  private goalTip = el('span', 'goal-tip');
  private goalAction = el('span', 'goal-action');
  private delivery = el('button', 'delivery');
  private expanded = false;
  private peeking = false;
  private canDock = false;
  private unread = 0;
  private lastSeenKey = '';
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
  private speed = 1;
  private reliefReady = true;

  constructor(
    root: HTMLElement,
    private cb: HudCallbacks,
  ) {
    const top = el('div', 'hud-top');

    // Warning-only Health chip; full meters live in the Island report.
    this.healthWarn = el('button', 'chip chip-btn health-warn-chip hidden');
    this.healthWarn.type = 'button';
    this.healthWarn.append(icon('pulse', 18), el('span', '', hudText.joyLow));
    this.healthWarn.title = hudText.healthAlert;
    this.healthWarn.addEventListener('click', () => this.cb.action('openHealth'));

    this.fittingsLabel = el('span', 'hw-label', copy.hud.hardwareCount(0));
    const hardware = el('span', 'chip hardware');
    hardware.title = copy.hud.hardwareTitle;
    hardware.append(icon('soft', 18), el('span', 'chip-label', hudText.hardware), this.fittingsLabel);

    top.append(hardware, this.healthWarn);
    const detail = el('span', 'goal-detail');
    detail.append(this.goalText, this.goalTip);
    this.goal.append(icon('flag'), detail, this.goalAction);
    this.goal.addEventListener('click', () => {
      if (this.hint.classList.contains('urgent') && this.reliefReady) this.cb.action('recover');
      else if (
        !this.world?.project &&
        this.current?.tool &&
        this.current.tool !== this.tool &&
        !this.journeyHeadline(this.current)
      )
        this.chooseGoal(this.current);
      else this.expandGoals(!this.expanded);
    });
    this.goalDock.type = 'button';
    this.goalDock.setAttribute('aria-label', hudText.objectives);
    this.goalDock.title = hudText.objectives;
    this.goalDock.append(icon('flag', 18), this.goalBadge);
    this.goalDock.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.expanded) this.expandGoals(false);
      this.setPeek(!this.peeking);
    });
    const toggle = el('button', 'goal-toggle');
    toggle.type = 'button';
    toggle.append(icon('down', 16));
    toggle.setAttribute('aria-label', hudText.showObjectives);
    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      this.expandGoals(!this.expanded);
    });
    const skip = el('button', 'lesson-skip', hudText.skipGuide);
    const lessonTop = el('div', 'lesson-row');
    const actions = el('div', 'lesson-row');
    this.chapter.setAttribute('aria-expanded', 'true');
    this.chapter.title = hudText.hideOrShowLesson;
    this.chapter.onclick = () => {
      const folded = this.guide.classList.toggle('folded');
      this.chapter.setAttribute('aria-expanded', String(!folded));
    };
    lessonTop.append(this.chapter, skip);
    actions.append(this.locate, this.advance);
    this.guide.append(lessonTop, this.lessonTitle, this.why, this.status, actions);
    skip.onclick = () => {
      if (!this.world) return;
      this.world.living.guideStep = -1;
      this.setHint(false);
    };
    this.locate.onclick = () => {
      const page = this.world && lesson(this.world, this.goals, this.tool);
      if (page?.target !== undefined) this.cb.findSite(page.target);
    };
    this.advance.onclick = () => {
      const w = this.world;
      if (!w) return;
      const page = lesson(w, this.goals, this.tool);
      if (!page) return;
      if (page.goal.done) {
        w.living.guideStep = page.index + 1;
        this.cb.selectTool('look');
        this.closeTray();
      } else if (page.goal.tool) this.chooseGoal(page.goal);
      this.setHint(false);
    };
    this.goalPanel.append(this.guide, this.goal, toggle);
    this.hint.append(this.goalDock, this.goalPanel, this.goalList);
    document.addEventListener('pointerdown', (e) => {
      if (this.hint.contains(e.target as Node)) return;
      this.expandGoals(false);
      if (this.canDock) this.setPeek(false);
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.expandGoals(false);
        if (this.canDock) this.setPeek(false);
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

  finishGuideOrder() {
    const w = this.world;
    if (!w || this.guide.classList.contains('hidden')) return;
    const index = w.living.guideStep;
    if (index === undefined || this.goals[index]?.tool !== this.tool || this.goals[index].done) return;
    const next = objectives(w)[index];
    if (next.done || next.tool !== this.tool) {
      this.guide.classList.remove('folded');
      this.chapter.setAttribute('aria-expanded', 'true');
      this.cb.selectTool('look');
      this.closeTray();
      this.setHint(false);
    }
  }

  closeTray() {
    this.openGroup = null;
    this.renderGroups();
    this.renderTools();
  }

  setMeters(m: Meters, hardware: number) {
    const w = this.world;
    this.reliefReady = !w || w.recoveryCooldown <= 0;
    this.delivery.disabled = !this.reliefReady;
    this.delivery.textContent = this.reliefReady
      ? healthText.requestEmergencySupplies
      : healthText.cooldown(Math.ceil(w!.recoveryCooldown));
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
    const retry = el('button', 'end-retry', copy.end.retry);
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
    this.earned = new Set(
      serviceObjectives(world)
        .filter((g) => g.done)
        .map((g) => g.id),
    );
    this.goalsKey = '';
    this.endShown = false;
    this.celebrated = false;
    this.unread = 0;
    this.lastSeenKey = '';
    this.canDock = false;
    this.setPeek(false);
    this.expandGoals(false);
    this.endEl.classList.add('hidden');
  }

  private expandGoals(open: boolean) {
    this.expanded = open;
    this.hint.classList.toggle('open', open);
    this.hint.querySelector('.goal-toggle')?.setAttribute('aria-expanded', String(open));
    if (open) {
      // Fully expanded stays open until the caret / outside / Esc collapses it.
      this.setPeek(true);
      this.markSeen();
      this.goalList.querySelector('.next-goal')?.scrollIntoView({ block: 'nearest' });
    }
  }

  private setPeek(on: boolean) {
    if (!on && this.expanded) this.expandGoals(false);
    this.peeking = on;
    this.hint.classList.toggle('peek', on);
    if (on) this.markSeen();
    this.syncDock();
  }

  private markSeen() {
    this.unread = 0;
    this.lastSeenKey = `${this.goalText.textContent}\0${this.goalTip.textContent}`;
    this.syncBadge();
  }

  private noteUnread(key: string) {
    if (!this.canDock || this.peeking || this.expanded) {
      this.lastSeenKey = key;
      return;
    }
    if (this.lastSeenKey && this.lastSeenKey !== key) this.unread += 1;
    this.lastSeenKey = key;
    this.syncBadge();
  }

  private syncBadge() {
    const n = this.unread;
    this.goalBadge.textContent = n > 9 ? '9+' : String(n);
    this.goalBadge.classList.toggle('hidden', n <= 0);
    this.goalDock.classList.toggle('has-badge', n > 0);
  }

  private syncDock() {
    const docked = this.canDock && !this.peeking && !this.expanded;
    this.hint.classList.toggle('docked', this.canDock);
    this.hint.classList.toggle('collapsed', docked);
    this.goalDock.setAttribute('aria-expanded', String(this.peeking || this.expanded));
  }

  private chooseGoal(goal: Objective) {
    this.expandGoals(false);
    if (this.canDock) this.setPeek(false);
    if (goal.tool) this.cb.selectTool(goal.tool);
  }

  /** Once the home chain is running, the card headlines the place — not the next checklist item. */
  private journeyHeadline(goal: Objective | undefined): boolean {
    if (!goal) return false;
    return goal.id === 'secondIsland' || goal.id === 'allIslands' || goal.id === 'health';
  }

  setHint(showStaffing = true) {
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
      const goals = (this.goals = objectives(w));
      const sideGoals = serviceObjectives(w);
      const unlocked = sideGoals.filter((g) => g.done && !this.earned.has(g.id));
      if (unlocked.length && !w.lost && !w.riotAge) {
        this.toast('★ ' + unlocked.map((g) => g.tip).join(' · '));
        if (this.canDock && !this.peeking && !this.expanded) {
          this.unread += unlocked.length;
          this.syncBadge();
        }
      }
      this.earned = new Set(sideGoals.filter((g) => g.done).map((g) => g.id));
      this.current = goals.find((o) => !o.done);
      this.goalList.replaceChildren();
      for (const [i, o] of [...goals, ...sideGoals].entries()) {
        if (i === goals.length) {
          const header = el('strong', 'goal-section', hudText.serviceMilestones(earned.length, sideGoals.length));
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
      this.toast(hudText.everyIslandIsOnline);
    }
    this.hint.classList.toggle('complete', !next && !urgent && this.tool === 'look');
    let label = next?.label ?? hudText.archipelagoComplete;
    let tip = next?.tip ?? hudText.completionStats(reached, w.meters.uptime);
    if (next && !next.tool && reached === w.lands.length) {
      const lowest = METER_KEYS.reduce((a, b) => (w.meters[a] < w.meters[b] ? a : b));
      tip = {
        joy: hudText.joyTip,
        power: hudText.powerTip,
        flow: hudText.congestionTip,
        capacity: hudText.staffingTip,
      }[lowest];
    }
    if (this.tool === 'look' && next && w.stats.jobs > w.stats.neighbors && !progress) {
      tip = showStaffing && hasStaffingContext(w) ? copy.hint.emptyJobs : hudText.crewTip;
    }
    // Surface service issues while the player is exploring a mature network.
    if (this.tool === 'look' && !progress && !urgent && this.journeyHeadline(next)) {
      const l = w.living;
      if (l.faults.size) {
        label = l.faults.size === 1 ? hudText.oneDamagedLink : hudText.damagedLinks(l.faults.size);
        tip = hudText.repairTip;
      } else if (l.online < l.population) {
        label = hudText.residentsOffline(l.population - l.online);
        tip = hudText.weakServiceTip;
      } else if (reached < w.lands.length) {
        label = reached > 1 ? hudText.ofIslandsOnline(reached, w.lands.length) : hudText.readyForACrossing;
        tip = reached > 1 ? next!.tip : copy.hint.humming;
      }
    }
    if (progress) {
      const landing = w.tile(progress.to)?.land;
      label = hudText.seaCableTo(w.lands[landing ?? -1]?.name ?? hudText.newIsland);
      tip = hudText.crossingProgress(
        progress.copper,
        progress.copperNeed ?? TUNING.spanCopper,
        progress.hardware,
        progress.hardwareNeed ?? TUNING.spanHardware,
        Math.round(progress.progress * 100),
      );
    } else if (this.tool !== 'look') {
      label = toolInfo(this.tool).label;
      if (this.tool in BUILDINGS) tip = BUILDINGS[this.tool as BuildingKind].blurb + hudText.placementTip;
      else if (this.tool === 'path') tip = next?.tool === 'path' ? next.tip : copy.toast.dragLink;
      else if (this.tool === 'span') tip = copy.toast.dragSpan;
      else if (this.tool === 'clear') tip = hudText.clearTip;
      else tip = hudText.splitTip;
    }
    this.hint.classList.toggle('urgent', !!urgent);
    if (urgent) {
      label = urgent.label;
      tip = this.reliefReady ? hudText.tapForEmergencySupplies : hudText.supplyStreams(this.delivery.textContent);
    }
    const action =
      urgent && this.reliefReady
        ? hudText.relief
        : !progress && next?.tool && next.tool !== this.tool && !this.journeyHeadline(next)
          ? toolInfo(next.tool).label
          : '';
    // Compact the objective once the campaign is about islands and service.
    this.hint.classList.toggle('compact', !urgent && !progress && this.tool === 'look' && this.journeyHeadline(next));
    if (this.goalAction.textContent !== action) this.goalAction.textContent = action;
    if (this.goalText.textContent !== label) this.goalText.textContent = label;
    if (this.goalTip.textContent !== tip) this.goalTip.textContent = tip;

    // After the home chain, collapse to a chip unless something urgent needs the bar.
    const page = !urgent && !progress && !w.lost ? lesson(w, this.goals, this.tool) : undefined;
    this.guide.classList.toggle('hidden', !page);
    this.goal.classList.toggle('hidden', !!page);
    this.hint.classList.toggle('guided', !!page);
    if (page) {
      this.hint.classList.remove('compact', 'complete');
      this.chapter.textContent = page.index + 1 + ' / ' + page.total + ' · ' + page.chapter;
      this.lessonTitle.textContent = page.title;
      this.why.textContent = page.description;
      this.status.textContent = page.status;
      this.advance.textContent = page.action;
      this.advance.classList.toggle('hidden', !page.action);
      this.locate.classList.toggle('hidden', page.target === undefined);
      this.locate.textContent = page.index === 0 ? hudText.findHub : hudText.findSite;
    }
    const dock = !page && tutorialDone(w) && !urgent;
    if (dock !== this.canDock) {
      this.canDock = dock;
      if (!dock) {
        this.peeking = false;
        this.hint.classList.remove('peek');
      } else if (!this.peeking && !this.expanded) {
        this.lastSeenKey = `${label}\0${tip}`;
        this.unread = 0;
      }
      this.syncDock();
    } else {
      this.syncDock();
    }
    this.noteUnread(`${label}\0${tip}`);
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
