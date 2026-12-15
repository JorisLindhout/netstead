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

export const button = (id: string, title: string, active?: boolean, row = false, disabled = false) =>
  `<button data-id="${id}" class="${active ? 'active' : ''} ${row ? 'row' : ''}"${active ? ' aria-current="true"' : ''}${disabled ? ' disabled' : ''}>${title}</button>`;

/** String builders take trusted markup from the local catalogs. Escape dynamic user data at its source. */
export function iconButton(id: string, label: string, path: string, disabled = false) {
  return `<button data-id="${id}" title="${label}" aria-label="${label}"${disabled ? ' disabled' : ''}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg></button>`;
}
export function tooltip(element: HTMLElement, text: string) {
  element.title = text;
}
export function statusChip(cls: string, name: string, label: string, tip: string) {
  const chip = el('button', 'chip chip-btn ' + cls);
  chip.type = 'button';
  chip.setAttribute('aria-haspopup', 'dialog');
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
  const entry = el('button', current ? 'next-goal' : '');
  entry.disabled = o.done || !o.tool;
  if (current) entry.setAttribute('aria-current', 'step');
  tooltip(entry, o.tip);
  entry.append(o.done ? icon('check', 16) : el('span', '', marker), o.label);
  if (!entry.disabled) entry.append(icon('next', 14));
  return entry;
}
export function showDialog(panel: HTMLDialogElement, title: string, body: string, close: string) {
  panel.innerHTML = `<header><h2>${title}</h2><button data-id="close" aria-label="${close}">✕</button></header>` + body;
  panel.setAttribute('aria-label', title);
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
}
export function tabButton(id: string, name: string, active: boolean) {
  return `<button data-id="tab-${id}" aria-pressed="${active}">${name}</button>`;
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
