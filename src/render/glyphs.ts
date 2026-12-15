import { paintedSurface, translucentOverlay } from './materials';
import { SCENE_PALETTES } from '../design/pigments';
import { DIMENSIONS, MODEL_COLORS, VIEW, ILLUMINATION } from '../design/scene';
import { group, piece, ball, milk, mint } from './kit';
import { build } from './architecture';
export { cargo as makeGood, character as makeCrew, node as makeJunction } from './props';
import * as THREE from 'three';
import {
  patchGrade,
  PATCH_WEALTH_FLOOR,
  BUILDING_FAMILY,
  type BuildingKind,
  type Family,
  type PatchKind,
} from '../defs';
import { FAMILY_COLORS } from '../palette';

const pigment = SCENE_PALETTES.glyphs;

const G = {
  sphere: new THREE.SphereGeometry(1, ...VIEW.silhouetteSphere),
  dome: new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
  cyl: new THREE.CylinderGeometry(1, 1, 1, VIEW.silhouetteCylinder),
  torus: new THREE.TorusGeometry(1, 0.22, 10, 32),
  thinRing: new THREE.TorusGeometry(1, 0.06, 8, 48),
  box: new THREE.BoxGeometry(1, 1, 1),
};

export interface Glyph {
  family: Family;
  root: THREE.Group;
  body: THREE.Group;
  mats: { m: THREE.MeshLambertMaterial; base: THREE.Color }[];

  inSlots: THREE.Group[];
  outSlots: THREE.Group[];
}

let shadowTex: THREE.Texture | null = null;
function shadowTexture(): THREE.Texture {
  if (shadowTex) return shadowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
  g.addColorStop(0, ILLUMINATION.shadowCenter);
  g.addColorStop(1, ILLUMINATION.shadowEdge);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  shadowTex = new THREE.CanvasTexture(c);
  return shadowTex;
}

const shadowGeo = new THREE.PlaneGeometry(1, 1);
const shadowMat = translucentOverlay(1);

export function makeShadow(size: number, y = 0.01): THREE.Mesh {
  if (!shadowMat.map) shadowMat.map = shadowTexture();
  const m = new THREE.Mesh(shadowGeo, shadowMat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.scale.set(size, size, 1);
  m.renderOrder = 1;
  return m;
}

const plateGeo = new THREE.CylinderGeometry(1, 1.04, DIMENSIONS.plateHeight, 40);
const plateMats = new Map<Family, THREE.MeshLambertMaterial>();
/** Color-code each building foundation by production family. */
function makePlate(family: Family, radius: number): THREE.Mesh {
  let m = plateMats.get(family);
  if (!m) plateMats.set(family, (m = paintedSurface(FAMILY_COLORS[family])));
  const plate = new THREE.Mesh(plateGeo, m);
  plate.scale.set(radius, 1, radius);
  plate.position.y = DIMENSIONS.plateHeight / 2;
  return plate;
}

export function makeBuildingGlyph(kind: BuildingKind, tier: 1 | 2 | 3): Glyph {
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
    const plate = makePlate(family, kind === 'hub' ? DIMENSIONS.hubPlateRadius : DIMENSIONS.plateRadius);
    plate.name = 'plate';
    glyph.root.add(plate);
  }
  glyph.root.add(
    makeShadow(kind === 'hub' ? DIMENSIONS.hubShadowWidth : DIMENSIONS.shadowWidth, DIMENSIONS.shadowHeight),
  );
  glyph.body.name = 'body';
  glyph.body.position.y = kind === 'neighbor' ? 0 : DIMENSIONS.plateHeight;
  glyph.root.add(glyph.body);
  build(glyph.body, kind, tier);
  return glyph;
}

export function makePatchGlyph(kind: PatchKind, seed: number) {
  const g = new THREE.Group(),
    body = group(g, 'body'),
    extra = group(body, 'medium'),
    rich = group(body, 'rich');
  body.rotation.y = (seed - 3) * 0.04;
  const quartz = kind === 'grove';
  function vein(parent: THREE.Group, x: number, z: number, h: number, lean: number) {
    const v = group(parent, 'vein', x, 0.1, z);
    v.rotation.z = lean;
    const r = h * 0.23;
    piece(v, 'hex', quartz ? pigment.quartz : pigment.copper, 0, h * 0.48, 0, r, h, 0.95 * r);
    piece(v, 'hex', quartz ? milk : pigment.copperEdge, 0, h, 0, r, 0.08, r);
    piece(v, 'funnel', quartz ? pigment.quartzTip : pigment.copperTip, 0, h + 0.09, 0, r, 0.17, r, Math.PI);
  }
  if (quartz) {
    for (const [i, [x, y, z, w, h, c]] of [
      [0, 0, 0, 0.72, 0.22, pigment.sandShade],
      [-0.14, 0.09, -0.11, 0.54, 0.41, pigment.sandLight],
      [0.2, 0.09, 0.17, 0.47, 0.24, pigment.sandCrest],
      [-0.29, 0.09, 0.33, 0.32, 0.14, pigment.sandMid],
    ].entries()) {
      piece([body, rich, extra, body][i], 'dome', c, x, y, z, w, h, w * 0.73, 0, 0.35, -0.08);
    }
    vein(extra, 0.28, -0.11, 0.57, -0.31);
    vein(rich, 0.46, 0.08, 0.32, -0.59);
    vein(body, 0.1, 0.02, 0.32, 0.23);
  } else if (kind === 'spring') {
    const sun = group(body, 'float', 0, 0.69);
    sun.rotation.x = -0.81;
    ball(sun, pigment.sun, 0, 0, 0, 0.29).material.emissive.setHex(MODEL_COLORS.sunGlow);
    for (const [grade, count] of [
      ['thin', 4],
      ['okay', 6],
      ['rich', 8],
    ] as const) {
      const rays = group(sun, 'rays_' + grade);
      for (let i = 0; i < count; i++) {
        const a = (i * 2 * Math.PI) / count;
        piece(rays, 'box', pigment.ray, 0.455 * Math.sin(a), 0.455 * Math.cos(a), 0, 0.093, 0.18, 0.09, 0, 0, -a);
      }
    }
  } else {
    const pool = kind === 'wellspring';
    piece(body, 'ball', pool ? pigment.pool : pigment.ore, 0, 0.07, 0, 0.61, 0.16, 0.55);
    for (let i = 0; i < 9; i++) {
      const a = (i * 2 * Math.PI) / 9;
      piece(
        body,
        'hex',
        (pool ? [pigment.poolShade, pigment.poolLight] : [pigment.oreShade, pigment.oreLight])[i % 2],
        0.5 * Math.cos(a),
        0.08,
        0.45 * Math.sin(a),
        0.19,
        0.16 + 0.1 * (i % 3),
        0.16,
        0.15,
        a,
        0.14,
      );
    }
    if (pool) {
      const bulb = group(body, 'float', 0, 0.71);
      const sparks = group(bulb, 'mediumSparks');
      const glow = group(bulb, 'richGlow');
      bulb.rotation.x = -0.72;
      piece(bulb, 'cyl', pigment.socket, 0, -0.29, 0, 0.135, 0.23, 0.135);
      for (const y of [-0.24, -0.32]) piece(bulb, 'cyl', pigment.thread, 0, y, 0, 0.146, 0.037, 0.146);
      piece(bulb, 'funnel', pigment.neck, 0, -0.075, 0, 0.26, 0.25, 0.26);
      ball(bulb, pigment.bulb, 0, 0.125, 0, 0.292).material.emissive.setHex(MODEL_COLORS.ideaGlow);
      for (const sign of [-1, 1]) {
        piece(glow, 'box', pigment.glow, sign * 0.23, 0.495, 0, 0.064, 0.16, 0.065, 0, 0, -sign * 0.55);
        piece(glow, 'box', pigment.glow, sign * 0.43, 0.08, 0, 0.061, 0.125, 0.06, 0, 0, sign * 1.48);
        piece(bulb, 'box', pigment.filament, sign * 0.056, 0.059, 0.283, 0.035, 0.18, 0.032, 0, 0, -sign * 0.46);
        piece(sparks, 'box', pigment.glow, sign * 0.38, 0.31, 0, 0.057, 0.136, 0.062, 0, 0, -sign * 1.12);
      }
      piece(bulb, 'box', pigment.filament, 0, -0.037, 0.246, 0.043, 0.138, 0.043, 0.54);
      piece(sparks, 'box', pigment.glow, 0, 0.535, 0, 0.059, 0.132, 0.062);
    } else {
      vein(rich, -0.1, -0.15, 0.83, 0.14);
      vein(rich, 0.09, 0.27, 0.37, -0.15);
      vein(extra, 0.16, 0.03, 0.56, -0.47);
      vein(body, -0.16, 0.07, 0.44, 0.45);
      for (const s of [-1, 1]) piece(body, 'ball', mint, s * 0.21, 0.24, 0.34, 0.06, 0.23, 0.06, 0, 0, -s * 0.49);
    }
  }
  g.add(makeShadow(DIMENSIONS.shadowWidth, DIMENSIONS.shadowHeight));
  return g;
}

// The inspector and visible layers share the same thresholds. Glyphs shrink
// with wealth and are removed from the scene once the outcrop is exhausted.
export function updatePatchGlyph(g: THREE.Group, wealth: number, t = 0) {
  const body = (g.userData.body ??= g.getObjectByName('body'));
  if (!body) return;
  const pivot = (g.userData.float ??= body.getObjectByName('float') ?? false);
  if (g.userData.wealth !== wealth) {
    g.userData.wealth = wealth;
    const grade = patchGrade(wealth);
    const amount = THREE.MathUtils.clamp((wealth - PATCH_WEALTH_FLOOR) / (1 - PATCH_WEALTH_FLOOR), 0, 1);
    body.scale.setScalar(DIMENSIONS.resourceBase + DIMENSIONS.resourceGrowth * amount);
    if (g.userData.grade !== grade) {
      g.userData.grade = grade;
      body.traverse((o: THREE.Object3D) => {
        if (o.name.startsWith('rays_')) o.visible = o.name === 'rays_' + grade;
        if (o.name.startsWith('medium')) o.visible = grade !== 'thin';
        if (o.name.startsWith('rich')) o.visible = grade === 'rich';
      });
    }
    if (pivot)
      pivot.scale.setScalar(
        grade === 'rich' ? DIMENSIONS.resourceRich : grade === 'okay' ? 1 : DIMENSIONS.resourceThin,
      );
  }
  if (pivot) pivot.position.y = 0.71 + 0.045 * Math.sin(t * 1.8 + g.position.x);
}
export const SHARED = G;
