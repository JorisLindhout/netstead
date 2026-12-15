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

/** Dirt mottling → packed wear → fine paved speckles. Pipelines stay untextured. */
function roadBedMaterial() {
  const mat = paintedSurface();
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute float aGrain;\nvarying vec2 roadPos;\nvarying float roadGrain;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nroadPos = (instanceMatrix * vec4( position, 1.0 ) ).xz;\nroadGrain = aGrain;',
      );
    shader.fragmentShader =
      'varying vec2 roadPos;\nvarying float roadGrain;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float g = clamp(roadGrain, 0.0, 1.0);
        float freq = mix(2.6, 0.95, g);
        vec2 p = roadPos * freq + 0.22 * sin(roadPos.yx * mix(3.1, 1.4, g));
        float soft = sin(p.x * 0.86 + p.y * 0.35) * cos(p.y * 1.23) + 0.32 * sin(dot(p, vec2(3.6, -2.3)));
        float fine = sin(dot(roadPos, vec2(9.4, 7.1))) * cos(dot(roadPos, vec2(-6.2, 8.5)));
        float light = mix(fine, soft, smoothstep(0.15, 0.75, g));
        diffuseColor.rgb *= 1.0 + vec3(0.12, 0.075, 0.055) * light * g;`,
      );
  };
  // Instancing + custom attribute: avoid shader cache collisions with plain painted surfaces.
  mat.customProgramCacheKey = () => 'road-bed-grain';
  return mat;
}

function grainBuffer(geometry: THREE.BufferGeometry, capacity: number) {
  const data = new Float32Array(capacity);
  const attr = new THREE.InstancedBufferAttribute(data, 1);
  attr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aGrain', attr);
  return data;
}

export class Roads {
  private beds: THREE.InstancedMesh;
  private corners: THREE.InstancedMesh;
  private detail: THREE.InstancedMesh;
  private bedGrain: Float32Array;
  private cornerGrain: Float32Array;

  constructor(scene: THREE.Scene, world: World) {
    const bedMaterial = roadBedMaterial();
    const detailMaterial = paintedSurface();
    const landCount = [...world.tiles.values()].filter((t) => t.land >= 0).length;
    const bedGeo = SHARED.box.clone();
    const cornerGeo = SHARED.cyl.clone();
    this.beds = new THREE.InstancedMesh(bedGeo, bedMaterial, landCount * 8);
    this.corners = new THREE.InstancedMesh(cornerGeo, bedMaterial, world.tiles.size);
    this.detail = new THREE.InstancedMesh(SHARED.box, detailMaterial, landCount * 20);
    this.bedGrain = grainBuffer(bedGeo, landCount * 8);
    this.cornerGrain = grainBuffer(cornerGeo, world.tiles.size);
    this.beds.frustumCulled = this.corners.frustumCulled = this.detail.frustumCulled = false;
    scene.add(this.beds, this.corners, this.detail);
  }

  sync(w: World) {
    this.beds.count = this.corners.count = this.detail.count = 0;
    const stamp = new THREE.Object3D();
    const color = new THREE.Color();
    const place = (mesh: THREE.InstancedMesh, grain?: Float32Array, amount = 0) => {
      stamp.updateMatrix();
      mesh.setMatrixAt(mesh.count, stamp.matrix);
      mesh.setColorAt(mesh.count, color);
      if (grain) grain[mesh.count] = amount;
      mesh.count++;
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
      // Dirt mottles most; packed mid; paved/express nearly calm.
      const grain = s.express ? 0.12 : surface === 2 ? 0.22 : surface === 1 ? 0.55 : dense ? 0.85 : 1;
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
          place(this.corners, this.cornerGrain, grain);
        }
        const a = worldVec(s.path[i - 1], DIMENSIONS.roadHeight);
        stamp.position.copy(a).lerp(p, 0.5);
        stamp.scale.set(SQRT3, DIMENSIONS.roadBed, width);
        stamp.rotation.y = -Math.atan2(p.z - a.z, p.x - a.x);
        place(this.beds, this.bedGrain, grain);
        const center = stamp.position.clone();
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
        for (const side of s.express ? [-1, 1] : [1]) {
          color.setHex(fiberTint);
          stamp.position.copy(center).addScaledVector(shoulder, side * (width / 2 - 0.027));
          stamp.position.y = DIMENSIONS.fiberLift;
          stamp.scale.set(
            SQRT3,
            dense && !s.express && fiberGrade === 0 ? DIMENSIONS.denseFiberThick : DIMENSIONS.fiberThick,
            fiberWidth,
          );
          place(this.detail);
          if (s.express || !dense || fiberGrade > 0) {
            for (const sign of [-1, 1]) {
              color.setHex(pigment.sleeve);
              stamp.position.addScaledVector(along, sign * 0.615);
              stamp.scale.set(0.14, 0.117, 0.13);
              place(this.detail);
              stamp.position.addScaledVector(along, -sign * 0.615);
            }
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
    for (const mesh of [this.beds, this.corners, this.detail]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    const bedAttr = this.beds.geometry.getAttribute('aGrain');
    const cornerAttr = this.corners.geometry.getAttribute('aGrain');
    bedAttr.needsUpdate = true;
    cornerAttr.needsUpdate = true;
  }
}
