import { MAINTENANCE } from '../src/config/network';
import assert from 'node:assert/strict';
import { PATCH_NAMES, PATCH_FAMILY, PATCH_HARVESTER, BUILDINGS, BUILDING_FAMILY, GOODS, GOOD_NAMES } from '../src/defs';
import { FAMILY_COLORS, GOOD_COLORS } from '../src/palette';
import { objectives, serviceObjectives } from '../src/ui/objectives';
import { ADVANCED, GROUPS, toolInfo } from '../src/ui/tools';
import { World } from '../src/sim/world';
import { en } from '../src/content';
import { examples } from '../src/dev/examples';
import { iconNames, dockIcons } from '../src/ui/icons';
function check(value: unknown, key: string) {
  if (typeof value === 'function') {
    const sample = examples[key];
    assert(sample?.trim() && !/undefined|NaN|\[object Object\]/.test(sample), key);
    return;
  }
  if (typeof value === 'string') assert(value.trim() && !value.includes('[object Object]'), key);
  else if (value && typeof value === 'object')
    for (const [id, child] of Object.entries(value)) check(child, key + '.' + id);
}
for (const [key, value] of Object.entries(en)) check(value, key);
check(dockIcons, 'dock');
for (const group of GROUPS) {
  assert(iconNames.includes(group.id), group.id);
  for (const id of [...group.tools, ...(ADVANCED[group.family] ?? [])])
    assert(iconNames.includes(id) && toolInfo(id).label, id);
}
for (const key of GOODS) assert(GOOD_NAMES[key] && GOOD_COLORS[key], key);
for (const key of Object.keys(PATCH_NAMES) as (keyof typeof PATCH_NAMES)[])
  assert(BUILDINGS[PATCH_HARVESTER[key]] && FAMILY_COLORS[PATCH_FAMILY[key]], key);
for (const key of Object.keys(BUILDINGS) as (keyof typeof BUILDINGS)[])
  assert(BUILDINGS[key].name && BUILDINGS[key].blurb && FAMILY_COLORS[BUILDING_FAMILY[key]], key);

const world = new World(7);
for (const goals of [objectives(world), serviceObjectives(world)]) {
  assert.equal(new Set(goals.map((g) => g.id)).size, goals.length);
  for (const g of goals) assert(g.label && g.tip, g.id);
}
assert(iconNames.includes('soft'));
// Verify the copy against the values consumed by the actual game.
assert(BUILDINGS.hotspot.blurb.includes(BUILDINGS.hotspot.capacity + ' more crew'));
assert(BUILDINGS.cableYard.blurb.includes(MAINTENANCE.boatCost + ' credits'));
assert(BUILDINGS.lab.blurb.includes(BUILDINGS.lab.time + ' seconds'));
world.mode = 'standard';
assert(en.controlsText.standardDescription.startsWith(world.riotGrace + ' seconds'));

console.log('Content and registry checks passed.');
