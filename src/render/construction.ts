import { SCENE_PALETTES } from '../design/pigments';
import * as T from 'three';
import { batchTemplate } from './batch';
import { box, brass, ink, milk, piece, wood } from './kit';

const pigment = SCENE_PALETTES.construction;

export const FRAME_AT = 0.4;
let pit: T.Group | undefined;
let timber: T.Group | undefined;

// A recessed floor within a raised earth lip avoids cutting holes in the island mesh.
// Share the same batched geometry and materials for every active site.
export function excavation() {
  if (!pit) {
    pit = new T.Group();
    pit.name = 'excavation';
    box(pit, pigment.pitWall, 0, 0.022, 0, 1.17, 0.035, 1.07);
    box(pit, pigment.pitFloor, 0, 0.044, 0, 0.91, 0.016, 0.81);
    for (const sign of [-1, 1]) {
      box(pit, pigment.earthShade, sign * 0.523, 0.087, 0, 0.149, 0.126, 1.07);
      box(pit, pigment.earthLight, 0, 0.087, sign * 0.48, 1.13, 0.126, 0.14);
      for (const side of [-1, 1]) {
        box(pit, wood, sign * 0.535, 0.167, side * 0.48, 0.066, 0.33, 0.065);
        box(pit, brass, sign * 0.535, 0.312, side * 0.48, 0.082, 0.06, 0.082);
      }
      box(pit, milk, 0, 0.265, sign * 0.48, 1.09, 0.013, 0.014);
    }
    for (let i = 0; i < 5; i++)
      piece(
        pit,
        'dome',
        i % 2 ? pigment.rubbleShade : pigment.rubbleLight,
        -0.62,
        0.028,
        0.36 - i * 0.177,
        0.157,
        0.132 + (i % 3) * 0.04,
        0.145,
      );
    // Shovel blade, shaft and grip.
    box(pit, ink, 0.24, 0.102, -0.19, 0.162, 0.117, 0.053).rotation.z = -0.26;
    box(pit, wood, 0.296, 0.285, -0.19, 0.038, 0.33, 0.038).rotation.z = -0.26;
    box(pit, brass, 0.341, 0.449, -0.19, 0.118, 0.041, 0.051).rotation.z = -0.26;
    batchTemplate(pit);
  }
  return pit.clone();
}

export function frame() {
  if (!timber) {
    timber = new T.Group();
    timber.name = 'framing';
    for (const s of [-1, 1]) {
      for (const q of [-1, 1]) box(timber, wood, s * 0.564, 0.454, q * 0.47, 0.07, 0.892, 0.07);
      box(timber, pigment.lintel, 0, 0.88, 0.47 * s, 1.235, 0.079, 0.084);
      box(timber, pigment.crossbar, 0.564 * s, 0.88, 0, 0.083, 0.078, 1.08);
      box(timber, brass, 0.563 * s, 0.55, 0, 0.069, 0.067, 1.1);
      box(timber, wood, 0.566 * s, 0.483, 0, 0.052, 0.058, 1.14).rotation.x = s * 0.59;
      for (const q of [-1, 1])
        box(timber, pigment.roofBeam, 0.29 * q, 1.014, 0.47 * s, 0.67, 0.066, 0.066).rotation.z = -q * 0.46;
    }
    box(timber, wood, 0, 1.166, 0, 0.065, 0.072, 1.105);
    for (let i = 0; i < 3; i++) box(timber, i === 1 ? brass : wood, -0.298, 0.11 + i * 0.09, 0.592, 0.55, 0.08, 0.15);
    for (const q of [-1, 1]) box(timber, milk, 0.36 + q * 0.108, 0.428, 0.635, 0.038, 0.91, 0.04).rotation.x = -0.28;
    for (let i = 0; i < 5; i++) box(timber, wood, 0.36, 0.12 + i * 0.147, 0.722 - i * 0.043, 0.253, 0.036, 0.037);
    batchTemplate(timber);
  }
  return timber.clone();
}
