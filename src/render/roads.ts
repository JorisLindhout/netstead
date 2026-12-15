import { DIMENSIONS, VIEW } from '../design/scene';
import { SCENE_PALETTES } from '../design/pigments';
import * as THREE from 'three';
import { PALETTE } from '../palette';
import type { World } from '../sim/world';
import { worldVec } from './coordinates';
import { SQRT3 } from '../hex';
import { SHARED } from './prefabs';
import { paintedSurface } from './materials';

const pigment = SCENE_PALETTES.roads;

export class Roads {
  private roads: THREE.InstancedMesh;
  private corners: THREE.InstancedMesh;
  constructor(scene: THREE.Scene, world: World) {
    const routeMaterial = paintedSurface();
    // Six possible directions, seven stamps per edge and three per building.
    const landCount = [...world.tiles.values()].filter((t) => t.land >= 0).length;
    this.roads = new THREE.InstancedMesh(SHARED.box, routeMaterial, landCount * 24);
    this.corners = new THREE.InstancedMesh(SHARED.cyl, routeMaterial, world.tiles.size);
    this.roads.frustumCulled = this.corners.frustumCulled = false;
    scene.add(this.roads, this.corners);
  }
  sync(w: World) {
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
    const dense = w.segments.size > VIEW.denseRoadThreshold;
    for (const s of w.segments.values()) {
      if (s.span) continue;
      color.setHex(s.express ? PALETTE.accent : dense ? pigment.denseBed : PALETTE.clayLight);
      const width = s.express ? DIMENSIONS.expressRoadWidth : dense ? DIMENSIONS.denseRoadWidth : DIMENSIONS.roadWidth;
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
        place(this.roads);
        // Parallel fiber and sleeves along the shoulder of each footpath.
        const center = stamp.position.clone();
        const along = p.clone().sub(a).normalize();
        const shoulder = new THREE.Vector3(-along.z, 0, along.x);
        for (const side of s.express ? [-1, 1] : [1]) {
          color.setHex(s.express ? pigment.expressFiber : dense ? pigment.denseFiber : pigment.fiber);
          stamp.position.copy(center).addScaledVector(shoulder, side * (width / 2 - 0.027));
          stamp.position.y = DIMENSIONS.fiberLift;
          stamp.scale.set(
            SQRT3,
            dense && !s.express ? DIMENSIONS.denseFiberThick : DIMENSIONS.fiberThick,
            s.express ? DIMENSIONS.expressFiberWidth : dense ? DIMENSIONS.denseFiberWidth : DIMENSIONS.fiberWidth,
          );
          place(this.roads);
          if (s.express || !dense) {
            for (const sign of [-1, 1]) {
              color.setHex(pigment.sleeve);
              stamp.position.addScaledVector(along, sign * 0.615);
              stamp.scale.set(0.14, 0.117, 0.13);
              place(this.roads);
              stamp.position.addScaledVector(along, -sign * 0.615);
            }
          }
        }
        color.setHex(s.express ? PALETTE.accent : dense ? pigment.denseBed : PALETTE.clayLight);
      }
    }
    // Each lower-right entrance plugs into its own door Node.
    for (const b of w.buildings.values()) {
      const door = w.junctions.get(b.door);
      if (!door) continue;
      const a = worldVec(b, DIMENSIONS.doorPathY),
        d = worldVec(door, DIMENSIONS.doorPathY);
      stamp.rotation.y = -Math.atan2(d.z - a.z, d.x - a.x);
      stamp.position.copy(a).lerp(d, 0.57);
      stamp.scale.set(0.985, 0.065, 0.148);
      color.setHex(pigment.doorLead);
      place(this.roads);
      stamp.position.y = DIMENSIONS.doorLightY;
      stamp.scale.set(0.965, 0.025, 0.052);
      color.setHex(pigment.doorLight);
      place(this.roads);
      stamp.position.copy(a).lerp(d, 0.752);
      stamp.scale.set(0.159, 0.157, 0.225);
      color.setHex(pigment.doorSocket);
      place(this.roads);
    }
    for (const mesh of [this.roads, this.corners]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
}
