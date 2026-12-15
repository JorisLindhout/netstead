import { icon } from './icons';
import type { Objective } from './objectives';
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

interface ButtonState {
  cls?: string;
  label?: string;
  title?: string;
  pressed?: boolean;
  expanded?: boolean;
  current?: boolean;
  disabled?: boolean;
  dialog?: boolean;
}
function attributes(state: ButtonState) {
  return {
    class: state.cls,
    title: state.title,
    'aria-label': state.label,
    'aria-pressed': state.pressed,
    'aria-expanded': state.expanded,
    'aria-current': state.current ? true : undefined,
    'aria-haspopup': state.dialog ? 'dialog' : undefined,
    disabled: state.disabled ? '' : undefined,
  };
}
export function control(cls?: string, text?: string, state: ButtonState = {}) {
  const element = el('button', undefined, text);
  element.type = 'button';
  for (const [key, value] of Object.entries(attributes({ ...state, cls: cls || state.cls })))
    if (value !== undefined) element.setAttribute(key, String(value));
  return element;
}

function attr(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
}
/** Content is trusted markup. Attribute values are escaped independently. */
export function actionButton(
  id: string,
  content: string,
  state: ButtonState = {},
  key: 'data-id' | 'data-action' | 'id' = 'data-id',
) {
  let html = `<button ${key}="${attr(id)}"`;
  for (const [name, value] of Object.entries(attributes(state)))
    if (value !== undefined) html += value === '' ? ' ' + name : ` ${name}="${attr(String(value))}"`;
  return html + '>' + content + '</button>';
}
export function inspectButton(id: string, content: string, state: ButtonState = {}) {
  return actionButton(id, content, state, 'data-action');
}
export function button(id: string, title: string, active = false, row = false, disabled = false) {
  return actionButton(id, title, { cls: `${active ? 'active' : ''} ${row ? 'row' : ''}`, current: active, disabled });
}
export function iconButton(id: string, label: string, path: string, disabled = false) {
  return actionButton(id, `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>`, {
    title: label,
    label,
    disabled,
  });
}
export function dialogSurface() {
  return el('dialog', 'desk');
}
export function selectField(
  label: string,
  options: string,
  settings: { name?: string; id?: string; hidden?: boolean } = {},
) {
  const { name, id, hidden } = settings;
  return `<select${name ? ' name="' + attr(name) + '"' : ''}${id ? ' id="' + attr(id) + '"' : ''} aria-label="${attr(label)}"${hidden ? ' hidden' : ''}>${options}</select>`;
}
export function meter(label: string, pct: number, low: boolean) {
  return `<div class="health-meter${low ? ' low' : ''}" role="meter" aria-label="${attr(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span>${label} ${pct}%</span><i style="width:${pct}%"></i></div>`;
}
export function tooltip(element: HTMLElement, text: string) {
  element.title = text;
}
export function statusChip(cls: string, name: string, label: string, tip: string) {
  const chip = control('chip chip-btn ' + cls, undefined, { dialog: true });
  chip.append(icon(name, 18), el('span', '', label));
  tooltip(chip, tip);
  return chip;
}
export function resourceCounter(cls: string, name: string, label: string, tip: string, value: HTMLElement) {
  const chip = el('span', 'chip ' + cls);
  tooltip(chip, tip);
  chip.append(icon(name, 18), el('span', 'chip-label', label), value);
  return chip;
}
export function objectiveCard(o: Objective, current: boolean, marker: string) {
  const entry = control(current ? 'next-goal' : '');
  entry.disabled = o.done || !o.tool;
  if (current) entry.setAttribute('aria-current', 'step');
  tooltip(entry, o.tip);
  entry.append(o.done ? icon('check', 16) : el('span', '', marker), o.label);
  if (!entry.disabled) entry.append(icon('next', 14));
  return entry;
}
export function showDialog(panel: HTMLDialogElement, title: string, body: string, close: string) {
  panel.innerHTML = `<header><h2>${title}</h2>${actionButton('close', '✕', { label: close })}</header>` + body;
  panel.setAttribute('aria-label', title);
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
}
export function tabButton(id: string, name: string, active: boolean) {
  return actionButton('tab-' + id, name, { pressed: active });
}
export function emptyState(message: string) {
  return `<p>${message}</p>`;
}
export function progressBar(value: number, max: number, label: string) {
  return `<progress max="${max}" value="${Math.max(0, value)}" aria-label="${label}"></progress>`;
}
export function warningBanner(content: string, warning: boolean) {
  return `<div class="incident-focus${warning ? ' warning' : ''}">${content}</div>`;
}
export function stat(value: string | number, caption: string) {
  return `<span><b>${value}</b><small>${caption}</small></span>`;
}

export function rangeField(
  label: string,
  options: { min: number; max: number; step: number; value: number; unit: string },
  onInput: (value: number) => void,
) {
  const wrapper = el('label');
  const slider = el('input');
  const output = el('output');
  slider.type = 'range';
  slider.min = String(options.min);
  slider.max = String(options.max);
  slider.step = String(options.step);
  slider.value = String(options.value);
  slider.setAttribute('aria-label', label);
  function sync() {
    output.value = slider.value + options.unit;
    slider.setAttribute('aria-valuetext', output.value);
  }
  sync();
  slider.oninput = () => {
    sync();
    onInput(slider.valueAsNumber);
  };
  wrapper.append(label, slider, output);
  return wrapper;
}

export function toastSurface() {
  const toast = el('div', 'toast');
  toast.setAttribute('role', 'status');
  return toast;
}

export function landBanner(text: string) {
  return el('div', 'land-banner', text);
}

export function endOverlay(label: string) {
  const end = el('div', 'end hidden');
  end.setAttribute('role', 'dialog');
  end.setAttribute('aria-label', label);
  return end;
}
