import { ARCHIPELAGO } from '../config/islands';
import { SCENE_PALETTES } from '../design/pigments';
import { DIMENSIONS } from '../design/scene';
import * as THREE from 'three';
import { PALETTE, css } from '../palette';
import type { World, Tile } from '../sim/world';
import { worldVec } from './coordinates';
import { fromWorld, hkey, toWorld } from '../hex';
import { makePatchGlyph, updatePatchGlyph } from './prefabs';

const pigment = SCENE_PALETTES.terrain;

/** Pointy-top hex corner offsets (circumradius 1). */
const CORNERS: readonly { x: number; z: number }[] = Array.from({ length: 6 }, (_, i) => {
  const a = (Math.PI / 180) * (60 * i - 30);
  return { x: Math.cos(a), z: Math.sin(a) };
});

function waterTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(266, 250, 2, 266, 250, 95);
  g.addColorStop(0, css(SCENE_PALETTES.water.lagoon));
  g.addColorStop(0.28, css(SCENE_PALETTES.water.shelf));
  g.addColorStop(0.62, css(SCENE_PALETTES.water.channel));
  g.addColorStop(1, css(SCENE_PALETTES.water.deep));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function meadowMaterial(): THREE.MeshLambertMaterial {
  const white = { color: SCENE_PALETTES.neutral.white };
  // Sample the meadow in world space so neighboring tiles share one pattern.
  const meadow = new THREE.MeshLambertMaterial({ ...white, vertexColors: true });
  meadow.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 meadowPos;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n meadowPos = (modelMatrix * vec4(transformed, 1.)).xz;',
      );
    shader.fragmentShader =
      'varying vec2 meadowPos;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 p = meadowPos + .28 * sin(meadowPos.yx * 2.3);
        float light = sin(p.x*.86 + p.y*.35) * cos(p.y*1.23) + .32*sin(dot(p,vec2(3.6,-2.3)));
        diffuseColor.rgb *= 1. + vec3(.094,.052,.085) * light;`,
      );
  };
  return meadow;
}

/** Display height for a tile center. Sim height stays discrete; the mesh blends corners. */
export function surfaceY(tile: Pick<Tile, 'height'> | undefined): number {
  if (!tile || tile.height <= 0) return DIMENSIONS.groundY;
  return DIMENSIONS.groundY + tile.height * DIMENSIONS.riseLift;
}

/**
 * Displayed ground height at a world point, matching the land mesh: a rise slopes
 * from its center down to flat ground, and shared edges between rises stay high.
 */
export function terrainHeightAt(world: World, x: number, z: number): number {
  const tile = world.tile(fromWorld(x, z));
  if (!tile || tile.land < 0) return DIMENSIONS.groundY;
  const c = toWorld(tile);
  const dx = x - c.x;
  const dz = z - c.z;
  if (dx * dx + dz * dz < 1e-8) return surfaceY(tile);
  // Ring vertex k (0..11) sits at angle -30° + k*30°: even k are corners, odd k edge midpoints.
  let sector = Math.floor(((Math.atan2(dz, dx) + Math.PI / 6) / (Math.PI / 6) + 12) % 12);
  if (sector === 12) sector = 0;
  const ring = (k: number) => {
    const i = Math.floor(k / 2) % 6;
    const a = CORNERS[i];
    const b = CORNERS[(i + 1) % 6];
    const across = (p: { x: number; z: number }, q: { x: number; z: number }) =>
      world.tile(fromWorld(c.x + p.x + q.x, c.z + p.z + q.z));
    const risen = (n: Tile | undefined) => !!n && n.land >= 0 && n.height > 0;
    if (k % 2 === 0) {
      const n1 = across(CORNERS[(i + 5) % 6], a);
      const n2 = across(a, b);
      if (tile.height > 0 && risen(n1) && risen(n2)) return (surfaceY(tile) + surfaceY(n1) + surfaceY(n2)) / 3;
      return DIMENSIONS.groundY;
    }
    const n = across(a, b);
    if (tile.height > 0 && risen(n)) return (surfaceY(tile) + surfaceY(n)) / 2;
    return DIMENSIONS.groundY;
  };
  const at = (k: number) => {
    const i = Math.floor(k / 2) % 6;
    const a = CORNERS[i];
    const b = CORNERS[(i + 1) % 6];
    return k % 2 === 0 ? { x: c.x + a.x, z: c.z + a.z } : { x: c.x + (a.x + b.x) / 2, z: c.z + (a.z + b.z) / 2 };
  };
  const A = at(sector);
  const B = at((sector + 1) % 12);
  const yA = ring(sector);
  const yB = ring((sector + 1) % 12);
  const denom = (B.z - c.z) * (A.x - c.x) + (c.x - B.x) * (A.z - c.z) || 1;
  const wA = ((B.z - c.z) * dx + (c.x - B.x) * dz) / denom;
  const wB = ((c.z - A.z) * dx + (A.x - c.x) * dz) / denom;
  return (1 - wA - wB) * surfaceY(tile) + wA * yA + wB * yB;
}

function cornerKey(x: number, z: number): string {
  return `${Math.round(x * 1000)}:${Math.round(z * 1000)}`;
}

export class Terrain {
  readonly cameraBounds = new THREE.Box3();
  private land!: THREE.Mesh;
  private skirts!: THREE.Mesh;
  private beach!: THREE.InstancedMesh;
  private shallows!: THREE.InstancedMesh;
  /** Land-mesh vertex indices per hex: center then six ring corners. */
  private hexVerts = new Map<number, number[]>();
  private patches: THREE.Group[] = [];

  constructor(
    private scene: THREE.Scene,
    private world: World,
  ) {
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(560, 560),
      new THREE.MeshLambertMaterial({ map: waterTexture() }),
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(30, -0.36, 0);
    this.scene.add(water);

    this.buildGround();
  }

  private biomeColor(tile: Tile, out: THREE.Color): THREE.Color {
    const biome = [PALETTE.land, PALETTE.landFar, pigment.dune, pigment.meadow, pigment.clay];
    const land = this.world.lands[tile.land];
    const base = land?.reached ? (biome[tile.land] ?? PALETTE.landFar) : PALETTE.landHaze;
    return out.set(base);
  }

  private buildGround(): void {
    const tiles = [...this.world.tiles.values()].filter((t) => t.land >= 0);
    const shore = tiles.filter((t) => this.world.isShore(t));

    // Corners (shared by up to 3 hexes) and edge midpoints (up to 2) only lift
    // when every touching hex is a rise. Flat hexes stay at groundY everywhere,
    // while multi-hex rise clusters bridge smoothly into ridges without pillars.
    const cornerY = new Map<string, { sum: number; n: number; minH: number }>();
    const midY = new Map<string, { sum: number; n: number; minH: number }>();
    const cornerBiome = new Map<string, { r: number; g: number; b: number; n: number }>();
    const tmp = new THREE.Color();
    const record = (
      map: Map<string, { sum: number; n: number; minH: number }>,
      x: number,
      z: number,
      y: number,
      h: number,
    ) => {
      const key = cornerKey(x, z);
      const slot = map.get(key) ?? { sum: 0, n: 0, minH: h };
      slot.sum += y;
      slot.n++;
      if (h < slot.minH) slot.minH = h;
      map.set(key, slot);
      const tint = cornerBiome.get(key) ?? { r: 0, g: 0, b: 0, n: 0 };
      tint.r += tmp.r;
      tint.g += tmp.g;
      tint.b += tmp.b;
      tint.n++;
      cornerBiome.set(key, tint);
    };
    for (const t of tiles) {
      const c = toWorld(t);
      const y = surfaceY(t);
      this.biomeColor(t, tmp);
      for (let i = 0; i < 6; i++) {
        const a = CORNERS[i];
        const b = CORNERS[(i + 1) % 6];
        record(cornerY, c.x + a.x, c.z + a.z, y, t.height);
        record(midY, c.x + (a.x + b.x) * 0.5, c.z + (a.z + b.z) * 0.5, y, t.height);
      }
    }
    const sampleY = (
      map: Map<string, { sum: number; n: number; minH: number }>,
      need: number,
      x: number,
      z: number,
    ) => {
      const slot = map.get(cornerKey(x, z));
      if (!slot || slot.n < need || slot.minH <= 0) return DIMENSIONS.groundY;
      return slot.sum / slot.n;
    };
    const avgTint = (x: number, z: number, out: THREE.Color) => {
      const slot = cornerBiome.get(cornerKey(x, z));
      if (!slot || !slot.n) return out.set(PALETTE.land);
      return out.setRGB(slot.r / slot.n, slot.g / slot.n, slot.b / slot.n);
    };

    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const pushVert = (x: number, y: number, z: number, color: THREE.Color) => {
      const i = positions.length / 3;
      positions.push(x, y, z);
      colors.push(color.r, color.g, color.b);
      return i;
    };

    const clay = new THREE.Color(pigment.clay);
    for (const t of tiles) {
      const c = toWorld(t);
      this.cameraBounds.expandByPoint(worldVec(t));
      this.biomeColor(t, tmp);
      const cy = surfaceY(t);
      if (t.height > 0) tmp.lerp(clay, 0.22);
      const center = pushVert(c.x, cy, c.z, tmp);
      const ring: number[] = [];
      for (let i = 0; i < 6; i++) {
        const a = CORNERS[i];
        const b = CORNERS[(i + 1) % 6];
        const cx = c.x + a.x;
        const cz = c.z + a.z;
        const y0 = sampleY(cornerY, 3, cx, cz);
        avgTint(cx, cz, tmp);
        if (Math.abs(y0 - cy) > 0.08) tmp.lerp(clay, Math.min(0.55, Math.abs(y0 - cy) * 1.2));
        ring.push(pushVert(cx, y0, cz, tmp));

        const mx = c.x + (a.x + b.x) * 0.5;
        const mz = c.z + (a.z + b.z) * 0.5;
        const y1 = sampleY(midY, 2, mx, mz);
        avgTint(mx, mz, tmp);
        if (Math.abs(y1 - cy) > 0.08) tmp.lerp(clay, Math.min(0.55, Math.abs(y1 - cy) * 1.2));
        ring.push(pushVert(mx, y1, mz, tmp));
      }
      this.hexVerts.set(hkey(t.q, t.r), [center, ...ring]);
      // Wind so tops face +Y (Three.js front faces are CCW when viewed from above).
      for (let i = 0; i < 12; i++) indices.push(center, ring[(i + 1) % 12], ring[i]);
    }

    const landGeo = new THREE.BufferGeometry();
    landGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    landGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    landGeo.setIndex(indices);
    landGeo.computeVertexNormals();
    this.land = new THREE.Mesh(landGeo, meadowMaterial());
    this.land.receiveShadow = false;

    // Coast underside skirts from groundY down to terrainBaseY (no interior cliff walls).
    const skirtPos: number[] = [];
    const skirtCol: number[] = [];
    const skirtIdx: number[] = [];
    const base = DIMENSIONS.terrainBaseY;
    const pushSkirt = (x: number, y: number, z: number) => {
      const i = skirtPos.length / 3;
      skirtPos.push(x, y, z);
      skirtCol.push(clay.r, clay.g, clay.b);
      return i;
    };
    for (const t of tiles) {
      const c = toWorld(t);
      for (let i = 0; i < 6; i++) {
        const a = CORNERS[i];
        const b = CORNERS[(i + 1) % 6];
        const ax = c.x + a.x;
        const az = c.z + a.z;
        const bx = c.x + b.x;
        const bz = c.z + b.z;
        const mx = (ax + bx) * 0.5;
        const mz = (az + bz) * 0.5;
        // An edge with only 1 land hex on its midpoint faces Deep water.
        if ((midY.get(cornerKey(mx, mz))?.n ?? 0) >= 2) continue;
        const i0 = pushSkirt(ax, DIMENSIONS.groundY, az);
        const i1 = pushSkirt(bx, DIMENSIONS.groundY, bz);
        const i2 = pushSkirt(bx, base, bz);
        const i3 = pushSkirt(ax, base, az);
        skirtIdx.push(i0, i1, i2, i0, i2, i3);
      }
    }
    const skirtGeo = new THREE.BufferGeometry();
    if (skirtPos.length) {
      skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(skirtPos, 3));
      skirtGeo.setAttribute('color', new THREE.Float32BufferAttribute(skirtCol, 3));
      skirtGeo.setIndex(skirtIdx);
      skirtGeo.computeVertexNormals();
    } else {
      skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
    }
    this.skirts = new THREE.Mesh(
      skirtGeo,
      new THREE.MeshLambertMaterial({ color: SCENE_PALETTES.neutral.white, vertexColors: true }),
    );

    const white = { color: SCENE_PALETTES.neutral.white };
    this.beach = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(1.23, 1.28, 0.14, 32),
      new THREE.MeshLambertMaterial(white),
      shore.length || 1,
    );
    this.shallows = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(1.45, 1.55, 0.05, 28),
      new THREE.MeshLambertMaterial({ color: PALETTE.shallows, transparent: true, opacity: 0.54 }),
      shore.length || 1,
    );
    this.beach.count = shore.length;
    this.shallows.count = shore.length;

    // The rim belongs to the waterline, so it stays at sea level under a shore
    // rise. Lifting it with the tile floats a full sand disc over the slopes.
    const m = new THREE.Matrix4();
    shore.forEach((t, i) => {
      const p = worldVec(t);
      m.makeTranslation(p.x, DIMENSIONS.beachY, p.z);
      this.beach.setMatrixAt(i, m);
      m.makeTranslation(p.x, DIMENSIONS.shallowsY, p.z);
      this.shallows.setMatrixAt(i, m);
    });

    for (const t of tiles) {
      if (!t.patch) continue;
      const p = worldVec(t, surfaceY(t));
      const g = makePatchGlyph(t.patch, (t.q * 7 + t.r * 13) % 10);
      g.position.copy(p);
      g.userData.land = t.land;
      g.userData.q = t.q;
      g.userData.r = t.r;
      updatePatchGlyph(g, t.wealth);
      this.patches.push(g);
      this.scene.add(g);
    }

    this.scene.add(this.shallows, this.beach, this.skirts, this.land);
    this.recolorGround();
  }

  private heightColor(tile: Tile, out: THREE.Color, clay: THREE.Color, rock: THREE.Color): THREE.Color {
    this.biomeColor(tile, out);
    if (tile.height > ARCHIPELAGO.terrain.grassMaxHeight) {
      // Highest mountain peaks shed grass completely and read as bare stone.
      return out.copy(rock);
    }
    if (tile.height === 2) return out.lerp(clay, 0.52);
    if (tile.height === 1) return out.lerp(clay, 0.16);
    return out;
  }

  recolorGround(): void {
    const attr = this.land.geometry.getAttribute('color') as THREE.BufferAttribute;
    const pos = this.land.geometry.getAttribute('position') as THREE.BufferAttribute;
    const tmp = new THREE.Color();
    const clay = new THREE.Color(pigment.clay);
    const rock = new THREE.Color(SCENE_PALETTES.coast.dryStone).lerp(clay, 0.25);
    const rockLine = DIMENSIONS.groundY + ARCHIPELAGO.terrain.grassMaxHeight * DIMENSIONS.riseLift;
    for (const [key, verts] of this.hexVerts) {
      const t = this.world.tiles.get(key)!;
      const cy = surfaceY(t);
      this.heightColor(t, tmp, clay, rock);
      attr.setXYZ(verts[0], tmp.r, tmp.g, tmp.b);
      for (let i = 1; i < verts.length; i++) {
        const vi = verts[i];
        const y = pos.getY(vi);
        if (y >= rockLine) {
          tmp.copy(rock);
        } else {
          this.biomeColor(t, tmp);
          const slope = Math.abs(y - cy);
          if (t.height > ARCHIPELAGO.terrain.grassMaxHeight) tmp.lerp(rock, 0.72);
          else if (slope > 0.08) tmp.lerp(clay, Math.min(0.65, slope * 1.1));
          else if (t.height === 2) tmp.lerp(clay, 0.42);
          else if (t.height === 1) tmp.lerp(clay, 0.12);
        }
        attr.setXYZ(vi, tmp.r, tmp.g, tmp.b);
      }
    }
    attr.needsUpdate = true;
    const beach = new THREE.Color(PALETTE.landRim);
    for (let i = 0; i < this.beach.count; i++) this.beach.setColorAt(i, beach);
    if (this.beach.instanceColor) this.beach.instanceColor.needsUpdate = true;
    for (const p of this.patches) {
      const reached = this.world.lands[p.userData.land as number].reached;
      p.traverse((o) => {
        if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshLambertMaterial) {
          o.material.transparent = !reached;
          o.material.opacity = reached ? 1 : 0.55;
        }
      });
    }
  }

  update(t: number) {
    const w = this.world;
    for (let i = this.patches.length - 1; i >= 0; i--) {
      const p = this.patches[i];
      const tile = w.tile({ q: p.userData.q as number, r: p.userData.r as number });
      if (!tile?.patch) {
        this.scene.remove(p);
        this.patches.splice(i, 1);
        continue;
      }
      updatePatchGlyph(p, tile.wealth, t);
    }
  }
}
