import assert from 'node:assert/strict';
import { PATCH_NAMES, PATCH_FAMILY, PATCH_HARVESTER, BUILDINGS, BUILDING_FAMILY, GOODS, GOOD_NAMES } from '../src/defs';
import { FAMILY_COLORS, GOOD_COLORS } from '../src/palette';
import { objectives, serviceObjectives } from '../src/ui/objectives';
import { GROUPS, toolInfo } from '../src/ui/tools';
import { World } from '../src/sim/world';
import { en } from '../src/content';
import { galleryText } from '../src/content/en/gallery';
import { storageText } from '../src/content/en/storage';
import * as simulation from '../src/content/en/simulation';
import { iconNames, dockIcons } from '../src/ui/icons';
function check(value: unknown, key: string) {
  if (typeof value === 'string') assert(value.trim() && !value.includes('[object Object]'), key);
  else if (value && typeof value === 'object')
    for (const [id, child] of Object.entries(value)) check(child, key + '.' + id);
}
check({ en, galleryText, storageText, simulation, dockIcons }, 'copy');
for (const key of GOODS) assert(GOOD_NAMES[key] && GOOD_COLORS[key], key);
for (const key of Object.keys(PATCH_NAMES) as (keyof typeof PATCH_NAMES)[])
  assert(BUILDINGS[PATCH_HARVESTER[key]] && FAMILY_COLORS[PATCH_FAMILY[key]], key);
for (const key of Object.keys(BUILDINGS) as (keyof typeof BUILDINGS)[])
  assert(BUILDINGS[key].name && BUILDINGS[key].blurb && FAMILY_COLORS[BUILDING_FAMILY[key]], key);
for (const group of GROUPS) for (const tool of group.tools) assert(toolInfo(tool).label, tool);
const world = new World(7);
for (const goals of [objectives(world), serviceObjectives(world)]) {
  assert.equal(new Set(goals.map((g) => g.id)).size, goals.length);
  for (const g of goals) assert(g.label && g.tip, g.id);
}
assert(iconNames.includes('soft'));
console.log('Content and registry checks passed.');
