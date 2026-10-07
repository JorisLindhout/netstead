import * as THREE from 'three';
import { BUILDINGS, type Good } from '../defs';
import { type Hex, SQRT3, fromWorld, hkey, toWorld } from '../hex';
import { PALETTE } from '../palette';
import type { Building, Segment, World } from '../sim/world';
import {
  type Glyph,
  SHARED,
  makeBuildingGlyph,
  makeCarrier,
  makeGood,
  makeJunction,
  makePatchGlyph,
} from './glyphs';

const CAM_DIR = new THREE.Vector3(0, 1, 0.78).normalize();
const DIM = new THREE.Color(PALETTE.dim);
const SAD = new THREE.Color(PALETTE.softInk);

interface BuildingView {
  glyph: Glyph;
  tier: 1 | 2;
  site: THREE.Mesh | null;
}

function worldVec(h: Hex, y = 0): THREE.Vector3 {
  const w = toWorld(h);
  return new THREE.Vector3(w.x, y, w.z);
}

export class Renderer {
  readonly gl: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  readonly target = new THREE.Vector3();
  viewH = 20;

  private world: World;
  private ground!: THREE.InstancedMesh;
  private groundIndex = new Map<number, number>();
  private groundColors: number[] = [];
  private patches: THREE.Group[] = [];
  private roads = new THREE.Group();
  private spans = new Map<number, { mesh: THREE.Mesh; curve: THREE.CatmullRomCurve3 }>();
  private project: { mesh: THREE.Mesh; ghost: THREE.Mesh; key: string } | null = null;
  private buildings = new Map<number, BuildingView>();
  private junctions = new Map<number, THREE.Group>();
  private carriers = new Map<number, THREE.Group>();
  private items = new Map<number, THREE.Mesh>();
  private highlight: THREE.InstancedMesh;
  private preview = new THREE.Group();
  private selection: THREE.Mesh;
  private syncedVersion = -1;
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  constructor(canvas: HTMLCanvasElement, world: World) {
    this.world = world;
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.gl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.scene.background = new THREE.Color(PALETTE.sky);
    this.scene.fog = new THREE.Fog(PALETTE.sky, 60, 140);

    this.scene.add(new THREE.HemisphereLight(0xfff6e8, 0xc9a58c, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.5);
    sun.position.set(-6, 12, 8);
    this.scene.add(sun);

    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400),
      new THREE.MeshLambertMaterial({ color: PALETTE.deep }),
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = -0.32;
    this.scene.add(water);

    this.buildGround();
    this.scene.add(this.roads);
    this.scene.add(this.preview);

    const hex = new THREE.Shape();
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + (i * Math.PI) / 3;
      const x = Math.cos(a) * 0.84;
      const y = Math.sin(a) * 0.84;
      if (i === 0) hex.moveTo(x, y);
      else hex.lineTo(x, y);
    }
    const hlGeo = new THREE.ShapeGeometry(hex).rotateX(-Math.PI / 2);
    const hlMat = new THREE.MeshBasicMaterial({ color: PALETTE.accent, transparent: true, opacity: 0.32, depthWrite: false });
    this.highlight = new THREE.InstancedMesh(hlGeo, hlMat, world.tiles.size);
    this.highlight.count = 0;
    this.highlight.frustumCulled = false;
    this.highlight.renderOrder = 2;
    this.scene.add(this.highlight);

    this.selection = new THREE.Mesh(
      SHARED.torus,
      new THREE.MeshBasicMaterial({ color: PALETTE.accent, transparent: true, opacity: 0.9 }),
    );
    this.selection.rotation.x = Math.PI / 2;
    this.selection.scale.set(0.8, 0.8, 0.4);
    this.selection.visible = false;
    this.scene.add(this.selection);

    const nest = [...world.buildings.values()].find((b) => b.kind === 'nest')!;
    this.target.copy(worldVec(nest));
    this.resize();
  }

  // ------------------------------------------------------------ camera

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.gl.setSize(w, h, false);
    const aspect = w / h;
    if (this.syncedVersion === -1) this.viewH = aspect < 1 ? 22 / aspect : 26;
    this.updateCamera();
  }

  updateCamera(): void {
    const aspect = window.innerWidth / window.innerHeight;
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
  }

  groundAt(clientX: number, clientY: number): THREE.Vector3 | null {
    const ndc = new THREE.Vector2((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const out = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.groundPlane, out);
  }

  hexAt(clientX: number, clientY: number): Hex | null {
    const p = this.groundAt(clientX, clientY);
    return p ? fromWorld(p.x, p.z) : null;
  }

  panBy(dx: number, dz: number): void {
    this.target.x += dx;
    this.target.z += dz;
    this.target.x = Math.max(-25, Math.min(55, this.target.x));
    this.target.z = Math.max(-30, Math.min(25, this.target.z));
    this.updateCamera();
  }

  zoomAt(factor: number, clientX: number, clientY: number): void {
    const before = this.groundAt(clientX, clientY);
    this.viewH *= factor;
    this.updateCamera();
    const after = this.groundAt(clientX, clientY);
    if (before && after) this.panBy(before.x - after.x, before.z - after.z);
  }

  // -------------------------------------------------------- overlays

  setHighlight(hexes: Hex[]): void {
    const m = new THREE.Matrix4();
    hexes.forEach((h, i) => {
      const p = worldVec(h, 0.07);
      m.makeTranslation(p.x, p.y, p.z);
      this.highlight.setMatrixAt(i, m);
    });
    this.highlight.count = hexes.length;
    this.highlight.instanceMatrix.needsUpdate = true;
  }

  setPreview(hexes: Hex[], ok: boolean, span = false): void {
    this.preview.clear();
    if (hexes.length === 0) return;
    const mat = new THREE.MeshBasicMaterial({
      color: ok ? (span ? PALETTE.accent : PALETTE.ink) : PALETTE.clay,
      transparent: true,
      opacity: ok ? 0.75 : 0.5,
    });
    for (const h of hexes) {
      const dot = new THREE.Mesh(SHARED.cyl, mat);
      dot.scale.set(0.2, 0.04, 0.2);
      dot.position.copy(worldVec(h, 0.06));
      this.preview.add(dot);
    }
    for (let i = 1; i < hexes.length; i++) {
      const a = worldVec(hexes[i - 1], 0.05);
      const b = worldVec(hexes[i], 0.05);
      const bar = new THREE.Mesh(SHARED.box, mat);
      bar.position.copy(a).lerp(b, 0.5);
      bar.scale.set(a.distanceTo(b), 0.03, 0.12);
      bar.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
      this.preview.add(bar);
    }
  }

  setSelection(h: Hex | null): void {
    this.selection.visible = !!h;
    if (h) this.selection.position.copy(worldVec(h, 0.06));
  }

  // ----------------------------------------------------------- statics

  private buildGround(): void {
    const tiles = [...this.world.tiles.values()].filter((t) => t.land >= 0);
    const geo = new THREE.CylinderGeometry(0.97, 1.0, 0.6, 6);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.ground = new THREE.InstancedMesh(geo, mat, tiles.length);
    const m = new THREE.Matrix4();
    tiles.forEach((t, i) => {
      const p = worldVec(t);
      const lift = (((t.q * 73856093) ^ (t.r * 19349663)) & 7) / 7;
      m.makeTranslation(p.x, -0.3 + lift * 0.04, p.z);
      this.ground.setMatrixAt(i, m);
      this.groundIndex.set(hkey(t.q, t.r), i);
      this.groundColors[i] = lift;
      if (t.patch) {
        const g = makePatchGlyph(t.patch, (t.q * 7 + t.r * 13) % 10);
        g.position.copy(p);
        g.userData.land = t.land;
        this.patches.push(g);
        this.scene.add(g);
      }
    });
    this.scene.add(this.ground);
    this.recolorGround();
  }

  private recolorGround(): void {
    const c = new THREE.Color();
    for (const [key, i] of this.groundIndex) {
      const t = this.world.tiles.get(key)!;
      const land = this.world.lands[t.land];
      const base = t.land === 0 ? PALETTE.land : land.reached ? PALETTE.landFar : PALETTE.landHaze;
      c.set(base).offsetHSL(0, 0, (this.groundColors[i] - 0.5) * 0.025);
      this.ground.setColorAt(i, c);
    }
    if (this.ground.instanceColor) this.ground.instanceColor.needsUpdate = true;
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

    // Roads are cheap enough to rebuild on every structural change.
    this.roads.clear();
    const roadMat = new THREE.MeshLambertMaterial({ color: PALETTE.clayLight });
    for (const s of w.segments.values()) {
      if (s.span) continue;
      for (let i = 0; i < s.path.length; i++) {
        const p = worldVec(s.path[i], 0.02);
        if (i > 0 && i < s.path.length - 1) {
          const node = new THREE.Mesh(SHARED.cyl, roadMat);
          node.scale.set(0.15, 0.04, 0.15);
          node.position.copy(p);
          this.roads.add(node);
        }
        if (i === 0) continue;
        const a = worldVec(s.path[i - 1], 0.02);
        const bar = new THREE.Mesh(SHARED.box, roadMat);
        bar.position.copy(a).lerp(p, 0.5);
        bar.scale.set(SQRT3, 0.04, 0.28);
        bar.rotation.y = -Math.atan2(p.z - a.z, p.x - a.x);
        this.roads.add(bar);
      }
    }

    // Spans
    for (const [id, v] of this.spans) {
      if (!w.segments.has(id)) {
        this.scene.remove(v.mesh);
        this.spans.delete(id);
      }
    }
    for (const s of w.segments.values()) {
      if (!s.span || this.spans.has(s.id)) continue;
      const curve = spanCurve(s.path);
      const mesh = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 64, 0.17, 10),
        new THREE.MeshLambertMaterial({ color: PALETTE.accent }),
      );
      this.scene.add(mesh);
      this.spans.set(s.id, { mesh, curve });
    }

    // Span project
    const p = w.project;
    const key = p ? `${p.from}:${p.to.q},${p.to.r}` : '';
    if (this.project && this.project.key !== key) {
      this.scene.remove(this.project.mesh, this.project.ghost);
      this.project = null;
    }
    if (p && !this.project) {
      const fromJ = w.junctions.get(p.from)!;
      const curve = spanCurve(p.path.map((h, i) => (i === 0 ? fromJ : h)));
      const geo = new THREE.TubeGeometry(curve, 64, 0.17, 10);
      const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: PALETTE.accent }));
      const ghost = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ color: PALETTE.accent, transparent: true, opacity: 0.18, depthWrite: false }),
      );
      this.scene.add(mesh, ghost);
      this.project = { mesh, ghost, key };
    }

    // Junctions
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

    // Buildings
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
      this.buildings.set(b.id, { glyph, tier: b.tier, site: null });
    }

    // Carriers
    for (const [id, g] of this.carriers) {
      if (!w.segments.has(id)) {
        this.scene.remove(g);
        this.carriers.delete(id);
      }
    }
    for (const s of w.segments.values()) {
      if (this.carriers.has(s.id)) continue;
      const g = makeCarrier();
      g.userData.phase = Math.random() * 6;
      g.position.copy(this.segmentPoint(s, s.carrier.pos));
      this.scene.add(g);
      this.carriers.set(s.id, g);
    }
  }

  // ---------------------------------------------------------- dynamics

  private segmentPoint(s: Segment, pos: number): THREE.Vector3 {
    const span = this.spans.get(s.id);
    if (span) return span.curve.getPointAt(Math.min(1, Math.max(0, pos)));
    const t = pos * s.len;
    const i = Math.min(s.len - 1, Math.floor(t));
    const a = worldVec(s.path[i]);
    const b = worldVec(s.path[i + 1]);
    return a.lerp(b, t - i);
  }

  render(dt: number): void {
    const w = this.world;
    if (w.version !== this.syncedVersion) {
      this.syncStatics();
      this.syncedVersion = w.version;
    }
    const t = w.time;
    this.selection.rotation.z += dt * 0.6;

    for (const p of this.patches) {
      p.traverse((o) => {
        if (o.userData.ripple) {
          const k = (t * 0.4 + p.position.x) % 1;
          o.scale.setScalar(0.25 + k * 0.35);
          ((o as THREE.Mesh).material as THREE.MeshLambertMaterial).opacity = 1 - k;
          ((o as THREE.Mesh).material as THREE.MeshLambertMaterial).transparent = true;
        }
        if (o.userData.bobble !== undefined) o.position.y = 0.24 + Math.sin(t * 1.5 + (o.userData.bobble as number) * 2) * 0.05;
      });
    }

    for (const [id, v] of this.buildings) this.animateBuilding(w.buildings.get(id)!, v, t);

    if (this.project && w.project) {
      const geo = this.project.mesh.geometry;
      const count = geo.index ? geo.index.count : 0;
      const n = Math.floor((count * w.project.progress) / 6) * 6;
      geo.setDrawRange(0, n);
      this.project.ghost.geometry.setDrawRange(0, Infinity);
      (this.project.ghost.material as THREE.MeshBasicMaterial).opacity = 0.14 + Math.sin(t * 2) * 0.05;
    }

    for (const [id, g] of this.carriers) {
      const s = w.segments.get(id)!;
      const c = s.carrier;
      const pos = this.segmentPoint(s, c.pos);
      if (c.moving) g.userData.phase += dt * (s.span ? 6 : 11);
      const bob = c.moving ? Math.abs(Math.sin(g.userData.phase)) * 0.1 : Math.sin(t * 2 + id) * 0.015;
      g.position.set(pos.x, pos.y + bob, pos.z);
      const body = g.userData.body as THREE.Mesh;
      const squash = c.moving ? 1 - Math.abs(Math.cos(g.userData.phase)) * 0.1 : 1;
      body.scale.set(0.24 / Math.sqrt(squash), 0.2 * squash, 0.24 / Math.sqrt(squash));
      if (c.blocked > 0) body.rotation.z = Math.sin(t * 8) * 0.12;
      else body.rotation.z *= 0.9;
    }

    this.animateItems(dt);
  }

  private animateBuilding(b: Building, v: BuildingView, t: number): void {
    const g = v.glyph;
    const def = BUILDINGS[b.kind];
    const building = b.state !== 'active';

    if (building) {
      const p = b.state === 'site' ? (b.got / Math.max(1, b.need)) * 0.5 + b.buildProgress * 0.5 : 1;
      const s = b.state === 'site' ? 0.35 + 0.65 * p : 1;
      g.body.scale.set(s, s, s);
      for (const { m } of g.mats) {
        m.transparent = true;
        m.opacity = b.state === 'site' ? 0.45 : 0.75 + Math.sin(t * 5) * 0.15;
      }
      if (!v.site) {
        v.site = new THREE.Mesh(SHARED.thinRing, new THREE.MeshLambertMaterial({ color: PALETTE.clay }));
        v.site.rotation.x = Math.PI / 2;
        v.site.scale.set(0.72, 0.72, 0.72);
        v.site.position.y = 0.05;
        g.root.add(v.site);
      }
      v.site.rotation.z = t * 0.8;
      return;
    }
    if (v.site) {
      g.root.remove(v.site);
      v.site = null;
      for (const { m } of g.mats) {
        m.transparent = false;
        m.opacity = 1;
      }
    }

    const amp = b.working ? 0.04 : 0.012;
    const rate = b.working ? 2.6 * Math.max(0.4, b.warm) : 1;
    const breath = 1 + Math.sin(t * rate + b.id) * amp;
    const sq = b.pulse;
    let jitter = 0;

    if (b.kind === 'neighbor') {
      const { room, neighbors } = this.world.stats;
      const crowd = neighbors > room ? 1 - room / neighbors : 0;
      jitter = Math.sin(t * 18 + b.id) * 0.04 * crowd;
      const sadness = 1 - Math.min(1, b.sat / 0.7);
      g.mats[0].m.color.copy(g.mats[0].base).lerp(SAD, sadness * 0.75);
      g.body.position.y = Math.abs(Math.sin(t * 1.2 + b.id)) * 0.04 * b.sat;
    } else if (def.warmth > 0 || b.kind === 'heart') {
      const dim = b.kind === 'heart' ? (b.working ? 0 : 0.5) : b.wantWork ? (1 - b.warm) * 0.6 : 0.1;
      for (const { m, base } of g.mats) m.color.copy(base).lerp(DIM, dim);
    }
    if (g.heartMat) {
      const lit = b.working ? 0.35 + Math.sin(t * 3 + b.id) * 0.12 : 0;
      g.heartMat.emissive.setHex(PALETTE.accent).multiplyScalar(lit);
    }

    g.body.scale.set((1 + sq * 0.12) * breath, (1 - sq * 0.18) * (2 - breath), (1 + sq * 0.12) * breath);
    g.body.position.x = jitter;

    if (g.inSlots.length && def.input) {
      const n = b.inv[def.input];
      g.inSlots.forEach((m, i) => (m.visible = i < n));
    }
    if (g.outSlots.length) g.outSlots.forEach((m, i) => (m.visible = i < b.out));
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
        const r = 0.34 - layer * 0.08;
        target.set(base.x + Math.cos(a) * r, 0.12 + layer * 0.17, base.z + Math.sin(a) * r);
        this.placeItem(item.id, item.good, target, k, seen);
      });
    }
    for (const s of w.segments.values()) {
      const c = s.carrier;
      if (!c.load.length) continue;
      const p = this.carriers.get(s.id)?.position ?? this.segmentPoint(s, c.pos);
      c.load.forEach((item, i) => {
        target.set(p.x, p.y + 0.48 + i * 0.18, p.z);
        this.placeItem(item.id, item.good, target, 1, seen);
      });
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

  private placeItem(id: number, good: Good, target: THREE.Vector3, k: number, seen: Set<number>): void {
    seen.add(id);
    let m = this.items.get(id);
    if (!m) {
      m = makeGood(good);
      m.position.copy(target);
      m.scale.multiplyScalar(0.2);
      this.scene.add(m);
      this.items.set(id, m);
    }
    m.position.lerp(target, k);
    const base = m.userData.baseScale as [number, number, number];
    m.scale.x += (base[0] - m.scale.x) * 0.2;
    m.scale.y += (base[1] - m.scale.y) * 0.2;
    m.scale.z += (base[2] - m.scale.z) * 0.2;
  }

  draw(): void {
    this.gl.render(this.scene, this.camera);
  }
}

function spanCurve(path: Hex[]): THREE.CatmullRomCurve3 {
  const a = worldVec(path[0]);
  const b = worldVec(path[path.length - 1]);
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    pts.push(a.clone().lerp(b, t).setY(0.12 + Math.sin(Math.PI * t) * 0.9));
  }
  return new THREE.CatmullRomCurve3(pts);
}
