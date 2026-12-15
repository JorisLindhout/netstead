import '../design/tokens.css';
import tokens from '../design/tokens.css?raw';
import './studio.css';
import { en } from '../content';
import * as simulation from '../content/en/simulation';
import { storageText } from '../content/en/storage';
import { galleryText } from '../content/en/gallery';
import { icon, iconNames, dockIcons } from '../ui/icons';
import { el } from '../ui/components';
import { scenarios } from './scenarios';
import { MODEL_COLORS, LIGHTING, DIMENSIONS, MOTION } from '../design/scene';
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
  } else if (obj != null) row(key, String(obj));
}
function color(name: string, value: string) {
  const tile = el('i');
  tile.style.background = value;
  row(name, value, tile);
}
switch (page) {
  case 'design':
    list({ DIMENSIONS, MOTION });
    for (const [, name, value] of tokens.matchAll(/(--[\w-]+):\s*([^;]+);/g)) color(name, value);
    for (const [family, colors] of Object.entries({ PALETTE, GOOD_COLORS, FAMILY_COLORS, MODEL_COLORS, LIGHTING }))
      for (const [key, n] of Object.entries(colors)) color(family + '.' + key, css(n));
    break;
  case 'copy':
    list({ ...en, simulation, storageText, galleryText });
    break;
  case 'balance':
    list(import.meta.glob('../config/*.ts', { eager: true }));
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
  for (const card of grid.querySelectorAll('article'))
    card.hidden = !card.textContent?.toLowerCase().includes(search.value.toLowerCase());
};
