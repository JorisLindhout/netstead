import { DIMENSIONS, VIEW } from '../design/scene';
import { SCENE_PALETTES } from '../design/pigments';
import * as THREE from 'three';
import { PALETTE } from '../palette';
import type { World } from '../sim/world';
import { digitalGrade, roadGrade } from '../sim/wear';
import { worldVec } from './coordinates';
import { SQRT3 } from '../hex';
import { SHARED } from './prefabs';
import { paintedSurface } from './materials';

const pigment = SCENE_PALETTES.roads;

/**
 * Sparse cell-hashed debris on an otherwise flat bed — rocks, pebbles, potholes.
 * Warm dirt gets more clutter; paved/Express stay mostly clean.
 */
function roadBedMaterial() {
  const mat = paintedSurface();
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 roadPos;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n roadPos = (instanceMatrix * vec4(position, 1.)).xz;',
      );
    shader.fragmentShader =
      'varying vec2 roadPos;\nfloat roadHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float warm = clamp((diffuseColor.r - diffuseColor.b) * 2.8 + 0.2, 0.0, 1.0);
        float cool = clamp((diffuseColor.b - diffuseColor.r) * 2.2, 0.0, 1.0);
        float cellScale = mix(2.6, 1.55, warm);
        vec2 cell = floor(roadPos * cellScale);
        vec2 f = fract(roadPos * cellScale);
        float roll = roadHash(cell);
        vec2 center = 0.5 + (vec2(roadHash(cell + 1.7), roadHash(cell + 3.1)) - 0.5) * 0.55;
        float d = length(f - center);
        float rockChance = mix(0.9, 0.72, warm);
        float holeChance = mix(0.97, 0.88, warm);
        float pebbleChance = mix(0.78, 0.55, warm);
        float rock = 0.0;
        float hole = 0.0;
        float pebble = 0.0;
        if (roll > rockChance) {
          float r = mix(0.1, 0.2, roadHash(cell + 4.2));
          rock = smoothstep(r, r * 0.35, d);
        } else if (roll > holeChance) {
          float r = mix(0.16, 0.28, roadHash(cell + 5.5));
          hole = smoothstep(r, r * 0.2, d);
        } else if (roll > pebbleChance) {
          float r = mix(0.04, 0.09, roadHash(cell + 6.8));
          pebble = smoothstep(r, r * 0.25, d);
        }
        vec2 cell2 = floor(roadPos * (cellScale * 0.55) + 19.0);
        float roll2 = roadHash(cell2 + 9.3);
        if (roll2 > mix(0.94, 0.86, warm)) {
          vec2 f2 = fract(roadPos * (cellScale * 0.55) + 19.0);
          vec2 c2 = 0.5 + (vec2(roadHash(cell2 + 2.2), roadHash(cell2 + 7.7)) - 0.5) * 0.4;
          rock = max(rock, smoothstep(0.18, 0.06, length(f2 - c2)) * 0.85);
        }
        float clutter = max(rock, max(hole, pebble));
        // Dirt only — paved/Express stay clean so cell debris does not read as a waffle.
        clutter *= warm * warm * (1.0 - cool);
        vec3 rockTint = diffuseColor.rgb * vec3(0.78, 0.74, 0.7);
        vec3 holeTint = diffuseColor.rgb * vec3(0.55, 0.48, 0.4);
        vec3 pebbleTint = diffuseColor.rgb * vec3(1.12, 1.08, 1.02);
        vec3 detail = mix(mix(diffuseColor.rgb, holeTint, hole), rockTint, rock);
        detail = mix(detail, pebbleTint, pebble);
        diffuseColor.rgb = mix(diffuseColor.rgb, detail, clamp(clutter * 1.15, 0.0, 1.0));`,
      );
  };
  mat.customProgramCacheKey = () => 'road-bed-debris-v1';
  return mat;
}

export class Roads {
  private beds: THREE.InstancedMesh;
  private corners: THREE.InstancedMesh;
  private detail: THREE.InstancedMesh;
  private joints: THREE.InstancedMesh;

  constructor(scene: THREE.Scene, world: World) {
    const bedMaterial = roadBedMaterial();
    const detailMaterial = paintedSurface();
    const landCount = Math.max(32, [...world.tiles.values()].filter((t) => t.land >= 0).length);
    // Beds only; fiber/sleeves/doors stay on the detail batch.
    this.beds = new THREE.InstancedMesh(SHARED.box, bedMaterial, landCount * 24);
    this.corners = new THREE.InstancedMesh(SHARED.cyl, bedMaterial, world.tiles.size);
    this.detail = new THREE.InstancedMesh(SHARED.box, detailMaterial, landCount * 24);
    // Pipe-diameter bend joins only — same material family as fiber, not fat caps.
    this.joints = new THREE.InstancedMesh(SHARED.cyl, paintedSurface(), landCount * 4);
    this.beds.frustumCulled =
      this.corners.frustumCulled =
      this.detail.frustumCulled =
      this.joints.frustumCulled =
        false;
    scene.add(this.beds, this.corners, this.detail, this.joints);
  }

  sync(w: World) {
    this.beds.count = this.corners.count = this.detail.count = this.joints.count = 0;
    const stamp = new THREE.Object3D();
    const color = new THREE.Color();
    const place = (mesh: THREE.InstancedMesh) => {
      if (mesh.count >= mesh.instanceMatrix.count) return;
      stamp.updateMatrix();
      mesh.setMatrixAt(mesh.count, stamp.matrix);
      mesh.setColorAt(mesh.count++, color);
    };
    const dense = w.segments.size > VIEW.denseRoadThreshold;
    for (const s of w.segments.values()) {
      if (s.span) continue;
      const surface = roadGrade(s.roadWear);
      const fiberGrade = digitalGrade(s.digitalWear);
      const bed = s.express
        ? PALETTE.accent
        : surface === 2
          ? pigment.pavedBed
          : surface === 1
            ? pigment.packedBed
            : dense
              ? pigment.denseBed
              : PALETTE.clayLight;
      color.setHex(bed);
      const width = s.express
        ? DIMENSIONS.expressRoadWidth
        : surface === 2
          ? DIMENSIONS.pavedRoadWidth
          : surface === 1
            ? DIMENSIONS.packedRoadWidth
            : dense
              ? DIMENSIONS.denseRoadWidth
              : DIMENSIONS.roadWidth;
      for (let i = 1; i < s.path.length; i++) {
        const p = worldVec(s.path[i], DIMENSIONS.roadHeight);
        if (i < s.path.length - 1) {
          stamp.scale.set(width * 0.5, DIMENSIONS.roadBed, width * 0.5);
          stamp.position.copy(p);
          place(this.corners);
        }
        const a = worldVec(s.path[i - 1], DIMENSIONS.roadHeight);
        stamp.position.copy(a).lerp(p, 0.5);
        stamp.scale.set(SQRT3, DIMENSIONS.roadBed, width);
        stamp.rotation.y = -Math.atan2(p.z - a.z, p.x - a.x);
        place(this.beds);
        const along = p.clone().sub(a).normalize();
        const shoulder = new THREE.Vector3(-along.z, 0, along.x);
        const fiberTint = s.express
          ? pigment.expressFiber
          : fiberGrade === 2
            ? pigment.hardenedFiber
            : fiberGrade === 1
              ? pigment.conditionedFiber
              : dense
                ? pigment.denseFiber
                : pigment.fiber;
        const fiberWidth = s.express
          ? DIMENSIONS.expressFiberWidth
          : fiberGrade > 0
            ? DIMENSIONS.fiberWidth * (1 + 0.12 * fiberGrade)
            : dense
              ? DIMENSIONS.denseFiberWidth
              : DIMENSIONS.fiberWidth;
        // Miter shoulder fibers to the true join, then a pipe-diameter disc fills the
        // square-butt notch (radius ≈ half fiber width — not a fat cap).
        const fiberThick = dense && !s.express && fiberGrade === 0 ? DIMENSIONS.denseFiberThick : DIMENSIONS.fiberThick;
        const shoulderDist = width / 2 - 0.027;
        let shoulderPrev: THREE.Vector3 | null = null;
        let shoulderNext: THREE.Vector3 | null = null;
        if (i > 1) {
          const prev = worldVec(s.path[i - 2], DIMENSIONS.roadHeight);
          const alongIn = a.clone().sub(prev);
          alongIn.y = 0;
          if (alongIn.lengthSq() > 1e-8) {
            alongIn.normalize();
            if (alongIn.dot(along) < 0.98) shoulderPrev = new THREE.Vector3(-alongIn.z, 0, alongIn.x);
          }
        }
        if (i < s.path.length - 1) {
          const next = worldVec(s.path[i + 1], DIMENSIONS.roadHeight);
          const alongNext = next.clone().sub(p);
          alongNext.y = 0;
          if (alongNext.lengthSq() > 1e-8) {
            alongNext.normalize();
            if (along.dot(alongNext) < 0.98) shoulderNext = new THREE.Vector3(-alongNext.z, 0, alongNext.x);
          }
        }
        const shoulderMiter = (vertex: THREE.Vector3, nA: THREE.Vector3, nB: THREE.Vector3) => {
          const join = nA.clone().add(nB);
          if (join.lengthSq() < 1e-6) return vertex.clone().addScaledVector(nA, shoulderDist);
          join.normalize();
          return vertex.clone().addScaledVector(join, shoulderDist / Math.max(0.35, join.dot(nA)));
        };
        for (const side of s.express ? [-1, 1] : [1]) {
          const n = shoulder.clone().multiplyScalar(side);
          const start = shoulderPrev
            ? shoulderMiter(a, shoulderPrev.clone().multiplyScalar(side), n)
            : a.clone().addScaledVector(n, shoulderDist);
          const end = shoulderNext
            ? shoulderMiter(p, n, shoulderNext.clone().multiplyScalar(side))
            : p.clone().addScaledVector(n, shoulderDist);
          const span = end.clone().sub(start);
          span.y = 0;
          color.setHex(fiberTint);
          stamp.position.copy(start).add(end).multiplyScalar(0.5);
          stamp.position.y = DIMENSIONS.fiberLift;
          stamp.rotation.y = -Math.atan2(span.z, span.x);
          stamp.scale.set(Math.max(0.05, span.length()), fiberThick, fiberWidth);
          place(this.detail);
          if (shoulderNext) {
            const rad = fiberWidth * 0.5;
            stamp.position.copy(end);
            stamp.position.y = DIMENSIONS.fiberLift + 0.001;
            stamp.rotation.set(0, 0, 0);
            stamp.scale.set(rad, fiberThick * 1.05, rad);
            place(this.joints);
          }
        }
        color.setHex(bed);
      }
    }
    for (const b of w.buildings.values()) {
      const door = w.junctions.get(b.door);
      if (!door) continue;
      const a = worldVec(b, DIMENSIONS.doorPathY),
        d = worldVec(door, DIMENSIONS.doorPathY);
      stamp.rotation.y = -Math.atan2(d.z - a.z, d.x - a.x);
      stamp.position.copy(a).lerp(d, 0.57);
      stamp.scale.set(0.985, 0.065, 0.148);
      color.setHex(pigment.doorLead);
      place(this.detail);
      stamp.position.y = DIMENSIONS.doorLightY;
      stamp.scale.set(0.965, 0.025, 0.052);
      color.setHex(pigment.doorLight);
      place(this.detail);
      stamp.position.copy(a).lerp(d, 0.752);
      stamp.scale.set(0.159, 0.157, 0.225);
      color.setHex(pigment.doorSocket);
      place(this.detail);
    }
    for (const mesh of [this.beds, this.corners, this.detail, this.joints]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
}
