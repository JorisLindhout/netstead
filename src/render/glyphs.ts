import * as THREE from 'three';
import { BUILDING_FAMILY, type BuildingKind, type Family, type Good, PATCH_FAMILY, type PatchKind } from '../defs';
import { FAMILY_COLORS, GOOD_COLORS, PALETTE } from '../palette';

const G = {
  sphere: new THREE.SphereGeometry(1, 24, 16),
  dome: new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
  bowl: new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 24),
  cone: new THREE.ConeGeometry(1, 1, 24),
  capsule: new THREE.CapsuleGeometry(0.5, 1, 6, 16),
  torus: new THREE.TorusGeometry(1, 0.22, 10, 32),
  thinRing: new THREE.TorusGeometry(1, 0.06, 8, 48),
  arch: new THREE.TorusGeometry(1, 0.26, 10, 24, Math.PI),
  knot: new THREE.TorusKnotGeometry(0.28, 0.08, 64, 10),
  box: new THREE.BoxGeometry(1, 1, 1),
};

export interface Glyph {
  family: Family;
  root: THREE.Group;
  body: THREE.Group;
  mats: { m: THREE.MeshLambertMaterial; base: THREE.Color }[];
  heartMat?: THREE.MeshLambertMaterial;
  inSlots: THREE.Mesh[];
  outSlots: THREE.Mesh[];
}

let shadowTex: THREE.Texture | null = null;
function shadowTexture(): THREE.Texture {
  if (shadowTex) return shadowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
  g.addColorStop(0, 'rgba(59,63,74,0.55)');
  g.addColorStop(1, 'rgba(59,63,74,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  shadowTex = new THREE.CanvasTexture(c);
  return shadowTex;
}

const shadowGeo = new THREE.PlaneGeometry(1, 1);
const shadowMat = new THREE.MeshBasicMaterial({
  map: null,
  transparent: true,
  depthWrite: false,
});

export function makeShadow(size: number, y = 0.01): THREE.Mesh {
  if (!shadowMat.map) shadowMat.map = shadowTexture();
  const m = new THREE.Mesh(shadowGeo, shadowMat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.scale.set(size, size, 1);
  m.renderOrder = 1;
  return m;
}

function part(
  glyph: Glyph,
  geo: THREE.BufferGeometry,
  color: number,
  pos: [number, number, number],
  scale: [number, number, number],
  rot: [number, number, number] = [0, 0, 0],
): THREE.Mesh {
  const m = new THREE.MeshLambertMaterial({ color });
  glyph.mats.push({ m, base: new THREE.Color(color) });
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(...pos);
  mesh.scale.set(...scale);
  mesh.rotation.set(...rot);
  glyph.body.add(mesh);
  return mesh;
}

const goodMats = new Map<Good, THREE.MeshLambertMaterial>();
function goodMat(good: Good): THREE.MeshLambertMaterial {
  let m = goodMats.get(good);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color: GOOD_COLORS[good] });
    if (good === 'charge' || good === 'battery' || good === 'streams') {
      m.emissive = new THREE.Color(GOOD_COLORS[good]).multiplyScalar(0.25);
    }
    goodMats.set(good, m);
  }
  return m;
}

export function makeGood(good: Good): THREE.Mesh {
  let geo: THREE.BufferGeometry = G.sphere;
  let s: [number, number, number] = [0.11, 0.11, 0.11];
  switch (good) {
    case 'silica':
    case 'content':
      geo = G.capsule;
      s = [0.16, 0.1, 0.16];
      break;
    case 'fiber':
      geo = G.torus;
      s = [0.09, 0.09, 0.09];
      break;
    case 'hardware':
      geo = G.box;
      s = [0.2, 0.13, 0.17];
      break;
    case 'battery':
      s = [0.12, 0.09, 0.12];
      break;
    case 'copper':
      s = [0.1, 0.1, 0.1];
      break;
  }
  const big = s.map((v) => v * 1.45) as [number, number, number];
  const mesh = new THREE.Mesh(geo, goodMat(good));
  mesh.scale.set(...big);
  mesh.userData.baseScale = big;
  return mesh;
}

const plateGeo = new THREE.CylinderGeometry(1, 1.04, 0.07, 40);
const plateMats = new Map<Family, THREE.MeshLambertMaterial>();
/** A soft colored disc under a glyph: shared by a chain's source patch and buildings so they read as a family. */
export function makePlate(family: Family, radius: number): THREE.Mesh {
  let m = plateMats.get(family);
  if (!m) plateMats.set(family, (m = new THREE.MeshLambertMaterial({ color: FAMILY_COLORS[family] })));
  const plate = new THREE.Mesh(plateGeo, m);
  plate.scale.set(radius, 1, radius);
  plate.position.y = 0.035;
  return plate;
}

export function makeBuildingGlyph(kind: BuildingKind, tier: 1 | 2, input?: Good, output?: Good): Glyph {
  const family = BUILDING_FAMILY[kind];
  const glyph: Glyph = {
    family,
    root: new THREE.Group(),
    body: new THREE.Group(),
    mats: [],
    inSlots: [],
    outSlots: [],
  };
  if (kind !== 'neighbor') {
    const plate = makePlate(family, kind === 'hub' ? 0.95 : 0.7);
    plate.name = 'plate';
    glyph.root.add(plate);
  }
  glyph.root.add(makeShadow(kind === 'hub' ? 1.7 : 1.2, 0.075));
  glyph.body.name = 'body';
  glyph.body.position.y = kind === 'neighbor' ? 0 : 0.07;
  glyph.root.add(glyph.body);
  const P = PALETTE;
  const C = GOOD_COLORS;

  switch (kind) {
    case 'hub':
      part(glyph, G.cyl, P.cream, [0, 0.17, 0], [0.65, 0.34, 0.65]);
      part(glyph, G.torus, P.ink, [0, 0.27, 0], [0.59, 0.59, 0.4], [Math.PI / 2, 0, 0]);
      part(glyph, G.dome, P.clay, [0, 0.29, 0], [0.72, 0.52, 0.72]);
      part(glyph, G.torus, P.cream, [0, 0.79, 0], [0.21, 0.21, 0.22], [Math.PI / 2, 0, 0]);
      part(glyph, G.cyl, P.ink, [0, 0.98, 0], [0.045, 0.39, 0.045]);
      part(glyph, G.sphere, P.accent, [0, 1.21, 0], [0.12, 0.12, 0.12]);
      part(glyph, G.dome, P.ink, [0.28, 0.0, 0.55], [0.16, 0.28, 0.13]);
      part(glyph, G.sphere, C.charge, [-0.25, 0.37, 0.61], [0.16, 0.14, 0.1]).name = 'beacon';
      break;
    case 'datacenter':
      for (let i = 0; i < 4; i++) {
        part(glyph, G.box, i % 2 ? P.ink : C.content, [0, 0.14 + i * 0.235, 0], [0.79, 0.2, 0.62]);
        part(glyph, G.sphere, C.streams, [0.25, 0.14 + i * 0.235, 0.315], [0.045, 0.045, 0.04]);
      }
      break;
    case 'cooler':
      part(glyph, G.cone, P.cream, [0, 0.53, 0], [0.54, 1.06, 0.54]);
      part(glyph, G.cyl, P.accent, [0, 0.74, 0], [0.32, 0.45, 0.32]);
      part(glyph, G.torus, P.cream, [0, 0.95, 0], [0.31, 0.31, 0.25], [Math.PI / 2, 0, 0]);
      part(glyph, G.cyl, P.ink, [0, 0.96, 0], [0.25, 0.03, 0.25]);
      break;
    case 'lab':
      part(glyph, G.cyl, P.cream, [0, 0.16, 0], [0.47, 0.32, 0.47]);
      part(glyph, G.dome, C.bits, [0, 0.31, 0], [0.49, 0.47, 0.49]);
      part(glyph, G.torus, P.ink, [0, 0.35, 0], [0.46, 0.46, 0.22], [Math.PI / 2, 0, 0]);
      part(glyph, G.sphere, P.accent, [0, 1, 0], [0.12, 0.12, 0.12]).name = 'beacon';
      break;
    case 'recycler':
      part(glyph, G.cyl, P.leafDark, [0, 0.22, 0], [0.42, 0.44, 0.42]);
      part(glyph, G.torus, C.streams, [0, 0.48, 0], [0.44, 0.44, 0.4], [Math.PI / 2, 0, 0]);
      part(glyph, G.torus, P.cream, [0, 0.64, 0], [0.255, 0.255, 0.25], [0, 0, 0.28]);
      part(glyph, G.box, C.streams, [0, 0.64, 0], [0.42, 0.09, 0.1]).name = 'wheel';
      break;
    case 'fiberworks':
      part(glyph, G.cyl, P.ink, [0, 0.38, 0], [0.27, 0.76, 0.27]);
      for (let i = 0; i < 5; i++)
        part(
          glyph,
          G.torus,
          i === 0 || i === 4 ? C.copper : C.fiber,
          [0, 0.12 + i * 0.14, 0],
          [i % 4 === 0 ? 0.44 : 0.33, i % 4 === 0 ? 0.44 : 0.33, 0.29],
          [Math.PI / 2, 0, 0],
        );
      break;
    case 'satellite':
      part(glyph, G.cone, P.ink, [0, 0.45, 0], [0.25, 0.9, 0.25]);
      part(glyph, G.bowl, P.cream, [0, 0.9, 0], [0.6, 0.25, 0.6], [0, 0, -0.6]);
      part(glyph, G.cyl, P.softInk, [0.09, 1, 0], [0.04, 0.56, 0.04], [0, 0, -0.6]);
      part(glyph, G.sphere, P.accent, [0.28, 1.28, 0], [0.12, 0.12, 0.12]).name = 'beacon';
      break;
    case 'cache':
      part(glyph, G.cyl, P.softInk, [0, 0.25, 0], [0.46, 0.5, 0.46]);
      part(glyph, G.cyl, P.cream, [0, 0.54, 0], [0.52, 0.08, 0.52]);
      part(glyph, G.sphere, C.charge, [0, 0.62, 0], [0.12, 0.08, 0.12]).name = 'beacon';
      break;
    case 'hotspot':
      part(glyph, G.dome, P.clay, [0, 0, 0], [0.32, 0.24, 0.32]);
      part(glyph, G.capsule, P.softInk, [0, 0.5, 0], [0.08, 0.6, 0.08]);
      part(glyph, G.sphere, P.accent, [0, 0.92, 0], [0.1, 0.1, 0.1]).name = 'beacon';
      part(glyph, G.thinRing, P.leaf, [0, 0.7, 0], [0.22, 0.22, 0.22], [Math.PI / 2, 0, 0]);
      part(glyph, G.thinRing, P.leaf, [0, 0.82, 0], [0.34, 0.34, 0.34], [Math.PI / 2, 0, 0]);
      break;
    case 'solarPanel':
      part(glyph, G.cyl, P.softInk, [0, 0.2, 0], [0.06, 0.4, 0.06]);
      part(glyph, G.box, 0x4a5f86, [0, 0.46, 0], [0.8, 0.05, 0.56], [-0.5, 0, 0]);
      part(glyph, G.box, C.charge, [0, 0.47, 0.01], [0.74, 0.03, 0.04], [-0.5, 0, 0]);
      part(glyph, G.sphere, C.charge, [0.3, 0.75, -0.2], [0.1, 0.1, 0.1]);
      break;
    case 'batteryWorks':
      part(glyph, G.capsule, C.battery, [-0.2, 0.42, 0], [0.24, 0.5, 0.24]);
      part(glyph, G.capsule, P.clay, [0.2, 0.36, 0], [0.24, 0.38, 0.24]);
      part(glyph, G.cyl, P.ink, [-0.2, 0.84, 0], [0.07, 0.08, 0.07]);
      part(glyph, G.cyl, P.ink, [0.2, 0.68, 0], [0.07, 0.08, 0.07]);
      part(glyph, G.box, P.softInk, [0, 0.06, 0], [0.8, 0.12, 0.45]);
      break;
    case 'powerStation': {
      part(glyph, G.cone, P.ink, [0, 0.25, 0], [0.32, 0.5, 0.32]);
      const core = part(glyph, G.sphere, P.accent, [0, 0.72, 0], [0.34, 0.34, 0.34]);
      core.name = 'powerStation';
      glyph.heartMat = core.material as THREE.MeshLambertMaterial;
      part(glyph, G.thinRing, C.charge, [0, 0.72, 0], [0.52, 0.52, 0.52], [Math.PI / 2 - 0.4, 0, 0.3]);
      break;
    }
    case 'sifter':
      part(glyph, G.cone, P.softInk, [0, 0.55, 0], [0.38, 0.5, 0.38], [Math.PI, 0, 0]);
      part(glyph, G.cyl, P.clay, [0, 0.85, 0], [0.4, 0.08, 0.4]);
      part(glyph, G.cyl, P.ink, [0, 0.18, 0], [0.06, 0.2, 0.06]);
      part(glyph, G.dome, C.silica, [0, 0, 0], [0.34, 0.12, 0.34]);
      break;
    case 'glassworks':
      part(glyph, G.capsule, P.clay, [-0.32, 0.4, 0], [0.12, 0.5, 0.12]);
      part(glyph, G.capsule, P.clay, [0.32, 0.4, 0], [0.12, 0.5, 0.12]);
      part(glyph, G.torus, C.fiber, [0, 0.5, 0], [0.24, 0.24, 0.5]);
      part(glyph, G.box, P.cream, [0, 0.5, 0], [0.43, 0.06, 0.06]).name = 'wheel';
      break;
    case 'workshop':
      part(glyph, G.box, P.clay, [0, 0.2, 0], [0.9, 0.24, 0.55]);
      part(glyph, G.capsule, P.softInk, [-0.3, 0.06, 0], [0.1, 0.06, 0.1]);
      part(glyph, G.capsule, P.softInk, [0.3, 0.06, 0], [0.1, 0.06, 0.1]);
      part(glyph, G.box, C.hardware, [0.1, 0.4, 0], [0.26, 0.16, 0.22]);
      part(glyph, G.torus, C.fiber, [-0.22, 0.38, 0], [0.1, 0.1, 0.1], [Math.PI / 2, 0, 0]);
      break;
    case 'recorder':
      part(glyph, G.sphere, P.softInk, [0, 0.2, 0], [0.24, 0.2, 0.24]);
      part(glyph, G.cone, C.bits, [0, 0.62, 0.05], [0.36, 0.6, 0.36], [Math.PI * 0.85, 0, 0]);
      break;
    case 'editor':
      part(glyph, G.cyl, P.softInk, [0, 0.08, 0], [0.32, 0.16, 0.32]);
      part(glyph, G.knot, C.content, [0, 0.6, 0], [1.1, 1.1, 1.1]);
      break;
    case 'streamer':
      part(glyph, G.cyl, P.softInk, [0, 0.22, 0], [0.07, 0.44, 0.07]);
      part(glyph, G.bowl, P.cream, [0, 0.62, 0.05], [0.42, 0.22, 0.42], [-0.7, 0, 0]);
      part(glyph, G.capsule, P.softInk, [0, 0.72, 0.2], [0.04, 0.22, 0.04], [-0.7, 0, 0]);
      part(glyph, G.sphere, C.streams, [0, 0.84, 0.32], [0.1, 0.1, 0.1]);
      break;
    case 'diver':
      part(glyph, G.capsule, C.copper, [0, 0.5, 0], [0.24, 0.5, 0.24], [0, 0, 0.35]);
      part(glyph, G.torus, P.ink, [0.04, 0.5, 0], [0.26, 0.26, 0.26], [Math.PI / 2, 0, 0]);
      part(glyph, G.sphere, P.deep, [0, 0.08, 0], [0.3, 0.1, 0.3]);
      break;
    case 'cableYard':
      part(glyph, G.box, P.softInk, [0, 0.1, 0], [0.95, 0.2, 0.6]);
      part(glyph, G.arch, P.accent, [0, 0.2, 0], [0.42, 0.55, 0.42]);
      part(glyph, G.sphere, C.copper, [0, 0.82, 0], [0.12, 0.12, 0.12]);
      break;
    case 'neighbor':
      part(glyph, G.sphere, C.streams, [0, 0.28, 0], [0.3, 0.27, 0.3]);
      part(glyph, G.sphere, P.cream, [0, 0.66, 0], [0.17, 0.17, 0.17]);
      part(glyph, G.sphere, P.ink, [0.07, 0.7, 0.14], [0.025, 0.035, 0.02]);
      part(glyph, G.sphere, P.ink, [-0.07, 0.7, 0.14], [0.025, 0.035, 0.02]);
      break;
  }

  if (tier === 2) {
    part(glyph, G.torus, P.accent, [0, 0.04, 0], [0.5, 0.5, 0.25], [Math.PI / 2, 0, 0]);
  }

  // Little pebble stacks beside processors: inputs on the left, outputs on the right.
  if (input) {
    for (let i = 0; i < 3; i++) {
      const g = makeGood(input);
      g.position.set(-0.68, 0.16 + i * 0.22, 0.22);
      g.visible = false;
      glyph.root.add(g);
      glyph.inSlots.push(g);
    }
  }
  if (output) {
    for (let i = 0; i < 3; i++) {
      const g = makeGood(output);
      g.position.set(0.68, 0.16 + i * 0.22, 0.22);
      g.visible = false;
      glyph.root.add(g);
      glyph.outSlots.push(g);
    }
  }
  return glyph;
}

export function makePatchGlyph(kind: PatchKind, seed: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Group();
  const add = (
    geo: THREE.BufferGeometry,
    color: number,
    pos: [number, number, number],
    scale: [number, number, number],
    minWealth = 0,
  ) => {
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color }));
    mesh.position.set(...pos);
    mesh.scale.set(...scale);
    mesh.userData.minWealth = minWealth;
    body.add(mesh);
    return mesh;
  };
  const glowing = (mesh: THREE.Mesh, color: number, k: number) => {
    (mesh.material as THREE.MeshLambertMaterial).emissive = new THREE.Color(color).multiplyScalar(k);
    return mesh;
  };
  const plate = makePlate(PATCH_FAMILY[kind], 0.8);
  plate.name = 'plate';
  plate.material = (plate.material as THREE.MeshLambertMaterial).clone();
  body.name = 'body';
  g.add(plate);
  g.add(body);
  g.userData.plate = plate;
  g.userData.body = body;
  switch (kind) {
    case 'spring': {
      add(G.cyl, 0xf8e3a0, [0, 0.09, 0], [0.55, 0.04, 0.55]);
      const ring = add(G.torus, 0xfff4cc, [0, 0.12, 0], [0.32, 0.32, 0.32]);
      ring.rotation.x = Math.PI / 2;
      ring.userData.ripple = true;
      const sun = glowing(add(G.sphere, GOOD_COLORS.charge, [0, 0.36, 0], [0.22, 0.22, 0.22]), GOOD_COLORS.charge, 0.5);
      sun.name = 'sun';
      sun.userData.bobble = 0;
      sun.userData.baseY = sun.position.y;
      g.userData.sun = sun;
      const rayMins = [0, 0, 0.35, 0.48, 0.62, 0.74, 0.84, 0.92];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const ray = add(
          G.capsule,
          GOOD_COLORS.charge,
          [Math.cos(a) * 0.38, 0.36, Math.sin(a) * 0.38],
          [0.05, 0.1, 0.05],
          rayMins[i],
        );
        ray.rotation.set(0, -a, Math.PI / 2);
      }
      break;
    }
    case 'grove': {
      const mins = [0, 0.32, 0.48, 0.68, 0.85];
      for (let i = 0; i < 5; i++) {
        const a = seed * 0.7 + i * 2.3;
        const spread = 0.1 + i * 0.07;
        const r = 0.2 + ((seed * 17 + i * 13) % 10) * 0.012;
        add(
          G.dome,
          i % 2 ? 0xc99a55 : 0xe2b86e,
          [Math.cos(a) * spread, 0.07, Math.sin(a) * spread],
          [r + 0.12, r * 1.2, r + 0.12],
          mins[i],
        );
      }
      const spark = add(G.sphere, 0xfff8e0, [0, 0.42, 0], [0.05, 0.05, 0.05], 0.5);
      spark.userData.twinkle = 0;
      break;
    }
    case 'wellspring': {
      add(G.cyl, 0xa99bd8, [0, 0.09, 0], [0.5, 0.04, 0.5]);
      const mins = [0, 0.34, 0.5, 0.68, 0.86];
      for (let i = 0; i < 5; i++) {
        const a = seed * 0.6 + i * 1.55;
        const d = add(
          G.sphere,
          i % 2 ? GOOD_COLORS.content : GOOD_COLORS.bits,
          [Math.cos(a) * (0.16 + i * 0.03), 0.28 + i * 0.06, Math.sin(a) * (0.16 + i * 0.03)],
          [0.1 + i * 0.008, 0.1 + i * 0.008, 0.1 + i * 0.008],
          mins[i],
        );
        d.userData.bobble = i;
        d.userData.baseY = d.position.y;
      }
      break;
    }
    case 'shell': {
      const cones: {
        pos: [number, number, number];
        scale: [number, number, number];
        rot: number;
        color: number;
        min: number;
      }[] = [
        { pos: [0, 0.28, 0], scale: [0.2, 0.52, 0.2], rot: 0.15, color: GOOD_COLORS.copper, min: 0 },
        { pos: [-0.22, 0.24, 0.08], scale: [0.16, 0.4, 0.16], rot: 0.4, color: 0xe8a77a, min: 0.36 },
        { pos: [0.22, 0.22, 0.1], scale: [0.14, 0.36, 0.14], rot: -0.45, color: GOOD_COLORS.copper, min: 0.52 },
        { pos: [0.06, 0.2, -0.24], scale: [0.12, 0.3, 0.12], rot: -0.15, color: 0xe8a77a, min: 0.7 },
        { pos: [-0.08, 0.18, 0.26], scale: [0.11, 0.26, 0.11], rot: 0.55, color: GOOD_COLORS.copper, min: 0.86 },
      ];
      for (const c of cones) {
        const m = add(G.cone, c.color, c.pos, c.scale, c.min);
        m.rotation.z = c.rot;
        m.userData.glint = c.rot * 8 + seed;
      }
      break;
    }
  }
  g.add(makeShadow(1.2, 0.075));
  return g;
}

/** Fat patches sit bigger and show more lumps; thin ones shrink toward a trickle. */
export function updatePatchGlyph(g: THREE.Group, wealth: number): void {
  const plate = g.userData.plate as THREE.Mesh | undefined;
  const body = g.userData.body as THREE.Group | undefined;
  if (!plate || !body) return;
  const r = 0.52 + wealth * 0.38;
  plate.scale.set(r, 1, r);
  body.scale.set(0.86 + wealth * 0.2, 0.6 + wealth * 0.42, 0.86 + wealth * 0.2);
  body.traverse((o) => {
    if (o.userData.minWealth !== undefined) o.visible = wealth >= (o.userData.minWealth as number);
  });
  const sun = g.userData.sun as THREE.Mesh | undefined;
  if (sun) {
    (sun.material as THREE.MeshLambertMaterial).emissive
      .setHex(GOOD_COLORS.charge)
      .multiplyScalar(0.18 + wealth * 0.42);
  }
}

export function makeCrew(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.name = 'body';
  const add = (
    geo: THREE.BufferGeometry,
    color: number,
    pos: [number, number, number],
    scale: [number, number, number],
  ) => {
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color }));
    mesh.position.set(...pos);
    mesh.scale.set(...scale);
    body.add(mesh);
    return mesh;
  };
  add(G.sphere, GOOD_COLORS.streams, [0, 0.28, 0], [0.22, 0.2, 0.22]);
  add(G.sphere, PALETTE.cream, [0, 0.54, 0], [0.13, 0.13, 0.13]);
  add(G.sphere, PALETTE.ink, [0.05, 0.57, 0.11], [0.02, 0.028, 0.016]);
  add(G.sphere, PALETTE.ink, [-0.05, 0.57, 0.11], [0.02, 0.028, 0.016]);
  add(G.capsule, PALETTE.cream, [0.2, 0.29, 0.07], [0.096, 0.112, 0.096]).name = 'arm';
  add(G.dome, PALETTE.clay, [0, 0.63, 0], [0.15, 0.08, 0.15]);
  add(G.cyl, PALETTE.clay, [0, 0.62, 0.04], [0.16, 0.024, 0.16]);
  const phone = new THREE.Mesh(G.box, new THREE.MeshLambertMaterial({ color: PALETTE.ink }));
  phone.name = 'phone';
  phone.scale.set(0.07, 0.12, 0.018);
  phone.position.set(0.14, 0.5, 0.16);
  phone.rotation.z = -0.4;
  phone.visible = false;
  body.add(phone);
  const charge = new THREE.Mesh(G.box, new THREE.MeshBasicMaterial({ color: GOOD_COLORS.streams }));
  charge.scale.set(0.75, 0.81, 0.18);
  charge.position.set(0, 0.01, 0.55);
  phone.add(charge);
  g.add(body);
  g.add(makeShadow(0.55));
  g.userData.body = body;
  g.userData.phone = phone;
  g.userData.arm = body.getObjectByName('arm');
  return g;
}

/** Haulers use the same glyph as job-site crew. */
export function makeCarrier(): THREE.Group {
  return makeCrew();
}

const junctionMat = new THREE.MeshLambertMaterial({ color: PALETTE.softInk });
const junctionCoreMat = new THREE.MeshLambertMaterial({ color: PALETTE.cream });
export function makeJunction(): THREE.Group {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(G.torus, junctionMat);
  ring.scale.set(0.24, 0.24, 0.24);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.06;
  g.add(ring);
  const core = new THREE.Mesh(G.sphere, junctionCoreMat);
  core.scale.set(0.15, 0.09, 0.15);
  core.position.y = 0.06;
  g.add(core);
  return g;
}

export const SHARED = G;
