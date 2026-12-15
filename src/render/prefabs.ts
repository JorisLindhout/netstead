import { DIMENSIONS } from '../design/scene';
import { SCENE_PALETTES } from '../design/pigments';
import { batchTemplate } from './batch';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BUILDING_FAMILY, BUILDINGS, GOODS, type BuildingKind, type Good, type PatchKind } from '../defs';
import { bindCrew, launch, roles, type Role } from './props';
import {
  type Glyph,
  makeBuildingGlyph as procBuilding,
  makeCrew as procCrew,
  makeGood as procGood,
  makeJunction as procJunction,
  makePatchGlyph as procPatch,
  makeShadow,
} from './glyphs';

export type { Glyph } from './glyphs';
export { SHARED, updatePatchGlyph } from './glyphs';

const templates = new Map<string, THREE.Group>();

function urlBuilding(kind: BuildingKind, tier = 1) {
  return `/models/buildings/${kind}${tier > 1 ? '-' + tier : ''}.glb`;
}
function urlPatch(kind: PatchKind) {
  return `/models/patches/${kind}.glb`;
}
function urlGood(good: Good) {
  return `/models/goods/${good}.glb`;
}

function toLambert(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const m = o.material as THREE.MeshStandardMaterial;
    if (!m || Array.isArray(m)) return;
    const lambert = new THREE.MeshLambertMaterial({
      color: m.color?.clone() ?? new THREE.Color(SCENE_PALETTES.neutral.white),
      emissive: m.emissive?.clone() ?? new THREE.Color(0),
      transparent: m.transparent,
      opacity: m.opacity,
    });
    if (lambert.transparent) lambert.depthWrite = false;
    o.material = lambert;
    if (o.userData.hidden) o.visible = false;
  });
}

function cloneTemplate(url: string): THREE.Group | null {
  const t = templates.get(url);
  if (!t) return null;
  const g = t.clone(true) as THREE.Group;
  g.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material && !Array.isArray(o.material)) {
      o.material = o.material.clone();
    }
  });
  return g;
}

export async function loadModels(): Promise<void> {
  const loader = new GLTFLoader();
  const urls = [
    ...Object.keys(BUILDINGS)
      .filter((k) => k !== 'neighbor')
      .flatMap((k) => {
        const kind = k as BuildingKind;
        return (BUILDINGS[kind].upgradable ? [1, 2, 3] : [1]).map((t) => urlBuilding(kind, t));
      }),
    ...(['spring', 'grove', 'wellspring', 'shell'] as PatchKind[]).map(urlPatch),
    ...GOODS.map((g) => urlGood(g)),
    ...roles.map(crewUrl),
    '/models/junction.glb',
    '/models/launch.glb',
  ];
  await Promise.all(
    urls.map(async (url) => {
      try {
        const gltf = await loader.loadAsync(url);
        toLambert(gltf.scene);
        batchTemplate(gltf.scene);
        templates.set(url, gltf.scene);
      } catch {
        console.warn('[models] missing', url);
      }
    }),
  );
}

function collectMats(root: THREE.Object3D): Glyph['mats'] {
  const mats: Glyph['mats'] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshLambertMaterial) {
      mats.push({ m: o.material, base: o.material.color.clone() });
    }
  });
  return mats;
}

export function makeBuildingGlyph(kind: BuildingKind, tier: 1 | 2 | 3, input?: Good, output?: Good): Glyph {
  const loaded = cloneTemplate(urlBuilding(kind, tier));
  const scene = loaded ?? procBuilding(kind, tier).root;

  const body = (scene.getObjectByName('body') as THREE.Group | undefined) ?? scene;
  const glyph: Glyph = {
    family: BUILDING_FAMILY[kind],
    root: scene,
    body,
    mats: collectMats(scene),

    inSlots: [],
    outSlots: [],
  };
  if (loaded)
    glyph.root.add(
      makeShadow(kind === 'hub' ? DIMENSIONS.hubShadowWidth : DIMENSIONS.shadowWidth, DIMENSIONS.shadowHeight),
    );
  const def = BUILDINGS[kind];
  const inGood = input ?? def.input ?? (kind === 'cableYard' ? 'copper' : undefined);
  const outGood = output ?? def.output ?? (kind === 'cableYard' ? 'hardware' : undefined);
  if (inGood) {
    for (let i = 0; i < 3; i++) {
      const g = makeGood(inGood);
      g.position.set(-0.68, 0.16 + i * 0.22, 0.22);
      g.visible = false;
      glyph.root.add(g);
      glyph.inSlots.push(g);
    }
  }
  if (outGood) {
    for (let i = 0; i < 3; i++) {
      const g = makeGood(outGood);
      g.position.set(0.68, 0.16 + i * 0.22, 0.22);
      g.visible = false;
      glyph.root.add(g);
      glyph.outSlots.push(g);
    }
  }
  return glyph;
}

export function makePatchGlyph(kind: PatchKind, seed: number): THREE.Group {
  const scene = cloneTemplate(urlPatch(kind));
  if (!scene) return procPatch(kind, seed);
  const body = scene.getObjectByName('body');
  if (body) body.rotation.y = (seed - 3) * 0.04;
  scene.add(makeShadow(DIMENSIONS.shadowWidth, DIMENSIONS.shadowHeight));
  return scene;
}

function crewUrl(role: Role) {
  return role === 'resident' ? '/models/crew.glb' : '/models/crew/' + role + '.glb';
}
export function makeCrew(role: Role = 'resident', id = 0) {
  const scene = cloneTemplate(crewUrl(role)) ?? procCrew(role);
  scene.userData.role = role;
  scene.add(makeShadow(0.56));
  return bindCrew(scene, id);
}
export function makeCarrier(id = 0) {
  return makeCrew('carrier', id);
}
export function makeGood(good: Good) {
  const scene = cloneTemplate(urlGood(good)) ?? procGood(good);
  scene.userData.baseScale = [1, 1, 1];
  return scene;
}

export function makeLaunch() {
  return cloneTemplate('/models/launch.glb') ?? launch();
}
export function makeJunction(): THREE.Group {
  return cloneTemplate('/models/junction.glb') ?? procJunction();
}
