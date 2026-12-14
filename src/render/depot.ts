import type { Group } from 'three';
import { box, drum, piece, group, lamp, ink, milk, brass, teal, coral, half } from './kit';

/** Roadside workshop with a rolling shutter, roof-mounted wrench and rotating beacon. */
export function buildDepot(p: Group) {
  box(p, brass, 0, 0.21, 0, 1.04, 0.43, 0.8);
  box(p, ink, 0, 0.195, 0.39, 0.72, 0.39, 0.053);
  for (let i = 0; i < 4; i++) box(p, teal, 0, 0.126 + 0.07 * i, 0.42, 0.624, 0.057, 0.039);
  for (const s of [-1, 1]) {
    lamp(box(p, coral, s * 0.43, 0.29, 0.415, 0.072, 0.12, 0.043));
    box(p, milk, s * 0.523, 0.24, -0.06, 0.03, 0.108, 0.6);
  }
  box(p, ink, 0, 0.445, 0, 1.13, 0.111, 0.91);
  box(p, teal, 0, 0.515, 0, 1.06, 0.052, 0.83);
  const tool = group(p, 'wrench', 0.035, 0.58, 0.02);
  tool.rotation.y = 0.58;
  box(tool, milk, 0, 0, 0, 0.52, 0.082, 0.105);
  piece(tool, 'rim', milk, -0.27, 0, 0, 0.088, 0.088, 0.22, half);
  piece(tool, 'arc', milk, 0.25, 0, 0, 0.153, 0.163, 0.25, half, 0, half);
  const beacon = group(p, 'scan', -0.406, 0.55, -0.276);
  drum(beacon, ink, 0, 0.062, 0, 0.095, 0.132);
  lamp(piece(beacon, 'dome', brass, 0, 0.13, 0, 0.102, 0.147, 0.102));
  box(beacon, coral, 0, 0.18, 0.08, 0.08, 0.1, 0.03);
}
