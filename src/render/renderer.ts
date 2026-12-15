import { LivingScene } from './living';
import { walkout } from './walkout';
import { FRAME_AT } from './construction';
import { animate } from './motion';
import { CREW_SCALE, occupation, pose } from './props';
import * as THREE from 'three';
import { BUILDINGS, TUNING, type Good, type BuildingKind } from '../defs';
import { type Hex, SQRT3, add, DOOR_DIR, fromWorld } from '../hex';
import { PALETTE } from '../palette';
import type { Building, Worker, World } from '../sim/world';
import {
  type Glyph,
  SHARED,
  makeBuildingGlyph,
  makeCarrier,
  makeCrew,
  makeGood,
  makeJunction,
  makeLaunch,
} from './prefabs';

import { Coast } from './coast';
import { Network, type Overlay } from './network';

import { DIMENSIONS, LIGHTING, MOTION, crewStride } from '../design/scene';
import { Roads } from './roads';
import { SeaCables } from './seaCables';
import { Terrain } from './terrain';
import { worldVec } from './coordinates';
export { addSpanEnds, spanCurve } from './seaCables';

const CAM_DIR = new THREE.Vector3(0, 1, 0.78).normalize();

interface BuildingView {
  glyph: Glyph;
  tier: 1 | 2 | 3;
  motion: ReturnType<typeof animate>;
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
  private readonly sun = new THREE.DirectionalLight(LIGHTING.sunlight, 1.65);
  private readonly sky = new THREE.HemisphereLight(LIGHTING.daylight, LIGHTING.bounce, 1.75);
  private readonly daylight = new THREE.Color(LIGHTING.daylight);
  private readonly twilight = new THREE.Color(LIGHTING.twilight);
  private readonly daySky = new THREE.Color(LIGHTING.daySky);
  private readonly nightSky = new THREE.Color(LIGHTING.nightSky);
  private readonly dayFog = new THREE.Color(LIGHTING.dayFog);
  private readonly nightFog = new THREE.Color(LIGHTING.nightFog);
  private readonly skyBackdrop = new THREE.Color(LIGHTING.daySky);
  private readonly ghosts = new Map<BuildingKind, Glyph>();
  private readonly ghostDoor = makeJunction();
  private readonly previewMat = new THREE.MeshBasicMaterial({ transparent: true });
  private readonly world: World;
  private readonly streets: Roads;
  private readonly cables: SeaCables;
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

    this.terrain = new Terrain(this.scene, world);
    // Allow every shore tile to reach the center, with two tiles of
    // breathing room for the HUD, even on narrow screens and older maps.
    this.terrain.cameraBounds.expandByScalar(2 * SQRT3);
    this.streets = new Roads(this.scene, world);
    this.cables = new SeaCables(this.scene, world);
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

  private readonly terrain: Terrain;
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
    this.terrain.cameraBounds.clampPoint(this.target, this.target);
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

  private syncStatics(): void {
    const w = this.world;
    this.terrain.recolorGround();
    this.coast.landscape(w);
    this.streets.sync(w);
    this.cables.sync(this.syncedVersion < 0);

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
      g.position.copy(this.cables.segmentPoint(s, s.carrier.pos));
      this.scene.add(g);
      this.carriers.set(s.id, g);
    }
  }

  // ---------------------------------------------------------- dynamics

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

    this.terrain.update(t);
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

    this.cables.update(t);

    for (const [id, g] of this.carriers) {
      const s = w.segments.get(id)!;
      const c = s.carrier;
      const pos = this.cables.segmentPoint(s, c.pos);
      // Pace the gait by actual travel, including half speed and pause.
      const travel = Math.abs(c.pos - g.userData.lastPos) * s.len;
      g.userData.lastPos = c.pos;
      if (c.moving) {
        g.userData.phase += travel * (s.express ? MOTION.expressStride : MOTION.regularStride);
        const ahead = this.cables.segmentPoint(s, THREE.MathUtils.clamp(c.pos + (c.end ? 0.04 : -0.04), 0, 1));
        const dx = ahead.x - pos.x;
        const dz = ahead.z - pos.z;
        if (dx * dx + dz * dz > 1e-6) g.rotation.y = Math.atan2(dx, dz);
      }
      const bob = c.moving ? Math.abs(Math.sin(g.userData.phase)) * DIMENSIONS.crewBob * CREW_SCALE : 0;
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
      target.copy(this.cables.segmentPoint(walk.seg, walk.t));
      const forward = worker.path[worker.pathI] === walk.seg.a;
      const ahead = this.cables.segmentPoint(walk.seg, THREE.MathUtils.clamp(walk.t + (forward ? 0.04 : -0.04), 0, 1));
      if (!walk.seg.span && Math.abs(walk.t - walk.seg.carrier.pos) * walk.seg.len < 0.52) {
        g.userData.waveUntil = t + 0.63;
        const carrier = this.carriers.get(walk.seg.id);
        if (carrier) carrier.userData.waveUntil = t + 0.63;
      }
      const dx = ahead.x - target.x;
      const dz = ahead.z - target.z;
      if (dx * dx + dz * dz > 1e-6) g.rotation.y = Math.atan2(dx, dz);
      const bob = Math.abs(crewStride(t, worker.id)) * DIMENSIONS.crewBob * CREW_SCALE;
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
      const p = carrier?.position ?? this.cables.segmentPoint(s, c.pos);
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
