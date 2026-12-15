import { Color, MeshBasicMaterial, MeshLambertMaterial, type MeshBasicMaterialParameters } from 'three';

// Never share a mutable instance across independently animated objects.
// Geometry batching and instancing can share a single instance within a layer.
export function paintedSurface(color?: number) {
  return new MeshLambertMaterial(color === undefined ? undefined : { color });
}
export function paintedVertices() {
  return new MeshLambertMaterial({ vertexColors: true });
}
export function illuminatedSurface(color: number, brightness: number) {
  return new MeshLambertMaterial({ color, emissive: new Color(color).multiplyScalar(brightness) });
}
export function flatSurface(color?: number) {
  return new MeshBasicMaterial(color === undefined ? undefined : { color });
}
export function translucentOverlay(
  opacity: number,
  options: Pick<MeshBasicMaterialParameters, 'map' | 'color' | 'depthTest'> = {},
) {
  return new MeshBasicMaterial({ ...options, transparent: true, opacity, depthWrite: false });
}
