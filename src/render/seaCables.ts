import { translucentOverlay, paintedSurface, illuminatedSurface, flatSurface } from './materials';
import { SCENE_PALETTES } from '../design/pigments';
import * as THREE from 'three';
import { PALETTE } from '../palette';
import type { World, Segment } from '../sim/world';
import type { Hex } from '../hex';
import { worldVec } from './coordinates';
import { SHARED } from './prefabs';
import { DIMENSIONS, MOTION, ILLUMINATION } from '../design/scene';

const pigment = SCENE_PALETTES.seaCables;

interface SpanView {
  group: THREE.Group;
  mesh: THREE.Mesh;
  curve: THREE.CatmullRomCurve3;
  beads: THREE.Mesh[];
  connectedAt: number;
}

function spanMaterial(ghost: boolean): THREE.Material {
  if (ghost) {
    return translucentOverlay(0.16, { color: PALETTE.accent });
  }
  return illuminatedSurface(PALETTE.accent, ILLUMINATION.cable);
}

export function addSpanEnds(group: THREE.Group, curve: THREE.CatmullRomCurve3): void {
  const mat = illuminatedSurface(PALETTE.accent, ILLUMINATION.cableTerminal);
  const ink = paintedSurface(PALETTE.ink);
  for (const t of [0, 1]) {
    const p = curve.getPointAt(t);
    const base = new THREE.Mesh(SHARED.cyl, ink);
    base.scale.set(...DIMENSIONS.cableBase);
    base.position.set(p.x, DIMENSIONS.terminalHeight, p.z);
    const collar = new THREE.Mesh(SHARED.torus, paintedSurface(pigment.collar));
    collar.rotation.x = Math.PI / 2;
    collar.scale.set(...DIMENSIONS.cableCollar);
    collar.position.set(p.x, 0.228, p.z);
    group.add(collar);
    const cap = new THREE.Mesh(SHARED.dome, mat);
    cap.scale.set(...DIMENSIONS.cableCap);
    cap.position.set(p.x, 0.24, p.z);
    group.add(base, cap);
  }
}

function makeBeads(n: number): THREE.Mesh[] {
  const mat = flatSurface(pigment.signal);
  const beads: THREE.Mesh[] = [];
  for (let i = 0; i < n; i++) {
    const b = new THREE.Mesh(SHARED.sphere, mat);
    b.scale.setScalar(0.11);
    beads.push(b);
  }
  return beads;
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

export class SeaCables {
  private spans = new Map<number, SpanView>();
  private project: {
    group: THREE.Group;
    mesh: THREE.Mesh;
    ghost: THREE.Mesh;
    beads: THREE.Mesh[];
    curve: THREE.CatmullRomCurve3;
    key: string;
  } | null = null;

  constructor(
    private scene: THREE.Scene,
    private world: World,
  ) {}
  sync(initial: boolean) {
    const w = this.world;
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
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 72, DIMENSIONS.cableRadius, 12), spanMaterial(false));
      const beads = makeBeads(6);
      group.add(mesh, ...beads);
      addSpanEnds(group, curve);
      this.scene.add(group);
      this.spans.set(s.id, { group, mesh, curve, beads, connectedAt: initial ? -10 : w.time });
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
      const geo = new THREE.TubeGeometry(curve, 72, DIMENSIONS.cableRadius, 12);
      const mesh = new THREE.Mesh(geo, spanMaterial(false));
      const ghost = new THREE.Mesh(geo.clone(), spanMaterial(true));
      const beads = makeBeads(4);
      const group = new THREE.Group();
      group.add(ghost, mesh, ...beads);
      addSpanEnds(group, curve);
      this.scene.add(group);
      this.project = { group, mesh, ghost, beads, curve, key };
    }
  }
  segmentPoint(s: Segment, pos: number): THREE.Vector3 {
    const span = this.spans.get(s.id);
    if (span) {
      const u = Math.min(1, Math.max(0, pos));
      const p = span.curve.getPointAt(u);
      const a = span.curve.getPointAt(0);
      const b = span.curve.getPointAt(1);
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      // Ride cleanly alongside the cable in open water and bow clear of the shore terminal domes at both ends.
      const nx = -dz / len;
      const nz = dx / len;
      const endClearance = 0.22 * Math.cos(Math.PI * u) ** 4;
      const offset = 0.72 + endClearance;
      return new THREE.Vector3(p.x + nx * offset, 0.03, p.z + nz * offset);
    }
    const t = pos * s.len;
    const i = Math.min(s.len - 1, Math.floor(t));
    const a = worldVec(s.path[i]);
    const b = worldVec(s.path[i + 1]);
    return a.lerp(b, t - i);
  }

  update(t: number): void {
    const w = this.world;
    for (const [id, v] of this.spans) {
      const seg = w.segments.get(id);
      const express = seg?.express;
      const fouled = (seg?.foul ?? 0) > 0;
      const elapsed = t - v.connectedAt;
      const celebration = elapsed < 0 ? 0 : Math.max(0, 1 - elapsed / 4);
      const mat = v.mesh.material as THREE.MeshLambertMaterial;
      mat.color.setHex(fouled ? pigment.fouled : express ? pigment.express : PALETTE.accent);
      mat.emissiveIntensity = fouled ? 0.15 : 1 + celebration * (2 + Math.sin(t * 8) * 2);
      v.beads.forEach((b, i) => {
        const u = (t * (express ? MOTION.expressCable : MOTION.cable) + i / v.beads.length) % 1;
        b.position.copy(v.curve.getPointAt(u));
        b.position.y = Math.max(DIMENSIONS.cablePulseFloor, b.position.y + DIMENSIONS.cablePulseLift);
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
        b.position.y = Math.max(DIMENSIONS.cablePulseFloor, b.position.y + DIMENSIONS.cablePulseLift);
        b.visible = prog > 0.05;
      });
    }
  }
}
