import * as THREE from 'three';
import type { BuildingKind, Good, PatchKind } from '../defs';
import { GOOD_COLORS, PALETTE } from '../palette';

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

export function makeShadow(size: number): THREE.Mesh {
  if (!shadowMat.map) shadowMat.map = shadowTexture();
  const m = new THREE.Mesh(shadowGeo, shadowMat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.01;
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
    if (good === 'glow' || good === 'ember' || good === 'comfort') {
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
    case 'fiber':
    case 'murmur':
      geo = G.capsule;
      s = [0.16, 0.1, 0.16];
      break;
    case 'thread':
      geo = G.torus;
      s = [0.09, 0.09, 0.09];
      break;
    case 'fittings':
      geo = G.box;
      s = [0.2, 0.13, 0.17];
      break;
    case 'ember':
      s = [0.12, 0.09, 0.12];
      break;
    case 'pearl':
      s = [0.1, 0.1, 0.1];
      break;
  }
  const mesh = new THREE.Mesh(geo, goodMat(good));
  mesh.scale.set(...s);
  mesh.userData.baseScale = s;
  return mesh;
}

export function makeBuildingGlyph(kind: BuildingKind, tier: 1 | 2, input?: Good, output?: Good): Glyph {
  const glyph: Glyph = {
    root: new THREE.Group(),
    body: new THREE.Group(),
    mats: [],
    inSlots: [],
    outSlots: [],
  };
  glyph.root.add(makeShadow(kind === 'nest' ? 1.9 : 1.4));
  glyph.root.add(glyph.body);
  const P = PALETTE;
  const C = GOOD_COLORS;

  switch (kind) {
    case 'nest':
      part(glyph, G.dome, P.clay, [0, 0, 0], [0.68, 0.62, 0.68]);
      part(glyph, G.torus, P.cream, [0, 0.62, 0], [0.22, 0.22, 0.22], [Math.PI / 2, 0, 0]);
      part(glyph, G.sphere, P.accent, [0, 0.66, 0], [0.1, 0.1, 0.1]);
      part(glyph, G.dome, P.ink, [0.28, 0.0, 0.52], [0.16, 0.24, 0.1]);
      break;
    case 'store':
      part(glyph, G.cyl, P.softInk, [0, 0.25, 0], [0.46, 0.5, 0.46]);
      part(glyph, G.cyl, P.cream, [0, 0.54, 0], [0.52, 0.08, 0.52]);
      part(glyph, G.sphere, P.cream, [0, 0.62, 0], [0.12, 0.08, 0.12]);
      break;
    case 'lodging':
      part(glyph, G.sphere, P.clay, [0, 0.32, 0], [0.36, 0.32, 0.36]);
      part(glyph, G.sphere, P.cream, [0, 0.76, 0], [0.24, 0.22, 0.24]);
      part(glyph, G.sphere, P.clayLight, [0.3, 0.2, 0.2], [0.16, 0.16, 0.16]);
      break;
    case 'gatherer':
      part(glyph, G.bowl, P.cream, [0, 0.4, 0], [0.42, 0.36, 0.42]);
      part(glyph, G.cyl, P.softInk, [0, 0.08, 0], [0.12, 0.16, 0.12]);
      part(glyph, G.sphere, C.glow, [0, 0.46, 0], [0.18, 0.18, 0.18]);
      break;
    case 'kiln':
      part(glyph, G.cyl, P.clay, [0, 0.35, 0], [0.42, 0.7, 0.42]);
      part(glyph, G.cone, P.clay, [0, 0.82, 0], [0.32, 0.26, 0.32]);
      part(glyph, G.torus, C.ember, [0, 0.98, 0], [0.12, 0.12, 0.12], [Math.PI / 2, 0, 0]);
      break;
    case 'heart': {
      part(glyph, G.cyl, P.ink, [0, 0.08, 0], [0.3, 0.16, 0.3]);
      const core = part(glyph, G.sphere, P.accent, [0, 0.55, 0], [0.42, 0.42, 0.42]);
      glyph.heartMat = core.material as THREE.MeshLambertMaterial;
      break;
    }
    case 'picker':
      part(glyph, G.capsule, P.leafDark, [0, 0.4, 0], [0.12, 0.5, 0.12]);
      part(glyph, G.sphere, P.leaf, [0.22, 0.6, 0], [0.22, 0.1, 0.14], [0, 0, 0.5]);
      part(glyph, G.sphere, P.leaf, [-0.22, 0.75, 0], [0.22, 0.1, 0.14], [0, 0, -0.5]);
      part(glyph, G.sphere, C.fiber, [0, 0.95, 0], [0.14, 0.14, 0.14]);
      break;
    case 'loom':
      part(glyph, G.capsule, P.clay, [-0.32, 0.4, 0], [0.12, 0.5, 0.12]);
      part(glyph, G.capsule, P.clay, [0.32, 0.4, 0], [0.12, 0.5, 0.12]);
      part(glyph, G.torus, C.thread, [0, 0.5, 0], [0.24, 0.24, 0.5]);
      break;
    case 'bench':
      part(glyph, G.box, P.clay, [0, 0.2, 0], [0.9, 0.24, 0.55]);
      part(glyph, G.capsule, P.softInk, [-0.3, 0.06, 0], [0.1, 0.06, 0.1]);
      part(glyph, G.capsule, P.softInk, [0.3, 0.06, 0], [0.1, 0.06, 0.1]);
      part(glyph, G.box, C.fittings, [0.1, 0.4, 0], [0.26, 0.16, 0.22]);
      part(glyph, G.torus, C.thread, [-0.22, 0.38, 0], [0.1, 0.1, 0.1], [Math.PI / 2, 0, 0]);
      break;
    case 'listener':
      part(glyph, G.sphere, P.softInk, [0, 0.2, 0], [0.24, 0.2, 0.24]);
      part(glyph, G.cone, C.whisper, [0, 0.62, 0.05], [0.36, 0.6, 0.36], [Math.PI * 0.85, 0, 0]);
      break;
    case 'weaver':
      part(glyph, G.cyl, P.softInk, [0, 0.08, 0], [0.32, 0.16, 0.32]);
      part(glyph, G.knot, C.murmur, [0, 0.6, 0], [1.1, 1.1, 1.1]);
      break;
    case 'hearth':
      part(glyph, G.dome, C.comfort, [0, 0, 0], [0.55, 0.62, 0.55]);
      part(glyph, G.sphere, P.accent, [0, 0.22, 0.42], [0.16, 0.16, 0.12]);
      part(glyph, G.sphere, P.cream, [0, 0.66, 0], [0.12, 0.12, 0.12]);
      break;
    case 'diver':
      part(glyph, G.capsule, C.pearl, [0, 0.5, 0], [0.24, 0.5, 0.24], [0, 0, 0.35]);
      part(glyph, G.torus, P.ink, [0.04, 0.5, 0], [0.26, 0.26, 0.26], [Math.PI / 2, 0, 0]);
      part(glyph, G.sphere, P.deep, [0, 0.08, 0], [0.3, 0.1, 0.3]);
      break;
    case 'spanworks':
      part(glyph, G.box, P.softInk, [0, 0.1, 0], [0.95, 0.2, 0.6]);
      part(glyph, G.arch, P.accent, [0, 0.2, 0], [0.42, 0.55, 0.42]);
      part(glyph, G.sphere, C.pearl, [0, 0.82, 0], [0.12, 0.12, 0.12]);
      break;
    case 'neighbor':
      part(glyph, G.sphere, C.comfort, [0, 0.28, 0], [0.3, 0.27, 0.3]);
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
      g.position.set(-0.62, 0.1 + i * 0.17, 0.12);
      g.visible = false;
      glyph.root.add(g);
      glyph.inSlots.push(g);
    }
  }
  if (output) {
    for (let i = 0; i < 3; i++) {
      const g = makeGood(output);
      g.position.set(0.62, 0.1 + i * 0.17, 0.12);
      g.visible = false;
      glyph.root.add(g);
      glyph.outSlots.push(g);
    }
  }
  return glyph;
}

export function makePatchGlyph(kind: PatchKind, seed: number): THREE.Group {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, color: number, pos: [number, number, number], scale: [number, number, number]) => {
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color }));
    mesh.position.set(...pos);
    mesh.scale.set(...scale);
    g.add(mesh);
    return mesh;
  };
  const P = PALETTE;
  switch (kind) {
    case 'spring': {
      add(G.cyl, 0x9cc5cf, [0, 0.02, 0], [0.6, 0.05, 0.6]);
      const ring = add(G.torus, 0xd6ecef, [0, 0.06, 0], [0.32, 0.32, 0.32]);
      ring.rotation.x = Math.PI / 2;
      ring.userData.ripple = true;
      add(G.sphere, GOOD_COLORS.glow, [0.12, 0.1, -0.1], [0.08, 0.08, 0.08]);
      break;
    }
    case 'grove':
      for (let i = 0; i < 3; i++) {
        const a = seed + i * 2.1;
        const x = Math.cos(a) * 0.32;
        const z = Math.sin(a) * 0.32;
        const h = 0.4 + ((seed * (i + 3)) % 1) * 0.25;
        add(G.capsule, P.leafDark, [x, h * 0.4, z], [0.06, h * 0.6, 0.06]);
        add(G.sphere, i === 1 ? P.leafDark : P.leaf, [x, h + 0.12, z], [0.24, 0.22, 0.24]);
      }
      break;
    case 'wellspring':
      for (let i = 0; i < 3; i++) {
        const a = seed + i * 2.1;
        const d = add(
          G.sphere,
          i % 2 ? GOOD_COLORS.murmur : GOOD_COLORS.whisper,
          [Math.cos(a) * 0.28, 0.22 + i * 0.05, Math.sin(a) * 0.28],
          [0.13, 0.2, 0.13],
        );
        d.userData.bobble = i;
      }
      break;
    case 'shell':
      add(G.cone, GOOD_COLORS.pearl, [-0.15, 0.16, 0], [0.16, 0.32, 0.16]).rotation.z = 0.6;
      add(G.cone, 0xeadfd2, [0.18, 0.12, 0.12], [0.12, 0.24, 0.12]).rotation.z = -0.8;
      add(G.sphere, GOOD_COLORS.pearl, [0.05, 0.06, -0.2], [0.09, 0.06, 0.09]);
      break;
  }
  g.add(makeShadow(1.1));
  return g;
}

export function makeCarrier(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(G.capsule, new THREE.MeshLambertMaterial({ color: PALETTE.ink }));
  body.scale.set(0.24, 0.2, 0.24);
  body.position.y = 0.2;
  g.add(body);
  const band = new THREE.Mesh(G.torus, new THREE.MeshLambertMaterial({ color: PALETTE.cream }));
  band.scale.set(0.12, 0.12, 0.12);
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.26;
  g.add(band);
  const shadow = makeShadow(0.5);
  g.add(shadow);
  g.userData.body = body;
  g.userData.band = band;
  return g;
}

const junctionMat = new THREE.MeshLambertMaterial({ color: PALETTE.ink });
const junctionPostMat = new THREE.MeshLambertMaterial({ color: PALETTE.cream });
export function makeJunction(): THREE.Group {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(G.torus, junctionMat);
  ring.scale.set(0.26, 0.26, 0.26);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.05;
  g.add(ring);
  const post = new THREE.Mesh(G.cyl, junctionPostMat);
  post.scale.set(0.05, 0.3, 0.05);
  post.position.set(0, 0.15, -0.26);
  g.add(post);
  return g;
}

export const SHARED = G;
