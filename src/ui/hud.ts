import { copy } from '../copy';
import { BUILDINGS, type BuildingKind, type Family, TUNING } from '../defs';
import { FAMILY_COLORS, GOOD_COLORS, PALETTE, css } from '../palette';
import type { Meters } from '../sim/world';

export type ToolId = 'look' | 'path' | 'junction' | 'clear' | 'span' | BuildingKind;

interface ToolInfo {
  label: string;
  color: number;
  cost?: number;
}

const WAY_TOOLS: Record<'look' | 'path' | 'junction' | 'clear' | 'span', ToolInfo> = {
  look: { label: copy.tools.look, color: PALETTE.softInk },
  path: { label: copy.tools.path, color: PALETTE.clayLight },
  junction: { label: copy.tools.junction, color: PALETTE.ink },
  clear: { label: copy.tools.clear, color: PALETTE.clay },
  span: { label: copy.tools.span, color: PALETTE.accent },
};

const BUILDING_COLORS: Partial<Record<BuildingKind, number>> = {
  store: PALETTE.softInk,
  lodging: PALETTE.clay,
  gatherer: GOOD_COLORS.glow,
  kiln: GOOD_COLORS.ember,
  heart: PALETTE.accent,
  picker: GOOD_COLORS.fiber,
  loom: GOOD_COLORS.thread,
  bench: GOOD_COLORS.fittings,
  listener: GOOD_COLORS.whisper,
  weaver: GOOD_COLORS.murmur,
  hearth: GOOD_COLORS.comfort,
  diver: GOOD_COLORS.pearl,
  spanworks: PALETTE.accent,
};

export function toolInfo(id: ToolId): ToolInfo {
  if (id in WAY_TOOLS) return WAY_TOOLS[id as keyof typeof WAY_TOOLS];
  const def = BUILDINGS[id as BuildingKind];
  return { label: def.name, color: BUILDING_COLORS[id as BuildingKind] ?? PALETTE.softInk, cost: def.cost };
}

const GROUPS: { id: keyof typeof copy.groups; label: string; family: Family; tools: ToolId[] }[] = [
  { id: 'ways', label: copy.groups.ways, family: 'network', tools: ['path', 'junction', 'store', 'clear'] },
  { id: 'warmth', label: copy.groups.warmth, family: 'power', tools: ['gatherer', 'kiln', 'heart'] },
  { id: 'soft', label: copy.groups.soft, family: 'hardware', tools: ['picker', 'loom', 'bench'] },
  { id: 'neighbors', label: copy.groups.neighbors, family: 'users', tools: ['listener', 'weaver', 'hearth', 'lodging'] },
  { id: 'span', label: copy.groups.span, family: 'cable', tools: ['diver', 'spanworks', 'span'] },
];

const METERS: { key: keyof Omit<Meters, 'balance'>; label: string; color: number }[] = [
  { key: 'comfort', label: copy.meters.comfort, color: GOOD_COLORS.comfort },
  { key: 'warmth', label: copy.meters.warmth, color: PALETTE.accent },
  { key: 'flow', label: copy.meters.flow, color: PALETTE.clay },
  { key: 'room', label: copy.meters.room, color: PALETTE.leaf },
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
  private balance: HTMLElement;
  private fittingsLabel: HTMLElement;
  private speedBtn: HTMLButtonElement;
  private uptime: HTMLElement;
  private uptimePill: HTMLButtonElement;
  private hint: HTMLElement;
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

  constructor(root: HTMLElement, private cb: HudCallbacks) {
    const top = el('div', 'hud-top');

    this.uptime = el('div', 'uptime');
    const pill = el('button', 'uptime-pill');
    this.uptimePill = pill;
    pill.setAttribute('aria-label', copy.hud.uptime);
    pill.addEventListener('click', () => this.uptime.classList.toggle('open'));
    this.balance = el('span', 'uptime-value', '100%');
    const dots = el('span', 'uptime-dots');
    for (const m of METERS) {
      const d = el('i', 'uptime-dot');
      d.style.setProperty('--c', css(m.color));
      d.title = m.label;
      dots.append(d);
      this.meterDots.set(m.key, d);
    }
    pill.append(this.balance, dots);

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
    panel.append(meters, this.speedBtn);
    this.uptime.append(pill, panel);

    this.fittingsLabel = el('span', 'hw-label', copy.hud.hardwareCount(0));
    const fittings = el('span', 'chip hardware');
    fittings.title = copy.hud.hardwareTitle;
    fittings.append(el('span', 'hw-cube'), this.fittingsLabel);

    top.append(this.uptime, fittings);
    this.hint = el('div', 'hint');
    this.toastEl = el('div', 'toast');

    this.inspect = el('div', 'inspect hidden');
    this.inspect.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest('[data-action]') as HTMLElement | null;
      if (t) this.cb.action(t.dataset.action!);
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
      const dot = el('span', 'group-dot');
      dot.style.background = css(FAMILY_COLORS[g.family]);
      b.append(dot, document.createTextNode(g.label));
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
    if (!g.tools.includes(this.tool)) this.cb.selectTool('look');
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
    for (const id of g.tools) {
      const info = toolInfo(id);
      const b = el('button', `tool ${this.tool === id ? 'on' : ''}`);
      const dot = el('span', 'tool-dot');
      dot.style.background = css(info.color);
      b.append(dot, el('span', 'tool-name', info.label));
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
      const g = GROUPS.find((x) => x.tools.includes(id));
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

  setMeters(m: Meters, fittings: number) {
    for (const def of METERS) {
      const v = m[def.key];
      this.meterFills.get(def.key)!.style.width = `${Math.round(v * 100)}%`;
      this.meterBoxes.get(def.key)!.classList.toggle('low', v < 0.4);
      const dot = this.meterDots.get(def.key)!;
      dot.style.opacity = `${0.28 + v * 0.72}`;
      dot.classList.toggle('low', v < 0.4);
    }
    this.balance.textContent = `${m.balance}%`;
    this.uptimePill.classList.toggle('riot', m.comfort * 100 < TUNING.riotJoy);
    this.fittingsLabel.textContent = copy.hud.hardwareCount(fittings);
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
  }

  setSpeed(n: number) {
    this.speedBtn.textContent = `${n}×`;
  }

  setHint(text: string) {
    if (this.hint.textContent !== text) this.hint.textContent = text;
  }

  toast(text: string) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('show'), 2600);
  }

  showInspect(html: string | null) {
    if (html === null) {
      this.inspect.classList.add('hidden');
      this.lastInspect = '';
      return;
    }
    this.inspect.classList.remove('hidden');
    if (html !== this.lastInspect) {
      this.inspect.innerHTML = html;
      this.lastInspect = html;
    }
  }
}
