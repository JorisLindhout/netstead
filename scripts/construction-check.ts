import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DefaultLoadingManager, Scene } from 'three';
import { TUNING } from '../src/defs';
import { World } from '../src/sim/world';
import { tickConstruction } from '../src/sim/construction';
import { BuildingScene } from '../src/render/buildingScene';
import { loadModels } from '../src/render/prefabs';

// Use the production GLB loader and batching pipeline without a server.
if (!globalThis.ProgressEvent) Object.assign(globalThis, { ProgressEvent: class extends Event {} });
DefaultLoadingManager.setURLModifier((path) => {
  const bytes = readFileSync(new URL('../public' + path, import.meta.url));
  return 'data:model/gltf-binary;base64,' + bytes.toString('base64');
});
const missing: string[] = [];
DefaultLoadingManager.onError = (url) => missing.push(url.slice(0, 64));
await loadModels();
assert.deepEqual(missing, []);
// Only the drop-shadow texture requires a canvas. Meshes and visibility
// use Three's actual scene graph.
Object.assign(globalThis, {
  document: {
    createElement(tag: string) {
      assert.equal(tag, 'canvas');
      return { getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) };
    },
  },
});
const world = new World(7);
const h = [...world.tiles.values()].find((tile) => !world.canPlace('powerStation', tile))!;
assert(h);
assert.equal(world.placeBuilding('powerStation', h), null);
const b = world.buildingAt(h)!;
const scene = new Scene(),
  models = new BuildingScene(scene);
models.sync(world);
const original = scene.children.at(-1)!;

const plateScale = original.getObjectByName('plate')!.scale.clone();
function check(stage: 'pit' | 'frame' | 'done' | 'upgrade', replaced = false) {
  models.sync(world);
  models.update(world, 0, world.time, world.time);
  const root = scene.children.at(-1)!;
  assert.equal(root !== original, replaced);
  const plate = root.getObjectByName('plate')!,
    body = root.getObjectByName('body')!,
    roof = body.getObjectByName('roof')!;
  // GLTFLoader wraps the authored root. The procedural fallback attaches the body directly.
  assert.notEqual(body.parent, root, 'expected the shipped GLB');
  assert.deepEqual(root.scale.toArray(), [1, 1, 1]);
  assert.deepEqual(body.parent!.scale.toArray(), [1, 1, 1]);
  assert.deepEqual(body.scale.toArray(), [1, 1, 1]);
  assert(plate.scale.equals(plateScale));
  assert.equal(plate.visible, stage !== 'pit');
  assert.equal(body.visible, stage !== 'pit');
  assert.equal(roof.visible, stage !== 'frame');
  assert.equal(!!root.getObjectByName('excavation')?.visible, stage === 'pit');
  assert.equal(!!root.getObjectByName('framing')?.visible, stage === 'frame' || stage === 'upgrade');
}
check('pit');
b.got = b.need;
tickConstruction(world, b, TUNING.buildTime * 0.39);
check('pit');
b.buildProgress = 0.4;
check('frame');
tickConstruction(world, b, TUNING.buildTime * 0.59);
check('frame');
tickConstruction(world, b, TUNING.buildTime * 0.02);
check('done');
b.state = 'active'; // Staff the completed plant for its first upgrade.
assert.equal(world.upgrade(b), null);
check('upgrade');
b.got = b.need;
tickConstruction(world, b, TUNING.upgradeTime);
assert.equal(b.tier, 2);
check('done', true);
assert(!scene.children.includes(original));
console.log('Construction stages and tier replacement passed.');
