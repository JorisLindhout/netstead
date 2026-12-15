import { healthText } from '../content/en/healthText';
import { hudText } from '../content/en/hudText';
import { lesson } from './guide';
import { copy } from '../copy';
import { BUILDINGS, type BuildingKind, TUNING } from '../defs';
import { el, objectiveCard } from './components';
import { icon } from './icons';
import { toolInfo, type ToolId } from './tools';
import type { World, Meters } from '../sim/world';
import {
  campaignReady,
  objectives,
  serviceObjectives,
  tutorialDone,
  urgentObjective,
  type Objective,
} from './objectives';
const METER_KEYS: (keyof Omit<Meters, 'uptime'>)[] = ['joy', 'power', 'flow', 'capacity'];

// The detailed staffing hint is reserved for a settlement with all three production chains.
function hasStaffingContext(w: World) {
  if (!w.segments.size || w.lost || w.riotAge > 0) return false;
  const built = new Set(Array.from(w.buildings.values(), (b) => b.kind));
  return built.has('powerStation') && built.has('workshop') && built.has('streamer');
}

export class ObjectivePresenter {
  tool: ToolId = 'look';
  private reliefReady = true;
  readonly hint = el('div', 'hint');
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
  private deliveryLabel = '';
  private expanded = false;
  private peeking = false;
  private canDock = false;
  private unread = 0;
  private lastSeenKey = '';
  private world?: World;
  private goalsKey = '';
  private current?: Objective;

  private celebrated = false;
  private earned = new Set<string>();

  constructor(
    private cb: {
      findSite(id: number): void;
      action(name: string): void;
      selectTool(id: ToolId): void;
      closeTray(): void;
      toast(text: string): void;
    },
  ) {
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
    this.goalList.id = 'hud-objectives';
    toggle.setAttribute('aria-controls', this.goalList.id);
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
        this.cb.closeTray();
      } else if (page.goal.tool) this.chooseGoal(page.goal);
      this.setHint(false);
    };
    this.goalPanel.append(this.guide, this.goal, toggle);
    this.hint.append(this.goalDock, this.goalPanel, this.goalList);
    document.addEventListener('pointerdown', (e) => {
      if (this.hint.contains(e.target as Node)) return;
      this.dismiss();
    });
  }
  dismiss() {
    this.expandGoals(false);
    if (this.canDock) this.setPeek(false);
  }
  updateRelief() {
    const w = this.world;
    this.reliefReady = !w || w.recoveryCooldown <= 0;
    this.deliveryLabel = this.reliefReady
      ? healthText.requestEmergencySupplies
      : healthText.cooldown(Math.ceil(w!.recoveryCooldown));
  }
  setWorld(world: World) {
    this.world = world;
    this.earned = new Set(
      serviceObjectives(world)
        .filter((g) => g.done)
        .map((g) => g.id),
    );
    this.goalsKey = '';

    this.celebrated = false;
    this.unread = 0;
    this.lastSeenKey = '';
    this.canDock = false;
    this.setPeek(false);
    this.expandGoals(false);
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
      this.cb.closeTray();
      this.setHint(false);
    }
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
    // noteUnread tracks the active ID even while the panel is open.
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
    this.goalPanel.inert = docked;
    this.goalDock.inert = !docked;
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

  setHint(showStaffing = true, online?: number) {
    const w = this.world;
    if (!w) return;
    const reached = online ?? w.lands.filter((l) => l.reached).length;
    const earned = Object.keys(w.living.achievements);
    const key = `${w.version}:${reached}:${campaignReady(w)}:${earned.join(',')}`;
    if (key !== this.goalsKey) {
      this.goalsKey = key;
      const goals = (this.goals = objectives(w));
      const sideGoals = serviceObjectives(w);
      const unlocked = sideGoals.filter((g) => g.done && !this.earned.has(g.id));
      if (unlocked.length && !w.lost && !w.riotAge) {
        this.cb.toast('★ ' + unlocked.map((g) => g.tip).join(' · '));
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
        const entry = objectiveCard(o, o === this.current, i >= goals.length ? '☆' : String(i + 1));
        entry.addEventListener('click', () => this.chooseGoal(o));
        this.goalList.append(entry);
      }
    }
    const urgent = urgentObjective(w);
    const next = this.current;
    const progress = w.project;
    if (!next && !this.celebrated) {
      this.celebrated = true;
      this.cb.toast(hudText.everyIslandIsOnline);
    }
    this.hint.classList.toggle('complete', !next && !urgent && this.tool === 'look');
    let headlineKey: string = next?.id ?? 'complete:' + reached + ':' + w.meters.uptime;
    let label = next?.label ?? hudText.archipelagoComplete;
    let tip = next?.tip ?? hudText.completionStats(reached, w.meters.uptime);
    if (next && !next.tool && reached === w.lands.length) {
      const lowest = METER_KEYS.reduce((a, b) => (w.meters[a] < w.meters[b] ? a : b));
      headlineKey += ':' + lowest;
      tip = {
        joy: hudText.joyTip,
        power: hudText.powerTip,
        flow: hudText.congestionTip,
        capacity: hudText.staffingTip,
      }[lowest];
    }
    if (this.tool === 'look' && next && w.stats.jobs > w.stats.neighbors && !progress) {
      const detailed = showStaffing && hasStaffingContext(w);
      headlineKey = next.id + ':staff:' + detailed;
      tip = detailed ? copy.hint.emptyJobs : hudText.crewTip;
    }
    // Surface service issues while the player is exploring a mature network.
    if (this.tool === 'look' && !progress && !urgent && this.journeyHeadline(next)) {
      const l = w.living;
      if (l.faults.size) {
        headlineKey = 'faults:' + l.faults.size;
        label = l.faults.size === 1 ? hudText.oneDamagedLink : hudText.damagedLinks(l.faults.size);
        tip = hudText.repairTip;
      } else if (l.online < l.population) {
        headlineKey = 'offline:' + (l.population - l.online);
        label = hudText.residentsOffline(l.population - l.online);
        tip = hudText.weakServiceTip;
      } else if (reached < w.lands.length) {
        headlineKey = 'reached:' + reached + ':' + (reached > 1 ? next!.id : '');
        label = reached > 1 ? hudText.ofIslandsOnline(reached, w.lands.length) : hudText.readyForACrossing;
        tip = reached > 1 ? next!.tip : copy.hint.humming;
      }
    }
    if (progress) {
      const landing = w.tile(progress.to)?.land;
      headlineKey =
        'cable:' +
        landing +
        ':' +
        progress.copper +
        ':' +
        progress.hardware +
        ':' +
        Math.round(progress.progress * 100);
      label = hudText.seaCableTo(w.lands[landing ?? -1]?.name ?? hudText.newIsland);
      tip = hudText.crossingProgress(
        progress.copper,
        progress.copperNeed ?? TUNING.spanCopper,
        progress.hardware,
        progress.hardwareNeed ?? TUNING.spanHardware,
        Math.round(progress.progress * 100),
      );
    } else if (this.tool !== 'look') {
      headlineKey = 'tool:' + this.tool + (this.tool === 'path' && next?.tool === 'path' ? next.id : '');
      label = toolInfo(this.tool).label;
      if (this.tool in BUILDINGS) tip = BUILDINGS[this.tool as BuildingKind].blurb + hudText.placementTip;
      else if (this.tool === 'path') tip = next?.tool === 'path' ? next.tip : copy.toast.dragLink;
      else if (this.tool === 'span') tip = copy.toast.dragSpan;
      else if (this.tool === 'clear') tip = hudText.clearTip;
      else tip = hudText.splitTip;
    }
    this.hint.classList.toggle('urgent', !!urgent);
    if (urgent) {
      headlineKey = urgent.id;
      label = urgent.label;
      tip = this.reliefReady ? hudText.tapForEmergencySupplies : hudText.supplyStreams(this.deliveryLabel);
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
        this.lastSeenKey = headlineKey;
        this.unread = 0;
      }
      this.syncDock();
    } else {
      this.syncDock();
    }
    this.noteUnread(headlineKey);
  }
}
