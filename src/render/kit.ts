import { paintedSurface } from './materials';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import { DIMENSIONS, MODEL_COLORS, VIEW } from '../design/scene';

export const { ink, milk, coral, brass, mint, teal, plum, lilac, blue, wood } = MODEL_COLORS;
export const half = Math.PI / 2;
const forms = {
  box: new RoundedBoxGeometry(1, 1, 1, 1, DIMENSIONS.roundedEdge),
  ball: new T.SphereGeometry(1, ...VIEW.detailSphere),
  dome: new T.SphereGeometry(1, 20, 7, 0, Math.PI * 2, 0, half),
  cyl: new T.CylinderGeometry(1, 1, 1, VIEW.detailCylinder),
  hex: new T.CylinderGeometry(1, 1, 1, 6),
  rim: new T.TorusGeometry(1, 0.16, 7, 24),
  signal: new T.TorusGeometry(1, 0.085, 6, 20, Math.PI * 0.58).rotateZ(Math.PI * 0.21),
  arc: new T.TorusGeometry(1, 0.14, 6, 24, Math.PI),
  funnel: new T.CylinderGeometry(1, 0.38, 1, 20),
  dial: new T.CylinderGeometry(1, 1, 1, 3),
};
export function group(parent: T.Object3D, name: string, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.name = name;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
export function piece(
  p: T.Object3D,
  form: keyof typeof forms,
  c: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  rx = 0,
  ry = 0,
  rz = 0,
) {
  const m = new T.Mesh(forms[form], paintedSurface(c));
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  m.rotation.set(rx, ry, rz);
  p.add(m);
  return m;
}
export const box = (p: T.Object3D, c: number, x: number, y: number, z: number, w: number, h: number, d: number) =>
  piece(p, 'box', c, x, y, z, w, h, d);
export const ball = (p: T.Object3D, c: number, x: number, y: number, z: number, r: number) =>
  piece(p, 'ball', c, x, y, z, r, r, r);
export const drum = (p: T.Object3D, c: number, x: number, y: number, z: number, r: number, h: number) =>
  piece(p, 'cyl', c, x, y, z, r, h, r);
export const ring = (p: T.Object3D, c: number, x: number, y: number, z: number, r: number) =>
  piece(p, 'rim', c, x, y, z, r, r, r, half);
export function lamp(m: T.Mesh) {
  m.userData.lit = true;
  return m;
}
export function reel(
  parent: T.Object3D,
  x: number,
  y: number,
  z: number,
  r: number,
  c: number,
  axis: 'front' | 'top' = 'front',
) {
  const base = group(parent, 'spindle', x, y, z);
  if (axis === 'front') base.rotation.x = half;
  const g = group(base, 'spin');
  drum(g, c, 0, 0, 0, r * 0.8, r * 0.7);
  for (const sign of [-1, 1]) drum(g, ink, 0, sign * r * 0.38, 0, r, r * 0.13);
  drum(g, milk, 0, r * 0.46, 0, r * 0.82, r * 0.08);
  drum(g, c, 0, r * 0.52, 0, r * 0.23, r * 0.08);
  for (let i = 0; i < 3; i++)
    drum(g, ink, Math.cos(i * 2.094) * r * 0.52, r * 0.51, Math.sin(i * 2.094) * r * 0.52, r * 0.16, r * 0.04);
  return g;
}
