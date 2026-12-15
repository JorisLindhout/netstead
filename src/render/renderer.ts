import { LivingScene } from './living';
import { walkout } from './walkout';
import { FRAME_AT } from './construction';
import { animate } from './motion';
import { CREW_SCALE, occupation, pose } from './props';
import * as THREE from 'three';
import { BUILDINGS, TUNING, type Good, type BuildingKind } from '../defs';
import { type Hex, SQRT3, add, DOOR_DIR, fromWorld, hkey, toWorld } from '../hex';
import { PALETTE } from '../palette';
import type { Building, Segment, Worker, World } from '../sim/world';
import {
  type Glyph,
  SHARED,
  makeBuildingGlyph,
  makeCarrier,
  makeCrew,
  makeGood,
  makeJunction,
  makeLaunch,
  makePatchGlyph,
  updatePatchGlyph,
} from './prefabs';

import { Coast } from './coast';
import { Network, type Overlay } from './network';

const CAM_DIR = new THREE.Vector3(0, 1, 0.78).normalize();

interface BuildingView {
  glyph: Glyph;
  tier: 1 | 2 | 3;
  motion: ReturnType<typeof animate>;
}

interface SpanView {
  group: THREE.Group;
  mesh: THREE.Mesh;
  curve: THREE.CatmullRomCurve3;
  beads: THREE.Mesh[];
  connectedAt: number;
}

function worldVec(h: Hex, y = 0): THREE.Vector3 {
  const w = toWorld(h);
  return new THREE.Vector3(w.x, y, w.z);
}

function waterTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(266, 250, 2, 266, 250, 95);
  g.addColorStop(0, '#94e2cf');
  g.addColorStop(0.28, '#61bace');
  g.addColorStop(0.62, '#549bbd');
  g.addColorStop(1, '#46799e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function spanMaterial(ghost: boolean): THREE.Material {
  if (ghost) {
    return new THREE.MeshBasicMaterial({
      color: PALETTE.accent,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
  }
  return new THREE.MeshLambertMaterial({
    color: PALETTE.accent,
    emissive: new THREE.Color(PALETTE.accent).multiplyScalar(0.38),
  });
}

export function addSpanEnds(group: THREE.Group, curve: THREE.CatmullRomCurve3): void {
  const mat = new THREE.MeshLambertMaterial({
    color: PALETTE.accent,
    emissive: new THREE.Color(PALETTE.accent).multiplyScalar(0.25),
  });
  const ink = new THREE.MeshLambertMaterial({ color: PALETTE.ink });
  for (const t of [0, 1]) {
    const p = curve.getPointAt(t);
    const base = new THREE.Mesh(SHARED.cyl, ink);
    base.scale.set(0.32, 0.22, 0.32);
    base.position.set(p.x, 0.12, p.z);
    const collar = new THREE.Mesh(SHARED.torus, new THREE.MeshLambertMaterial({ color: 0xffb735 }));
    collar.rotation.x = Math.PI / 2;
    collar.scale.set(0.335, 0.335, 0.21);
    collar.position.set(p.x, 0.228, p.z);
    group.add(collar);
    const cap = new THREE.Mesh(SHARED.dome, mat);
    cap.scale.set(0.38, 0.28, 0.38);
    cap.position.set(p.x, 0.24, p.z);
    group.add(base, cap);
  }
}

function makeBeads(n: number): THREE.Mesh[] {
  const mat = new THREE.MeshBasicMaterial({ color: 0xfff4cc });
  const beads: THREE.Mesh[] = [];
  for (let i = 0; i < n; i++) {
    const b = new THREE.Mesh(SHARED.sphere, mat);
    b.scale.setScalar(0.11);
    beads.push(b);
  }
  return beads;
}

export class Renderer {
  readonly gl: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  private town = new LivingScene(this.scene);
  focusClient: number | null = null;
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  readonly target = new THREE.Vector3();
  viewH = 20;

  overlay: Overlay = 'none';
  focusBuilding: number | null = null;
  followItem: number | null = null;
  private readonly cargoRing = new THREE.Mesh(
    SHARED.thinRing,
    new THREE.MeshBasicMaterial({ color: 0xfff8c3, transparent: true, depthTest: false, depthWrite: false }),
  );
  private readonly coast: Coast;
  private readonly network: Network;
  private readonly sun = new THREE.DirectionalLight(0xfff2d7, 1.65);
  private readonly sky = new THREE.HemisphereLight(0xfff9ee, 0xd8afa4, 1.75);
  private readonly daylight = new THREE.Color(0xfff9ee);
  private readonly twilight = new THREE.Color(0x6b75c4);
  private readonly daySky = new THREE.Color(0xefe8d6);
  private readonly nightSky = new THREE.Color(0x1a2438);
  private readonly dayFog = new THREE.Color(0x89c7d6);
  private readonly nightFog = new THREE.Color(0x24314a);
  private readonly skyBackdrop = new THREE.Color(0xefe8d6);
  private readonly ghosts = new Map<BuildingKind, Glyph>();
  private readonly ghostDoor = makeJunction();
  private readonly previewMat = new THREE.MeshBasicMaterial({ transparent: true });
  private readonly world: World;
  private ground!: THREE.InstancedMesh;
  private beach!: THREE.InstancedMesh;
  private shallows!: THREE.InstancedMesh;
  private groundIndex = new Map<number, number>();

  private patches: THREE.Group[] = [];
  private roads: THREE.InstancedMesh;
  private corners: THREE.InstancedMesh;
  private spans = new Map<number, SpanView>();
  private project: {
    group: THREE.Group;
    mesh: THREE.Mesh;
    ghost: THREE.Mesh;
    beads: THREE.Mesh[];
    curve: THREE.CatmullRomCurve3;
    key: string;
  } | null = null;
  private buildings = new Map<number, BuildingView>();
  private junctions = new Map<number, THREE.Group>();
  private carriers = new Map<number, THREE.Group>();
  private crew = new Map<number, THREE.Group>();
  private items = new Map<number, THREE.Group>();
  private highlight: THREE.InstancedMesh;
  private preview = new THREE.Group();
  private selection: THREE.Mesh;
  private syncedVersion = -1;
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  constructor(canvas: HTMLCanvasElement, world: World) {
    this.world = world;
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.gl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.gl.setClearColor(this.daySky, 1);
    this.scene.background = this.skyBackdrop;
    this.scene.fog = new THREE.Fog(this.dayFog.getHex(), 99, 160);

    this.sun.position.set(-6, 12, 8);
    this.scene.add(this.sky, this.sun);
    this.coast = new Coast(world);
    this.network = new Network(this.scene, world.tiles.size);
    this.ghostDoor.visible = false;
    this.scene.add(this.coast.group, this.ghostDoor);

    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(420, 420),
      new THREE.MeshLambertMaterial({ map: waterTexture() }),
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = -0.36;
    this.scene.add(water);

    this.buildGround();
    // Allow every shore tile to reach the center, with two tiles of
    // breathing room for the HUD, even on narrow screens and older maps.
    this.cameraBounds.expandByScalar(2 * SQRT3);
    const routeMaterial = new THREE.MeshLambertMaterial();
    // Six possible directions, seven stamps per edge and three per building.
    const landCount = [...world.tiles.values()].filter((t) => t.land >= 0).length;
    this.roads = new THREE.InstancedMesh(SHARED.box, routeMaterial, landCount * 24);
    this.corners = new THREE.InstancedMesh(SHARED.cyl, routeMaterial, world.tiles.size);
    this.roads.frustumCulled = this.corners.frustumCulled = false;
    this.scene.add(this.roads, this.corners);
    this.scene.add(this.preview);

    const hlGeo = new THREE.CircleGeometry(0.7, 28).rotateX(-Math.PI / 2);
    const hlMat = new THREE.MeshBasicMaterial({
      color: PALETTE.accent,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    this.highlight = new THREE.InstancedMesh(hlGeo, hlMat, world.tiles.size);
    this.highlight.count = 0;
    this.highlight.frustumCulled = false;
    this.highlight.renderOrder = 2;
    this.scene.add(this.highlight);

    this.selection = new THREE.Mesh(
      SHARED.thinRing,
      new THREE.MeshBasicMaterial({ color: PALETTE.accent, transparent: true, opacity: 0.95 }),
    );
    this.selection.rotation.x = Math.PI / 2;
    this.selection.scale.set(0.82, 0.82, 0.5);
    this.selection.position.y = 0.08;
    this.selection.visible = false;
    this.scene.add(this.selection);
    this.cargoRing.visible = false;
    this.cargoRing.renderOrder = 5;
    this.scene.add(this.cargoRing);

    const hub = [...world.buildings.values()].find((b) => b.kind === 'hub')!;
    this.target.copy(worldVec(hub));
    this.resize();
  }

  // ------------------------------------------------------------ camera

  private readonly cameraBounds = new THREE.Box3();
  private aspect = 1;
  resize(): void {
    const { clientWidth: w, clientHeight: h } = this.gl.domElement;
    if (!w || !h) return;
    this.aspect = w / h;
    this.gl.setSize(w, h, false);
    const aspect = w / h;
    if (this.syncedVersion === -1) this.viewH = Math.max(23, 21 / aspect);
    this.updateCamera();
  }

  updateCamera(): void {
    this.cameraBounds.clampPoint(this.target, this.target);
    const aspect = this.aspect;
    this.viewH = Math.min(80, Math.max(7, this.viewH));
    const hw = (this.viewH * aspect) / 2;
    const hh = this.viewH / 2;
    this.camera.left = -hw;
    this.camera.right = hw;
    this.camera.top = hh;
    this.camera.bottom = -hh;
    this.camera.position.copy(this.target).addScaledVector(CAM_DIR, 80);
    this.camera.lookAt(this.target);
    this.camera.updateProjectionMatrix();
    // Pinch and pan can both raycast before the next render.
    this.camera.updateMatrixWorld();
  }

  groundAt(clientX: number, clientY: number): THREE.Vector3 | null {
    const r = this.gl.domElement.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const out = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.groundPlane, out);
  }

  hexAt(clientX: number, clientY: number): Hex | null {
    const p = this.groundAt(clientX, clientY);
    return p ? fromWorld(p.x, p.z) : null;
  }

  panBy(dx: number, dz: number): void {
    this.followItem = null;
    this.target.x += dx;
    this.target.z += dz;
    this.updateCamera();
  }

  // Keep the same piece of ground under the moving midpoint of a pinch.
  zoomAt(factor: number, clientX: number, clientY: number, nextX = clientX, nextY = clientY): void {
    const before = this.groundAt(clientX, clientY);
    this.viewH *= factor;
    this.updateCamera();
    const after = this.groundAt(nextX, nextY);
    if (before && after) this.panBy(before.x - after.x, before.z - after.z);
  }

  // -------------------------------------------------------- overlays

  setQuality(level: 'high' | 'low'): void {
    this.coast.group.visible = level === 'high';
    this.gl.setPixelRatio(Math.min(window.devicePixelRatio, level === 'low' ? 1 : 2));
  }

  setBlueprint(kind: BuildingKind | null, h: Hex | null, ok: boolean): void {
    for (const g of this.ghosts.values()) g.root.visible = false;
    this.ghostDoor.visible = !!kind && !!h;
    this.coast.preview(this.world, kind && h && ok ? [h, add(h, DOOR_DIR)] : []);
    if (!kind || !h) return;
    let g = this.ghosts.get(kind);
    if (!g) {
      g = makeBuildingGlyph(kind, 1);
      this.ghosts.set(kind, g);
      this.scene.add(g.root);
      for (const { m } of g.mats) {
        m.transparent = true;
        m.opacity = 0.6;
        m.depthWrite = false;
      }
    }
    for (const { m, base } of g.mats) {
      if (ok) m.color.copy(base);
      else m.color.setHex(0xe14e3d);
    }
    g.root.visible = true;
    g.root.position.copy(worldVec(h, 0.17));
    this.ghostDoor.position.copy(worldVec(add(h, DOOR_DIR), 0.12));
  }

  setHighlight(hexes: Hex[]): void {
    const m = new THREE.Matrix4();
    hexes.forEach((h, i) => {
      const p = worldVec(h, 0.08);
      m.makeTranslation(p.x, p.y, p.z);
      this.highlight.setMatrixAt(i, m);
    });
    this.highlight.count = hexes.length;
    this.highlight.instanceMatrix.needsUpdate = true;
  }

  setPreview(hexes: Hex[], ok: boolean, span = false): void {
    this.preview.clear();
    this.coast.preview(this.world, hexes);
    if (hexes.length === 0) return;
    const mat = this.previewMat;
    mat.color.setHex(ok ? (span ? PALETTE.accent : PALETTE.ink) : 0xff6450);
    mat.opacity = ok ? 0.8 : 0.5;
    for (const h of hexes) {
      const dot = new THREE.Mesh(SHARED.cyl, mat);
      dot.scale.set(0.22, 0.04, 0.22);
      dot.position.copy(worldVec(h, 0.07));
      this.preview.add(dot);
    }
    for (let i = 1; i < hexes.length; i++) {
      const a = worldVec(hexes[i - 1], 0.06);
      const b = worldVec(hexes[i], 0.06);
      const bar = new THREE.Mesh(SHARED.box, mat);
      bar.position.copy(a).lerp(b, 0.5);
      bar.scale.set(a.distanceTo(b), 0.04, span ? 0.22 : 0.16);
      bar.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
      this.preview.add(bar);
    }
  }

  setSelection(h: Hex | null): void {
    this.selection.visible = !!h;
    if (h) this.selection.position.copy(worldVec(h, 0.08));
  }

  // ----------------------------------------------------------- statics

  private buildGround(): void {
    const tiles = [...this.world.tiles.values()].filter((t) => t.land >= 0);
    const shore = tiles.filter((t) => this.world.isShore(t));
    const white = { color: 0xffffff };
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

  private recolorGround(): void {
    const c = new THREE.Color();
    const biome = [PALETTE.land, PALETTE.landFar, 0xedd687, 0x9ecaae, 0xe5be95];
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

  private syncStatics(): void {
    const w = this.world;
    this.recolorGround();
    this.coast.landscape(w);

    // A hex can have at most six neighbors, or three undirected edges per tile.
    this.roads.count = this.corners.count = 0;
    const stamp = new THREE.Object3D();
    const color = new THREE.Color();
    const place = (mesh: THREE.InstancedMesh) => {
      stamp.updateMatrix();
      mesh.setMatrixAt(mesh.count, stamp.matrix);
      mesh.setColorAt(mesh.count++, color);
    };
    // Quiet ordinary Links so dense towns keep buildings readable; Express stays bold.
    const dense = w.segments.size > 40;
    for (const s of w.segments.values()) {
      if (s.span) continue;
      color.setHex(s.express ? PALETTE.accent : dense ? 0xe8c8a0 : PALETTE.clayLight);
      const width = s.express ? 0.48 : dense ? 0.28 : 0.34;
      for (let i = 1; i < s.path.length; i++) {
        const p = worldVec(s.path[i], 0.03);
        if (i < s.path.length - 1) {
          stamp.scale.set(width * 0.5, 0.05, width * 0.5);
          stamp.position.copy(p);
          place(this.corners);
        }
        const a = worldVec(s.path[i - 1], 0.03);
        stamp.position.copy(a).lerp(p, 0.5);
        stamp.scale.set(SQRT3, 0.05, width);
        stamp.rotation.y = -Math.atan2(p.z - a.z, p.x - a.x);
        place(this.roads);
        // Parallel fiber and sleeves along the shoulder of each footpath.
        const center = stamp.position.clone();
        const along = p.clone().sub(a).normalize();
        const shoulder = new THREE.Vector3(-along.z, 0, along.x);
        for (const side of s.express ? [-1, 1] : [1]) {
          color.setHex(s.express ? 0x95ffed : dense ? 0x4a8a96 : 0x3a8a9a);
          stamp.position.copy(center).addScaledVector(shoulder, side * (width / 2 - 0.027));
          stamp.position.y = 0.089;
          stamp.scale.set(SQRT3, dense && !s.express ? 0.05 : 0.072, s.express ? 0.097 : dense ? 0.05 : 0.065);
          place(this.roads);
          if (s.express || !dense) {
            for (const sign of [-1, 1]) {
              color.setHex(0x203b48);
              stamp.position.addScaledVector(along, sign * 0.615);
              stamp.scale.set(0.14, 0.117, 0.13);
              place(this.roads);
              stamp.position.addScaledVector(along, -sign * 0.615);
            }
          }
        }
        color.setHex(s.express ? PALETTE.accent : dense ? 0xe8c8a0 : PALETTE.clayLight);
      }
    }
    // Each lower-right entrance plugs into its own door Node.
    for (const b of w.buildings.values()) {
      const door = w.junctions.get(b.door);
      if (!door) continue;
      const a = worldVec(b, 0.085),
        d = worldVec(door, 0.085);
      stamp.rotation.y = -Math.atan2(d.z - a.z, d.x - a.x);
      stamp.position.copy(a).lerp(d, 0.57);
      stamp.scale.set(0.985, 0.065, 0.148);
      color.setHex(0x244458);
      place(this.roads);
      stamp.position.y = 0.123;
      stamp.scale.set(0.965, 0.025, 0.052);
      color.setHex(0x65eed4);
      place(this.roads);
      stamp.position.copy(a).lerp(d, 0.752);
      stamp.scale.set(0.159, 0.157, 0.225);
      color.setHex(0xffb83c);
      place(this.roads);
    }
    for (const mesh of [this.roads, this.corners]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }

    for (const [id, v] of this.spans) {
      if (!w.segments.has(id)) {
        this.scene.remove(v.group);
        v.mesh.geometry.dispose();
        this.spans.delete(id);
      }
    }
    for (const s of w.segments.values()) {
      if (!s.span || this.spans.has(s.id)) continue;
      const curve = spanCurve(s.path);
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 72, 0.16, 12), spanMaterial(false));
      const beads = makeBeads(6);
      group.add(mesh, ...beads);
      addSpanEnds(group, curve);
      this.scene.add(group);
      this.spans.set(s.id, { group, mesh, curve, beads, connectedAt: this.syncedVersion < 0 ? -10 : w.time });
    }

    const p = w.project;
    const key = p ? `${p.from}:${p.to.q},${p.to.r}` : '';
    if (this.project && this.project.key !== key) {
      this.scene.remove(this.project.group);
      this.project.mesh.geometry.dispose();
      this.project.ghost.geometry.dispose();
      this.project = null;
    }
    if (p && !this.project) {
      const fromJ = w.junctions.get(p.from)!;
      const curve = spanCurve(p.path.map((h, i) => (i === 0 ? fromJ : h)));
      const geo = new THREE.TubeGeometry(curve, 72, 0.16, 12);
      const mesh = new THREE.Mesh(geo, spanMaterial(false));
      const ghost = new THREE.Mesh(geo.clone(), spanMaterial(true));
      const beads = makeBeads(4);
      const group = new THREE.Group();
      group.add(ghost, mesh, ...beads);
      addSpanEnds(group, curve);
      this.scene.add(group);
      this.project = { group, mesh, ghost, beads, curve, key };
    }

    for (const [id, g] of this.junctions) {
      if (!w.junctions.has(id)) {
        this.scene.remove(g);
        this.junctions.delete(id);
      }
    }
    for (const j of w.junctions.values()) {
      if (this.junctions.has(j.id)) continue;
      const g = makeJunction();
      g.position.copy(worldVec(j));
      this.scene.add(g);
      this.junctions.set(j.id, g);
    }

    for (const [id, v] of this.buildings) {
      const b = w.buildings.get(id);
      if (!b || b.tier !== v.tier) {
        this.scene.remove(v.glyph.root);
        this.buildings.delete(id);
      }
    }
    for (const b of w.buildings.values()) {
      if (this.buildings.has(b.id)) continue;
      const def = BUILDINGS[b.kind];
      const glyph = makeBuildingGlyph(b.kind, b.tier, def.input, def.output);
      glyph.root.position.copy(worldVec(b));
      this.scene.add(glyph.root);
      this.buildings.set(b.id, {
        glyph,
        tier: b.tier,
        motion: animate(glyph),
      });
    }

    for (const [id, g] of this.carriers) {
      if (!w.segments.has(id) || !g.userData.phone) {
        this.scene.remove(g);
        this.carriers.delete(id);
      }
    }
    for (const s of w.segments.values()) {
      if (this.carriers.has(s.id)) continue;
      const g = makeCarrier(s.id);
      if (s.span) g.add(this.crewLaunch());
      g.userData.phase = Math.random() * 6;
      g.userData.lastPos = s.carrier.pos;
      g.userData.baseScale = s.span ? 1.35 : 1;
      g.position.copy(this.segmentPoint(s, s.carrier.pos));
      this.scene.add(g);
      this.carriers.set(s.id, g);
    }
  }

  // ---------------------------------------------------------- dynamics

  private segmentPoint(s: Segment, pos: number): THREE.Vector3 {
    const span = this.spans.get(s.id);
    if (span) return span.curve.getPointAt(Math.min(1, Math.max(0, pos))).setY(0.04);
    const t = pos * s.len;
    const i = Math.min(s.len - 1, Math.floor(t));
    const a = worldVec(s.path[i]);
    const b = worldVec(s.path[i + 1]);
    return a.lerp(b, t - i);
  }

  riotElapsed = 0;

  render(dt: number, substep = 0): void {
    const w = this.world;
    if (w.version !== this.syncedVersion) {
      this.syncStatics();
      this.syncedVersion = w.version;
    }
    if (w.lost && !document.hidden) {
      if (!this.riotElapsed) {
        const hub = [...w.buildings.values()].find((b) => b.kind === 'hub')!;
        this.target.copy(worldVec(hub));
        const framing = w.buildings.size > 1 ? 12 : 7;
        this.viewH = Math.max(framing, (framing * innerHeight) / innerWidth);
        this.updateCamera();
        this.followItem = null;
        this.cargoRing.visible = this.selection.visible = this.preview.visible = false;
        this.highlight.count = 0;
        this.overlay = 'none';
        for (const m of this.items.values()) m.visible = false;
      }
      this.riotElapsed += dt;
    }
    const t = w.time + this.riotElapsed;
    this.selection.rotation.z += dt * 0.6;
    const angle = (t * Math.PI) / 150;
    const dusk = Math.max(0, -Math.cos(angle));
    this.sun.position.x = Math.sin(angle - 0.6) * 11;
    this.sun.intensity = 1.65 - dusk * 1.35;
    this.sky.intensity = 1.75 - dusk * 0.95;
    this.sky.color.copy(this.daylight).lerp(this.twilight, dusk);
    this.skyBackdrop.copy(this.daySky).lerp(this.nightSky, dusk);
    this.gl.setClearColor(this.skyBackdrop, 1);
    this.scene.fog!.color.copy(this.dayFog).lerp(this.nightFog, dusk);
    document.documentElement.style.setProperty('--dusk', dusk.toFixed(3));
    this.coast.update(t, w.living.weather);
    this.town.update(w, t + substep, this.camera);
    this.network.update(w, this.overlay, this.focusBuilding, this.followItem, this.focusClient);

    for (const p of this.patches) {
      const tile = w.tile({ q: p.userData.q as number, r: p.userData.r as number });
      if (tile) updatePatchGlyph(p, tile.wealth, t);
    }

    for (const [id, v] of this.buildings) this.animateBuilding(w.buildings.get(id)!, v, t);

    if (w.lost) {
      if (!this.crew.size) this.syncCrew(t);
      for (const [id, g] of this.crew) walkout(w, g, id, this.riotElapsed, dt);
      for (const [id, g] of this.carriers) {
        if (!w.segments.get(id)?.span) walkout(w, g, id, this.riotElapsed, dt);
      }
      return;
    }
    this.syncCrew(t);

    this.animateSpan(t);

    for (const [id, g] of this.carriers) {
      const s = w.segments.get(id)!;
      const c = s.carrier;
      const pos = this.segmentPoint(s, c.pos);
      // Pace the gait by actual travel, including half speed and pause.
      const travel = Math.abs(c.pos - g.userData.lastPos) * s.len;
      g.userData.lastPos = c.pos;
      if (c.moving) {
        g.userData.phase += travel * (s.express ? 5 : 9);
        const ahead = this.segmentPoint(s, THREE.MathUtils.clamp(c.pos + (c.end ? 0.04 : -0.04), 0, 1));
        const dx = ahead.x - pos.x;
        const dz = ahead.z - pos.z;
        if (dx * dx + dz * dz > 1e-6) g.rotation.y = Math.atan2(dx, dz);
      }
      const bob = c.moving ? Math.abs(Math.sin(g.userData.phase)) * 0.06 * CREW_SCALE : 0;
      g.position.set(pos.x, pos.y + (s.span ? 0.023 * Math.sin(t * 3 + id) : bob), pos.z);
      pose(g, t, id, c.phone, c.moving && !s.span, c.sat, c.blocked > 0);
    }

    this.animateItems(dt);
  }

  private syncCrew(t: number): void {
    const w = this.world;
    for (const [id, g] of this.crew) {
      if (!w.workers.has(id)) {
        this.scene.remove(g);
        this.crew.delete(id);
      }
    }
    const homeIndex = new Map<number, number>();
    for (const worker of w.workers.values()) {
      let g = this.crew.get(worker.id);
      const role = occupation(w.buildings.get(worker.job ?? -1)?.kind);
      if (!g || g.userData.role !== role) {
        if (g) this.scene.remove(g);
        g = makeCrew(role, worker.id);
        this.scene.add(g);
        this.crew.set(worker.id, g);
      }
      const slot = homeIndex.get(worker.home) ?? 0;
      homeIndex.set(worker.home, slot + 1);
      this.placeCrew(worker, g, t, slot);
    }
  }

  // The launch is parented to the rider for movement, but keeps its own footprint.
  private crewLaunch() {
    const boat = makeLaunch();
    boat.scale.multiplyScalar(1 / CREW_SCALE);
    return boat;
  }

  private placeCrew(worker: Worker, g: THREE.Group, t: number, homeSlot: number): void {
    const walk = this.world.crewSegPos(worker);
    const target = new THREE.Vector3();
    if (walk?.seg.span && !g.userData.launch) {
      g.userData.launch = this.crewLaunch();
      g.add(g.userData.launch);
    }
    if (g.userData.launch) g.userData.launch.visible = !!walk?.seg.span;
    if (walk) {
      target.copy(this.segmentPoint(walk.seg, walk.t));
      const forward = worker.path[worker.pathI] === walk.seg.a;
      const ahead = this.segmentPoint(walk.seg, THREE.MathUtils.clamp(walk.t + (forward ? 0.04 : -0.04), 0, 1));
      if (!walk.seg.span && Math.abs(walk.t - walk.seg.carrier.pos) * walk.seg.len < 0.52) {
        g.userData.waveUntil = t + 0.63;
        const carrier = this.carriers.get(walk.seg.id);
        if (carrier) carrier.userData.waveUntil = t + 0.63;
      }
      const dx = ahead.x - target.x;
      const dz = ahead.z - target.z;
      if (dx * dx + dz * dz > 1e-6) g.rotation.y = Math.atan2(dx, dz);
      const bob = Math.abs(Math.sin(t * 10 + worker.id)) * 0.06 * CREW_SCALE;
      target.y += bob;
    } else if (worker.state === 'job' && worker.job) {
      const job = this.world.buildings.get(worker.job);
      if (job) {
        const p = worldVec(job);
        target.set(p.x + 0.395, 0.065, p.z + 0.59);
        g.rotation.y = 0.4;
      }
    } else {
      const home = this.world.buildings.get(worker.home);
      if (home) {
        const p = worldVec(home);
        const a = homeSlot * 1.3 + home.id;
        target.set(p.x + Math.cos(a) * 0.79, 0.04, p.z + Math.sin(a) * 0.79);
      }
    }
    if (g.userData.placed) g.position.lerp(target, 0.38);
    else {
      g.position.copy(target);
      g.userData.placed = true;
    }
    pose(g, t, worker.id, worker.phone, worker.state === 'walk' && !walk?.seg.span, worker.sat);
  }

  private animateSpan(t: number): void {
    const w = this.world;
    for (const [id, v] of this.spans) {
      const seg = w.segments.get(id);
      const express = seg?.express;
      const fouled = (seg?.foul ?? 0) > 0;
      const elapsed = t - v.connectedAt;
      const celebration = elapsed < 0 ? 0 : Math.max(0, 1 - elapsed / 4);
      const mat = v.mesh.material as THREE.MeshLambertMaterial;
      mat.color.setHex(fouled ? 0x5a6a78 : express ? 0xf8d964 : PALETTE.accent);
      mat.emissiveIntensity = fouled ? 0.15 : 1 + celebration * (2 + Math.sin(t * 8) * 2);
      v.beads.forEach((b, i) => {
        const u = (t * (express ? 0.14 : 0.07) + i / v.beads.length) % 1;
        b.position.copy(v.curve.getPointAt(u));
        b.position.y = Math.max(-0.316, b.position.y + 0.16);
        b.scale.setScalar(0.1 + Math.sin(t * 5 + i) * 0.025 + celebration * 0.1);
        b.position.y += celebration * Math.abs(Math.sin(t * 5 + i));
        b.visible = !fouled;
      });
    }
    if (this.project && w.project) {
      const geo = this.project.mesh.geometry;
      const count = geo.index ? geo.index.count : 0;
      const n = Math.floor((count * w.project.progress) / 6) * 6;
      geo.setDrawRange(0, n);
      this.project.ghost.geometry.setDrawRange(0, Infinity);
      (this.project.ghost.material as THREE.MeshBasicMaterial).opacity = 0.12 + Math.sin(t * 2) * 0.05;
      const prog = Math.max(0.02, w.project.progress);
      this.project.beads.forEach((b, i) => {
        const u = ((t * 0.08 + i / this.project!.beads.length) % 1) * prog;
        b.position.copy(this.project!.curve.getPointAt(Math.min(0.999, u)));
        b.position.y = Math.max(-0.316, b.position.y + 0.16);
        b.visible = prog > 0.05;
      });
    }
  }

  private animateBuilding(b: Building, v: BuildingView, t: number): void {
    const def = BUILDINGS[b.kind];
    const project =
      b.kind === 'cableYard' && this.world.project && this.world.cableYardFor(this.world.project.from)?.id === b.id
        ? this.world.project
        : null;
    const input = def.input ? b.inv[def.input] : (project?.copper ?? 0);
    const output = project?.hardware ?? b.out;
    const offline =
      this.world.living.blackout?.building === b.id || b.state === 'empty' || (b.wantWork && b.warm < 0.12);
    const queue = this.world.junctions.get(b.door)?.items.length ?? 0;
    const rioting = this.world.lost && this.riotElapsed > (b.kind === 'hub' ? 1 : 1.25 + (b.id % 11) * 0.16);
    const state =
      b.state === 'site'
        ? b.buildProgress < FRAME_AT
          ? 'Pit'
          : 'Frame'
        : b.state === 'upgrading'
          ? 'Upgrade'
          : rioting
            ? 'Riot'
            : offline
              ? 'Offline'
              : queue >= 6
                ? 'Congested'
                : b.out >= TUNING.outputCap
                  ? 'Full'
                  : b.working
                    ? 'Working'
                    : def.input && !input
                      ? 'Starved'
                      : 'Idle';
    const stock = def.storeCap ? Object.values(b.inv).reduce((a, b) => a + b, 0) : 0;
    v.motion(t, state, input, output, stock);
  }

  private animateItems(dt: number): void {
    const w = this.world;
    const seen = new Set<number>();
    const k = 1 - Math.exp(-dt * 14);
    const target = new THREE.Vector3();

    for (const j of w.junctions.values()) {
      const base = worldVec(j);
      j.items.forEach((item, i) => {
        const ring = i % 5;
        const layer = Math.floor(i / 5);
        const a = ring * ((Math.PI * 2) / 5) + layer * 0.6 + 0.4;
        const r = 0.38 - layer * 0.08;
        target.set(base.x + Math.cos(a) * r, 0.16 + layer * 0.2, base.z + Math.sin(a) * r);
        this.placeItem(item.id, item.good, target, k, seen, `j${j.id}`);
      });
    }
    for (const s of w.segments.values()) {
      const c = s.carrier;
      if (!c.load.length) continue;
      const carrier = this.carriers.get(s.id);
      const p = carrier?.position ?? this.segmentPoint(s, c.pos);
      const scale = carrier?.scale.x ?? CREW_SCALE;
      const cargoScale = Math.sqrt(CREW_SCALE);
      const lift = 0.96 * scale;
      const facing = carrier?.rotation.y ?? 0;
      const hold = -0.15 * scale;
      c.load.forEach((item, i) => {
        target.set(p.x + Math.sin(facing) * hold, p.y + lift + i * 0.2 * cargoScale, p.z + Math.cos(facing) * hold);
        this.placeItem(item.id, item.good, target, 1, seen, `c${s.id}`, cargoScale);
      });
    }
    if (this.followItem !== null && !seen.has(this.followItem)) this.followItem = null;
    const cargo = this.followItem !== null ? this.items.get(this.followItem) : null;
    this.cargoRing.visible = !!cargo;
    if (cargo) {
      this.cargoRing.position.copy(cargo.position);
      this.cargoRing.quaternion.copy(this.camera.quaternion);
      this.cargoRing.scale.setScalar(Math.max(0.31, this.viewH * 0.017) + Math.sin(w.time * 5) * 0.04);
      target.copy(cargo.position).setY(0);
      this.target.lerp(target, 1 - Math.exp(-dt * 10));
      this.updateCamera();
    }
    for (const [id, m] of this.items) {
      if (seen.has(id)) continue;
      m.scale.multiplyScalar(0.7);
      if (m.scale.x < 0.01) {
        this.scene.remove(m);
        this.items.delete(id);
      }
    }
  }

  private placeItem(
    id: number,
    good: Good,
    target: THREE.Vector3,
    k: number,
    seen: Set<number>,
    where: string,
    size = 1,
  ): void {
    seen.add(id);
    let m = this.items.get(id);
    if (!m) {
      m = makeGood(good);
      m.position.copy(target);
      m.scale.multiplyScalar(0.2);
      m.userData.where = where;
      m.userData.bounce = 0;
      this.scene.add(m);
      this.items.set(id, m);
    }
    if (m.userData.where !== where) {
      m.userData.where = where;
      m.userData.bounce = 1;
    }
    m.userData.bounce *= 0.84;
    target.y += (m.userData.bounce as number) * 0.32;
    m.position.lerp(target, k);
    const base = m.userData.baseScale as [number, number, number];
    const pop = size * (1 + (m.userData.bounce as number) * 0.35);
    m.scale.x += (base[0] * pop - m.scale.x) * 0.25;
    m.scale.y += (base[1] * pop - m.scale.y) * 0.25;
    m.scale.z += (base[2] * pop - m.scale.z) * 0.25;
  }

  draw(): void {
    this.gl.render(this.scene, this.camera);
  }
}

export function spanCurve(path: Hex[]): THREE.CatmullRomCurve3 {
  const a = worldVec(path[0]);
  const b = worldVec(path[path.length - 1]);
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    pts.push(
      a
        .clone()
        .lerp(b, t)
        .setY(0.18 - Math.sin(Math.PI * t) * 0.35),
    );
  }
  return new THREE.CatmullRomCurve3(pts);
}
