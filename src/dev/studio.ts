import { SCENE_PALETTES } from '../design/pigments';
import { balanceTables } from './balanceTables';
import '../design/tokens.css';
import tokens from '../design/tokens.css?raw';
import './studio.css';
import { en } from '../content';
import { examples } from './examples';
import { breakpoints } from '../design/breakpoints';
import { componentPreviews } from '../ui/componentPreviews';
import { icon, iconNames, dockIcons } from '../ui/icons';
import { el } from '../ui/components';
import { scenarios } from './scenarios';
import { MODEL_COLORS, LIGHTING, SHELL, ILLUMINATION, VIEW, DIMENSIONS, MOTION } from '../design/scene';
import { GOOD_COLORS, FAMILY_COLORS, PALETTE, css } from '../palette';

const pages = ['design', 'icons', 'copy', 'balance', 'scenarios', 'animations'];
const page = pages.find((k) => new URLSearchParams(location.search).has(k)) ?? 'design';
document.title = 'Netstead · ' + page;
const nav = el('nav'),
  search = el('input'),
  grid = el('main');
search.type = 'search';
search.placeholder = 'Filter ' + page;
search.setAttribute('aria-label', search.placeholder);
for (const key of pages) {
  const link = el('a', key === page ? 'active' : '', key);
  link.href = '?demo=guide&' + key;
  nav.append(link);
}
document.body.replaceChildren(el('h1', '', 'Netstead studio'), nav, search, grid);
function row(name: string, value: string, preview?: Element) {
  const card = el('article');
  if (preview) card.append(preview);
  card.append(el('strong', '', name), el('span', '', value));
  grid.append(card);
}
function list(obj: unknown, key = '') {
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) list(v, key ? key + '.' + k : k);
  } else if (typeof obj === 'function') row(key, examples[key]);
  else if (obj != null) row(key, String(obj));
}
function color(name: string, value: string) {
  const tile = el('i');
  if (name.startsWith('--font-') || name.startsWith('--weight-')) {
    tile.textContent = 'Aa';
    tile.style.fontFamily = 'ui-rounded, system-ui';
    if (name.startsWith('--font-')) tile.style.fontSize = value;
    else tile.style.fontWeight = value;
  } else if (name.startsWith('--radius-')) {
    tile.style.background = 'var(--forest)';
    tile.style.borderRadius = value;
  } else if (name.startsWith('--space-')) {
    tile.style.background = 'var(--forest)';
    tile.style.width = value;
  } else if (name.startsWith('--shadow') && value.includes('px')) {
    tile.style.boxShadow = value;
  } else if (name.startsWith('--motion-')) {
    tile.className = 'motion-sample';
    if (value.endsWith('s')) tile.style.transitionDuration = value;
    else tile.style.transitionTimingFunction = value;
  } else tile.style.background = value;
  row(name, value, tile);
}
switch (page) {
  case 'design':
    for (const [name, preview] of componentPreviews()) row(name, '', preview);
    list({ breakpoints, SHELL, ILLUMINATION, VIEW, DIMENSIONS, MOTION });
    for (const [, name, value] of tokens.matchAll(/(--[\w-]+):\s*([^;]+);/g)) color(name, value);
    for (const [family, colors] of Object.entries({
      PALETTE,
      GOOD_COLORS,
      FAMILY_COLORS,
      MODEL_COLORS,
      LIGHTING,
      ...SCENE_PALETTES,
    }))
      for (const [key, n] of Object.entries(colors)) color(family + '.' + key, css(n));
    break;
  case 'copy':
    for (const [category, entries] of Object.entries(en)) {
      const header = el('h2', '', category);
      grid.append(header);
      list(entries, category);
    }
    break;
  case 'balance':
    grid.append(...balanceTables());
    for (const [path, entries] of Object.entries(import.meta.glob('../config/*.ts', { eager: true }))) {
      const group = path.split('/').at(-1)!.replace('.ts', '');
      grid.append(el('h2', '', group));
      list(entries, group);
    }
    break;
  case 'icons':
    for (const name of iconNames) row(name, '', icon(name, 32));
    for (const [name, path] of Object.entries(dockIcons)) {
      const svg = icon(name, 32);
      svg.querySelector('path')!.setAttribute('d', path);
      row('dock.' + name, '', svg);
    }
    break;
  case 'scenarios':
    for (const demo of scenarios) {
      const a = el('a', '', 'Open ↗');
      a.href = '?seed=7&demo=' + demo;
      row(demo, 'Seed 7', a);
    }
}
search.oninput = () => {
  const term = search.value.trim().toLowerCase();
  for (const header of grid.querySelectorAll('h2')) header.hidden = !!term;
  for (const card of grid.querySelectorAll('article')) {
    const rows = card.querySelectorAll<HTMLTableRowElement>('tbody tr');
    const showAll =
      card.querySelector('caption')?.textContent?.toLowerCase().includes(term) ||
      card.querySelector('thead')?.textContent?.toLowerCase().includes(term);
    for (const row of rows) row.hidden = !showAll && !row.textContent?.toLowerCase().includes(term);
    card.hidden = rows.length
      ? !card.querySelector('tbody tr:not([hidden])')
      : !card.textContent?.toLowerCase().includes(term);
  }
};
