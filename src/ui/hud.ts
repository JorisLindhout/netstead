import { BUILDINGS, type BuildingKind } from '../defs';
import { GOOD_COLORS, PALETTE, css } from '../palette';
import type { Meters } from '../sim/world';

export type ToolId = 'look' | 'path' | 'junction' | 'clear' | 'span' | BuildingKind;

interface ToolInfo {
  label: string;
  color: number;
  cost?: number;
}

const WAY_TOOLS: Record<'look' | 'path' | 'junction' | 'clear' | 'span', ToolInfo> = {
  look: { label: 'Look', color: PALETTE.softInk },
  path: { label: 'Link', color: PALETTE.clayLight },
  junction: { label: 'Node', color: PALETTE.ink },
  clear: { label: 'Clear', color: PALETTE.clay },
  span: { label: 'Sea Cable', color: PALETTE.accent },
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

const GROUPS: { id: string; label: string; tools: ToolId[] }[] = [
  { id: 'ways', label: 'Network', tools: ['path', 'junction', 'store', 'clear'] },
  { id: 'warmth', label: 'Power', tools: ['gatherer', 'kiln', 'heart'] },
  { id: 'soft', label: 'Hardware', tools: ['picker', 'loom', 'bench'] },
  { id: 'neighbors', label: 'Users', tools: ['listener', 'weaver', 'hearth', 'lodging'] },
  { id: 'span', label: 'Sea Cable', tools: ['diver', 'spanworks', 'span'] },
];

const METERS: { key: keyof Omit<Meters, 'balance'>; label: string; color: number }[] = [
  { key: 'comfort', label: 'Joy', color: GOOD_COLORS.comfort },
  { key: 'warmth', label: 'Power', color: PALETTE.accent },
  { key: 'flow', label: 'Flow', color: PALETTE.clay },
  { key: 'room', label: 'Capacity', color: PALETTE.leaf },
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
  private balance: HTMLElement;
  private fittings: HTMLElement;
  private speedBtn: HTMLButtonElement;
  private hint: HTMLElement;
  private toastEl: HTMLElement;
  private toastTimer = 0;
  private inspect: HTMLElement;
  private groupRow: HTMLElement;
  private toolRow: HTMLElement;
  private group = 'ways';
  private tool: ToolId = 'look';
  private lastInspect = '';

  constructor(root: HTMLElement, private cb: HudCallbacks) {
    const top = el('div', 'hud-top');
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
    const bal = el('div', 'balance');
    bal.append(el('span', 'balance-label', 'Uptime'));
    this.balance = el('span', 'balance-value', '100');
    bal.append(this.balance);
    meters.append(bal);

    const side = el('div', 'top-side');
    this.fittings = el('span', 'chip', '◆ 0');
    this.fittings.title = 'Hardware in your Hub and Caches';
    this.speedBtn = el('button', 'chip chip-btn', '1×');
    this.speedBtn.addEventListener('click', () => this.cb.cycleSpeed());
    side.append(this.fittings, this.speedBtn);

    top.append(meters, side);
    this.hint = el('div', 'hint');
    this.toastEl = el('div', 'toast');

    this.inspect = el('div', 'inspect hidden');
    this.inspect.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest('[data-action]') as HTMLElement | null;
      if (t) this.cb.action(t.dataset.action!);
    });

    const bottom = el('div', 'hud-bottom');
    this.groupRow = el('div', 'group-row');
    this.toolRow = el('div', 'tool-row');
    bottom.append(this.inspect, this.toolRow, this.groupRow);

    root.append(top, this.hint, this.toastEl, bottom);
    this.renderGroups();
    this.renderTools();
  }

  private renderGroups() {
    this.groupRow.replaceChildren();
    const look = el('button', `group look ${this.tool === 'look' ? 'on' : ''}`, 'Look');
    look.addEventListener('click', () => this.cb.selectTool('look'));
    this.groupRow.append(look);
    for (const g of GROUPS) {
      const b = el('button', `group ${g.id === this.group ? 'on' : ''}`, g.label);
      b.addEventListener('click', () => {
        this.group = g.id;
        this.renderGroups();
        this.renderTools();
      });
      this.groupRow.append(b);
    }
  }

  private renderTools() {
    this.toolRow.replaceChildren();
    const g = GROUPS.find((x) => x.id === this.group)!;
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
  }

  setTool(id: ToolId) {
    this.tool = id;
    const g = GROUPS.find((x) => x.tools.includes(id));
    if (g) this.group = g.id;
    this.renderGroups();
    this.renderTools();
  }

  setMeters(m: Meters, fittings: number) {
    for (const def of METERS) {
      const v = m[def.key];
      this.meterFills.get(def.key)!.style.width = `${Math.round(v * 100)}%`;
      this.meterBoxes.get(def.key)!.classList.toggle('low', v < 0.4);
    }
    this.balance.textContent = `${m.balance}%`;
    this.fittings.textContent = `◆ ${fittings}`;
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
