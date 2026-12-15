import * as THREE from 'three';
import { type Hex, toWorld } from '../hex';

export function worldVec(h: Hex, y = 0): THREE.Vector3 {
  const w = toWorld(h);
  return new THREE.Vector3(w.x, y, w.z);
}
