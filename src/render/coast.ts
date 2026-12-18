import { translucentOverlay, flatSurface, paintedSurface } from './materials';
import { ARCHIPELAGO } from '../config/islands';
import { SCENE_PALETTES } from '../design/pigments';
import { surfaceY } from './terrain';
import * as THREE from 'three';
import { fromWorld, keyOf, type Hex, toWorld } from '../hex';
import { mulberry32 } from '../rng';
import type { World } from '../sim/world';
import { makeShadow } from './glyphs';

const pigment = SCENE_PALETTES.coast;

const pebble = new THREE.SphereGeometry(1, 7, 5);
const ocean = translucentOverlay(0.58);

/** The scenery has its own random stream. Cosmetic changes can't alter a map. */
export class Coast {
  readonly group = new THREE.Group();
  private readonly forest: THREE.InstancedMesh;
  private readonly pose = new THREE.Object3D();
  private readonly surf: THREE.InstancedMesh;
  private readonly sea: { x: number; z: number }[];
  private readonly clouds: THREE.Mesh[] = [];
  private readonly birds = new THREE.InstancedMesh(pebble, flatSurface(pigment.bird), 18);
  private readonly fish = new THREE.InstancedMesh(pebble, flatSurface(pigment.fish), 36);
  private readonly shoals: { x: number; z: number }[];

  constructor(world: World) {
    const rng = mulberry32(world.seed ^ 0x3db256);
    const tiles = [...world.tiles.values()];
    this.sea = tiles
      .filter((t) => t.land < 0 && rng() < 0.28)
      .map((t) => {
        const { x, z } = toWorld(t);
        return { x: x + rng() - 0.5, z: z + rng() - 0.5 };
      });
    // Separate stream so open-ocean fill cannot reshuffle shore plants or wildlife.
    // Cover the entire archipelago bounds plus max-zoom frustum margin in every direction.
    let minX = Infinity,
      maxX = -Infinity,
      minZ = Infinity,
      maxZ = -Infinity;
    for (const t of tiles) {
      const { x, z } = toWorld(t);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const margin = 95;
    const step = 6;
    const open = mulberry32(world.seed ^ 0x51a7e);
    for (let gx = minX - margin; gx <= maxX + margin; gx += step) {
      for (let gz = minZ - margin; gz <= maxZ + margin; gz += step) {
        const x = gx + (open() - 0.5) * step * 0.9;
        const z = gz + (open() - 0.5) * step * 0.9;
        const tile = world.tile(fromWorld(x, z));
        if (tile) continue;
        this.sea.push({ x, z });
      }
    }
    this.shoals = this.sea
      .slice()
      .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))
      .slice(0, 100)
      .filter((_, i) => i % 17 === 0);
    this.surf = new THREE.InstancedMesh(pebble, ocean, this.sea.length);
    for (const mesh of [this.surf, this.fish, this.birds]) {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(mesh);
    }
    const color = new THREE.Color();
    const plants = new THREE.InstancedMesh(pebble, paintedSurface(), tiles.length * 4);
    let n = 0;
    for (const t of tiles) {
      if (t.land < 0 || rng() < 0.24) continue;
      const shore = world.isShore(t);
      const { x, z } = toWorld(t);
      const a = rng() * Math.PI * 2;
      const dx = x + Math.cos(a) * 0.81;
      const dz = z + Math.sin(a) * 0.81;
      const flower = rng() < 0.16;
      for (let i = -1; i <= 1; i++) {
        const h = shore ? 0.09 + rng() * 0.13 : 0.062 + rng() * 0.085;
        this.place(plants, n, dx + i * 0.07, 0.04 + h * 0.4, dz + rng() * 0.08, h * 0.36, h, h * 0.43, -i * 0.56);
        plants.setColorAt(
          n++,
          color.setHex(i === 0 && flower ? pigment.blossom : i === 1 ? pigment.grassTip : pigment.grassBase),
        );
      }
    }
    plants.count = n;
    this.group.add(plants);
    this.forest = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 12, 8),
      paintedSurface(),
      tiles.filter((t) => t.land >= 0).length * 10,
    );
    this.forest.frustumCulled = false;
    this.group.add(this.forest);
    for (let i = 0; i < 4; i++) {
      const cloud = makeShadow(14, 0.052);
      cloud.material = (cloud.material as THREE.MeshBasicMaterial).clone();
      cloud.material.opacity = 0.19;
      cloud.scale.y = 7;
      this.clouds.push(cloud);
      this.group.add(cloud);
    }
  }

  private cleared = new Set<number>();

  preview(world: World, path: Hex[]) {
    if (path.length === this.cleared.size && path.every((h) => this.cleared.has(keyOf(h)))) return;
    this.cleared = new Set(path.map(keyOf));
    this.landscape(world);
  }

  // Soft-edged stands of trees yield their tile to construction.
  landscape(world: World) {
    const forest = this.forest;
    let n = 0;
    const color = new THREE.Color();
    const blob = (x: number, y: number, z: number, r: number, height: number, tint: number) => {
      this.place(forest, n, x, y, z, r, height, r);
      forest.setColorAt(n++, color.setHex(tint));
    };
    for (const [key, tile] of world.tiles) {
      if (
        tile.land < 0 ||
        tile.height > ARCHIPELAGO.terrain.growthMaxHeight ||
        this.cleared.has(key) ||
        tile.occ ||
        tile.patch ||
        tile.q * tile.q + tile.r * tile.r < 5
      )
        continue;
      const rng = mulberry32(world.seed ^ (key * 31));
      const shore = world.isShore(tile);
      const { x, z } = toWorld(tile);
      const baseY = surfaceY(tile);
      const abundance = shore ? 0.57 : 0.1;
      if (rng() > abundance) {
        if (rng() < 0.17) {
          for (let i = 0; i < 4; i++)
            blob(
              x + rng() * 0.46,
              baseY + 0.07,
              z + rng() * 0.3,
              0.046 + rng() * 0.035,
              0.07,
              i % 2 ? pigment.shellGold : pigment.shellPearl,
            );
        }
        continue;
      }
      if (shore && rng() < 0.25) {
        for (let i = 0; i < 3; i++)
          blob(
            x + i * 0.27,
            baseY + 0.025,
            z + rng() * 0.3,
            0.15 + rng() * 0.12,
            0.14 + rng() * 0.19,
            i === 1 ? pigment.wetStone : pigment.dryStone,
          );
        continue;
      }
      const pink = rng() < 0.14;
      const foliage = pink
        ? [pigment.blossomShade, pigment.blossomMid, pigment.blossomLight]
        : [pigment.canopyShade, pigment.canopyMid, pigment.canopyLight];
      const size = 0.65 + rng() * 0.49;
      const h = 0.63 * size;
      blob(x + 0.02, baseY + 0.035, z, 0.42 * size, 0.018, pigment.groundShadow);
      blob(x, baseY + 0.24, z, 0.098, 0.37, pigment.trunk);
      blob(x, baseY + h, z, 0.41 * size, h * 0.68, foliage[0]);
      blob(x - 0.15, baseY + h + 0.17, z - 0.02, 0.28 * size, h * 0.58, foliage[1]);
      blob(x + 0.14, baseY + h + 0.12, z + 0.1, 0.29 * size, h * 0.53, foliage[2]);
      blob(x + 0.41, baseY + 0.18, z + 0.13, 0.22, 0.23, pigment.shrubShade);
      blob(x + 0.21, baseY + 0.13, z + 0.3, 0.18, 0.16, pigment.shrubLight);
    }
    forest.count = n;
    forest.instanceMatrix.needsUpdate = true;
    if (forest.instanceColor) forest.instanceColor.needsUpdate = true;
  }

  private place(
    batch: THREE.InstancedMesh,
    i: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    tilt = 0,
    heading = 0,
  ) {
    const p = this.pose;
    p.position.set(x, y, z);
    p.scale.set(sx, sy, sz);
    p.rotation.set(0, heading, tilt);
    p.updateMatrix();
    batch.setMatrixAt(i, p.matrix);
  }

  update(t: number, front: World['living']['weather']) {
    if (!this.group.visible) return;
    this.sea.forEach(({ x, z }, i) => {
      const storm =
        front?.kind === 'storm' ? Math.max(0, 1 - Math.hypot(front.x - x, front.z - z) / (front.radius + 3)) : 0;
      const wave = Math.sin(i * 9 + t * 1.4) + storm * 0.6 * Math.sin(t * 5 + i);
      this.place(
        this.surf,
        i,
        x + wave * 0.1,
        -0.29 + storm * (0.07 + 0.035 * wave),
        z,
        0.22 + wave * 0.17 + storm * 0.4,
        0.01 + storm * 0.061,
        0.034 + storm * 0.1,
      );
    });
    this.surf.instanceMatrix.needsUpdate = true;
    this.clouds.forEach((c, i) => {
      c.position.x = ((t * 0.68 + i * 21) % 84) - 22;
      c.position.z = 9 * Math.sin(i * 5 + t * 0.08);
    });
    let count = 0;
    this.shoals.forEach(({ x, z }, i) => {
      for (let k = 0; k < 3; k++) {
        const a = t * 0.53 + i + k * 0.38;
        const radius = 0.8 + k * 0.22;
        const dx = x + Math.sin(a) * radius;
        const dz = z + Math.cos(a) * radius;
        this.place(this.fish, count++, dx, -0.305, dz, 0.13, 0.02, 0.055, 0, a);
        this.place(
          this.fish,
          count++,
          dx - Math.cos(a) * 0.12,
          -0.305,
          dz + Math.sin(a) * 0.12,
          0.04,
          0.02,
          0.064,
          0,
          a + Math.sin(t * 8 + k) * 0.4,
        );
      }
    });
    this.fish.count = count;
    this.fish.instanceMatrix.needsUpdate = true;
    count = 0;
    for (let i = 0; i < 6; i++) {
      const a = t * 0.105 + i * 0.15;
      const radius = 11.5 + (i % 3) * 0.58;
      const x = Math.sin(a) * radius + (i >= 3 ? 29 : 0);
      const z = Math.cos(a) * radius;
      const h = 2 + Math.sin(a * 5) * 0.33;
      this.place(this.birds, count++, x, h, z, 0.11, 0.052, 0.05, 0, a);
      const wing = 0.2 + Math.sin(t * 7 + i) * 0.48;
      for (const sign of [-1, 1]) {
        this.place(
          this.birds,
          count++,
          x + sign * Math.sin(a) * 0.125,
          h + Math.sin(wing) * 0.125,
          z + sign * Math.cos(a) * 0.125,
          0.15,
          0.026,
          0.05,
          wing * sign,
          a - Math.PI / 2,
        );
      }
    }
    this.birds.instanceMatrix.needsUpdate = true;
  }
}
