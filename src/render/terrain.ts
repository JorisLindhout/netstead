import { SCENE_PALETTES } from '../design/pigments';
import * as THREE from 'three';
import { PALETTE, css } from '../palette';
import type { World } from '../sim/world';
import { worldVec } from './coordinates';
import { hkey } from '../hex';
import { makePatchGlyph, updatePatchGlyph } from './prefabs';

const pigment = SCENE_PALETTES.terrain;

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

export class Terrain {
  readonly cameraBounds = new THREE.Box3();
  private ground!: THREE.InstancedMesh;
  private beach!: THREE.InstancedMesh;
  private shallows!: THREE.InstancedMesh;
  private groundIndex = new Map<number, number>();

  private patches: THREE.Group[] = [];

  constructor(
    private scene: THREE.Scene,
    private world: World,
  ) {
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(420, 420),
      new THREE.MeshLambertMaterial({ map: waterTexture() }),
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = -0.36;
    this.scene.add(water);

    this.buildGround();
  }

  private buildGround(): void {
    const tiles = [...this.world.tiles.values()].filter((t) => t.land >= 0);
    const shore = tiles.filter((t) => this.world.isShore(t));
    const white = { color: SCENE_PALETTES.neutral.white };
    // Sample the meadow in world space so neighboring tiles share one pattern.
    const meadow = new THREE.MeshLambertMaterial(white);
    meadow.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec2 meadowPos;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n meadowPos = (instanceMatrix * vec4(position, 1.)).xz;',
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
    this.ground = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.035, 1.061, 0.2, 32), meadow, tiles.length);
    this.beach = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(1.23, 1.28, 0.14, 32),
      new THREE.MeshLambertMaterial(white),
      shore.length,
    );
    this.shallows = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(1.45, 1.55, 0.05, 28),
      new THREE.MeshLambertMaterial({ color: PALETTE.shallows, transparent: true, opacity: 0.54 }),
      shore.length,
    );
    const m = new THREE.Matrix4();
    tiles.forEach((t, i) => {
      const p = worldVec(t);
      this.cameraBounds.expandByPoint(p);
      m.makeTranslation(p.x, -0.1, p.z);
      this.ground.setMatrixAt(i, m);
      this.groundIndex.set(hkey(t.q, t.r), i);

      if (t.patch) {
        const g = makePatchGlyph(t.patch, (t.q * 7 + t.r * 13) % 10);
        g.position.copy(p);
        g.userData.land = t.land;
        g.userData.q = t.q;
        g.userData.r = t.r;
        updatePatchGlyph(g, t.wealth);
        this.patches.push(g);
        this.scene.add(g);
      }
    });
    shore.forEach((t, i) => {
      const p = worldVec(t);
      m.makeTranslation(p.x, -0.22, p.z);
      this.beach.setMatrixAt(i, m);
      m.makeTranslation(p.x, -0.33, p.z);
      this.shallows.setMatrixAt(i, m);
    });
    this.scene.add(this.shallows, this.beach, this.ground);
    this.recolorGround();
  }

  recolorGround(): void {
    const c = new THREE.Color();
    const biome = [PALETTE.land, PALETTE.landFar, pigment.dune, pigment.meadow, pigment.clay];
    for (const [key, i] of this.groundIndex) {
      const t = this.world.tiles.get(key)!;
      const land = this.world.lands[t.land];
      const base = land.reached ? (biome[t.land] ?? PALETTE.landFar) : PALETTE.landHaze;
      c.set(base);
      this.ground.setColorAt(i, c);
    }
    if (this.ground.instanceColor) this.ground.instanceColor.needsUpdate = true;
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
    for (const p of this.patches) {
      const tile = w.tile({ q: p.userData.q as number, r: p.userData.r as number });
      if (tile) updatePatchGlyph(p, tile.wealth, t);
    }
  }
}
