import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BUILDING_FAMILY, BUILDINGS, GOODS, type BuildingKind, type Good, type PatchKind } from '../defs';
import { PALETTE } from '../palette';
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

function urlBuilding(kind: BuildingKind) {
  return `/models/buildings/${kind}.glb`;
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
      color: m.color?.clone() ?? new THREE.Color(0xffffff),
      emissive: m.emissive?.clone() ?? new THREE.Color(0),
      transparent: m.transparent,
      opacity: m.opacity,
    });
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
      .map((k) => urlBuilding(k as BuildingKind)),
    ...(['spring', 'grove', 'wellspring', 'shell'] as PatchKind[]).map(urlPatch),
    ...GOODS.map((g) => urlGood(g)),
    '/models/crew.glb',
    '/models/junction.glb',
  ];
  await Promise.all(
    urls.map(async (url) => {
      try {
        const gltf = await loader.loadAsync(url);
        toLambert(gltf.scene);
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

export function makeBuildingGlyph(kind: BuildingKind, tier: 1 | 2, input?: Good, output?: Good): Glyph {
  const scene = cloneTemplate(urlBuilding(kind));
  if (!scene) return procBuilding(kind, tier, input, output);

  const body = (scene.getObjectByName('body') as THREE.Group | undefined) ?? scene;
  const powerStation = scene.getObjectByName('powerStation') as THREE.Mesh | undefined;
  const glyph: Glyph = {
    family: BUILDING_FAMILY[kind],
    root: scene,
    body,
    mats: collectMats(scene),
    heartMat: powerStation?.material instanceof THREE.MeshLambertMaterial ? powerStation.material : undefined,
    inSlots: [],
    outSlots: [],
  };
  glyph.root.add(makeShadow(kind === 'hub' ? 1.7 : 1.2, 0.075));
  if (tier === 2) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.22, 10, 32),
      new THREE.MeshLambertMaterial({ color: PALETTE.accent }),
    );
    ring.scale.set(0.5, 0.5, 0.25);
    ring.rotation.set(Math.PI / 2, 0, 0);
    ring.position.set(0, 0.04, 0);
    body.add(ring);
    const m = ring.material as THREE.MeshLambertMaterial;
    glyph.mats.push({ m, base: m.color.clone() });
  }
  const def = BUILDINGS[kind];
  const inGood = input ?? def.input;
  const outGood = output ?? def.output;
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
  scene.userData.plate = scene.getObjectByName('plate');
  scene.userData.body = scene.getObjectByName('body');
  scene.userData.sun = scene.getObjectByName('sun');
  scene.add(makeShadow(1.2, 0.075));
  return scene;
}

export function makeCrew(): THREE.Group {
  const scene = cloneTemplate('/models/crew.glb');
  if (!scene) return procCrew();
  const body = scene.getObjectByName('body') ?? scene;
  const phone = scene.getObjectByName('phone') as THREE.Mesh | undefined;
  if (phone) phone.visible = false;
  scene.userData.body = body;
  scene.userData.phone = phone;
  scene.userData.arm = scene.getObjectByName('arm');
  scene.add(makeShadow(0.55));
  return scene;
}

export function makeCarrier(): THREE.Group {
  return makeCrew();
}

export function makeGood(good: Good): THREE.Mesh {
  const scene = cloneTemplate(urlGood(good));
  const mesh = scene?.getObjectByName(good) ?? scene?.children[0];
  if (mesh instanceof THREE.Mesh) {
    if (!mesh.userData.baseScale) {
      mesh.userData.baseScale = [mesh.scale.x, mesh.scale.y, mesh.scale.z];
    }
    return mesh;
  }
  return procGood(good);
}

export function makeJunction(): THREE.Group {
  return cloneTemplate('/models/junction.glb') ?? procJunction();
}
