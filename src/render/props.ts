import { SCENE_PALETTES } from '../design/pigments';
import { DIMENSIONS, crewStride } from '../design/scene';
import * as T from 'three';
import type { Good, BuildingKind } from '../defs';
import {
  ink,
  milk,
  coral,
  brass,
  mint,
  teal,
  plum,
  lilac,
  blue,
  wood,
  half,
  group,
  piece,
  box,
  ball,
  drum,
  ring,
  lamp,
} from './kit';

const pigment = SCENE_PALETTES.props;

export function cargo(k: Good) {
  const g = new T.Group();
  g.userData.baseScale = [1, 1, 1];
  switch (k) {
    case 'charge': {
      const path = new T.Shape();
      path.moveTo(0.055, 0.19);
      for (const [x, y] of [
        [-0.115, -0.027],
        [-0.015, -0.023],
        [-0.064, -0.19],
        [0.124, 0.036],
        [0.022, 0.036],
      ])
        path.lineTo(x, y);
      path.closePath();
      const bolt = new T.Mesh(
        new T.ExtrudeGeometry(path, { depth: 0.075, bevelThickness: 0.012, bevelSize: 0.011, bevelSegments: 1 }),
        new T.MeshLambertMaterial({ color: brass, emissive: pigment.chargeGlow }),
      );
      bolt.position.z = -0.038;
      bolt.rotation.x = -0.48;
      g.add(bolt);
      break;
    }
    case 'battery':
      drum(g, coral, 0, -0.025, 0, 0.11, 0.192);
      drum(g, brass, 0, 0.091, 0, 0.11, 0.07);
      drum(g, ink, 0, 0.14, 0, 0.045, 0.032);
      break;
    case 'silica':
      piece(g, 'ball', pigment.silica, 0, -0.02, 0, 0.132, 0.125, 0.11);
      ring(g, wood, 0, 0.073, 0, 0.069);
      piece(g, 'funnel', milk, 0, 0.113, 0, 0.089, 0.074, 0.08);
      break;
    case 'fiber':
      drum(g, teal, 0, 0, 0, 0.086, 0.186);
      for (let i = -2; i <= 2; i++) ring(g, mint, 0, i * 0.039, 0, 0.102);
      for (const s of [-1, 1]) drum(g, ink, 0, 0.102 * s, 0, 0.125, 0.03);
      break;
    case 'hardware':
      box(g, wood, 0, -0.022, 0, 0.255, 0.171, 0.187);
      box(g, teal, 0, 0.064, 0, 0.203, 0.035, 0.143);
      box(g, brass, 0, 0.091, 0, 0.088, 0.03, 0.078);
      for (const s of [-1, 1])
        box(g, pigment.crateBrace, s * 0.146, 0.065, 0, 0.072, 0.022, 0.185).rotation.z = s * 0.41;
      break;
    case 'bits':
      box(g, lilac, -0.048, -0.029, 0, 0.167, 0.157, 0.143);
      box(g, plum, 0.083, 0.055, 0.033, 0.116, 0.11, 0.108);
      box(g, milk, -0.04, 0.124, -0.026, 0.075, 0.075, 0.075);
      break;
    case 'content':
      box(g, plum, 0, 0, 0, 0.292, 0.145, 0.2);
      for (const s of [-1, 1]) drum(g, lilac, 0.067 * s, 0.079, 0, 0.052, 0.025);
      box(g, milk, 0, -0.016, 0.101, 0.162, 0.055, 0.012);
      break;
    case 'streams': {
      const pill = group(g, 'play');
      pill.rotation.x = -0.57;
      box(pill, mint, 0, 0, 0, 0.29, 0.194, 0.12);
      piece(pill, 'dial', milk, 0.012, 0, 0.068, 0.074, 0.022, 0.074, half, half);
      break;
    }
    case 'copper':
      for (let i = -1; i < 2; i++) ring(g, pigment.copper, 0, i * 0.049, 0, 0.122);
      box(g, brass, 0.12, 0, 0, 0.05, 0.165, 0.054);
      break;
  }
  return g;
}

export function node() {
  const g = new T.Group();
  drum(g, ink, 0, 0.083, 0, 0.256, 0.155);
  for (let i = 0; i < 6; i++) {
    const socket = group(g, 'port');
    socket.rotation.y = (i * Math.PI) / 3;
    box(socket, brass, 0.253, 0.083, 0, 0.086, 0.096, 0.127);
  }
  drum(g, milk, 0, 0.161, 0, 0.225, 0.053);
  lamp(drum(g, mint, 0, 0.194, 0, 0.102, 0.023));
  return g;
}

export const roles = ['resident', 'carrier', 'engineer', 'diver', 'creator', 'researcher', 'mechanic'] as const;
export type Role = (typeof roles)[number];
export function occupation(kind?: BuildingKind): Role {
  switch (kind) {
    case 'diver':
      return 'engineer';
    case 'cableYard':
      return 'diver';
    case 'recorder':
    case 'editor':
    case 'streamer':
    case 'datacenter':
      return 'creator';
    case 'satellite':
    case 'lab':
      return 'researcher';
    case 'powerStation':
    case 'batteryWorks':
    case 'solarPanel':
    case 'cooler':
      return 'engineer';
    case undefined:
      return 'resident';
    default:
      return 'mechanic';
  }
}
export function character(role: Role) {
  const root = new T.Group(),
    body = group(root, 'body');
  piece(
    body,
    'ball',
    [mint, teal, brass, coral, lilac, milk, blue][roles.indexOf(role)],
    0,
    0.255,
    0,
    0.185,
    0.176,
    0.156,
  ).name = 'jacket';
  for (const s of [-1, 1]) {
    piece(body, 'ball', ink, 0.084 * s, 0.061, 0.03, 0.071, 0.061, 0.108).name = s > 0 ? 'bootR' : 'bootL';
    const arm = group(body, s > 0 ? 'arm' : 'leftArm', s * 0.174, 0.314, 0);
    piece(arm, 'ball', milk, 0, -0.077, 0.038, 0.052, 0.103, 0.055).name = s > 0 ? 'handR' : 'handL';
  }
  const neck = group(body, 'neck', 0, 0.525, 0);
  const head = group(neck, 'head', 0, -0.525, 0);
  ball(head, pigment.face, 0, 0.525, 0, DIMENSIONS.crewFaceRadius).name = 'face';
  const eyes = group(head, 'eyes', 0, 0.571, 0.187);
  for (const s of [-1, 1]) {
    piece(eyes, 'ball', ink, s * 0.077, 0, 0, 0.027, 0.039, 0.025);
    ball(head, coral, s * 0.116, 0.522, 0.172, 0.023);
  }
  piece(head, 'arc', ink, 0, 0.519, 0.211, 0.035, 0.024, 0.04, 0, 0, Math.PI);
  piece(head, 'dome', wood, 0, 0.601, -0.021, 0.208, 0.15, 0.202).name = 'hair';
  for (const s of [-1, 1]) ball(head, wood, s * 0.142, 0.626, 0.065, 0.068).name = s > 0 ? 'curlR' : 'curlL';
  if (role === 'carrier' || role === 'engineer') {
    const c = role === 'carrier' ? coral : brass;
    piece(head, 'dome', c, 0, 0.668, -0.026, 0.236, 0.157, 0.233);
    drum(head, c, 0, 0.665, 0.013, 0.239, 0.042);
    if (role === 'engineer') box(head, milk, 0, 0.788, 0, 0.052, 0.09, 0.302);
    else {
      box(body, wood, 0, 0.31, -0.185, 0.31, 0.31, 0.155);
      box(body, brass, 0, 0.374, -0.265, 0.303, 0.11, 0.038);
      box(body, ink, 0, 0.315, -0.28, 0.062, 0.078, 0.037);
    }
  }
  if (role === 'creator') {
    piece(head, 'arc', ink, 0, 0.542, 0, 0.244, 0.26, 0.24);
    for (const s of [-1, 1]) piece(head, 'ball', plum, 0.221 * s, 0.545, 0, 0.061, 0.118, 0.106);
  }
  if (role === 'diver') {
    piece(head, 'ball', brass, 0, 0.542, -0.096, 0.267, 0.262, 0.239);
    piece(head, 'rim', wood, 0, 0.55, 0.165, 0.193, 0.193, 0.21);
    ring(head, ink, 0, 0.36, 0, 0.206);
    drum(head, brass, 0, 0.796, 0, 0.07, 0.044);
  }
  if (role === 'mechanic' || role === 'researcher') {
    for (const s of [-1, 1])
      piece(head, 'rim', role === 'mechanic' ? teal : ink, 0.084 * s, 0.552, 0.215, 0.076, 0.076, 0.076);
    box(head, ink, 0, 0.57, 0.221, 0.041, 0.018, 0.013);
    if (role === 'mechanic') {
      ring(body, wood, 0, 0.224, 0, 0.17);
      box(body, brass, 0, 0.224, 0.174, 0.096, 0.076, 0.04);
      box(body, ink, -0.168, 0.219, 0.111, 0.054, 0.176, 0.054);
    }
  }
  // Keep the phone pivot name for the simulation and GLB loader.
  const phone = group(body, 'phone');
  for (const side of [-1, 1]) {
    piece(phone, 'ball', milk, side * 0.17, 0.284, 0.157, 0.055, 0.057, 0.183, -0.11, -side * 0.08).name =
      side > 0 ? 'handGripR' : 'handGripL';
  }
  const tablet = group(phone, 'tablet', 0, 0.33, 0.385);
  tablet.rotation.x = -0.32;
  box(tablet, ink, 0, 0, 0, ...DIMENSIONS.tablet);
  box(tablet, pigment.screen, 0, 0.021, 0, 0.284, 0.009, 0.195).name = 'display';
  box(tablet, milk, -0.034, 0.028, -0.04, 0.156, 0.007, 0.038);
  box(tablet, pigment.screenLine, 0.033, 0.028, 0.028, 0.131, 0.007, 0.035);
  for (const side of [-1, 1]) {
    ball(tablet, milk, side * 0.15, 0.022, -0.01, 0.044).name = side > 0 ? 'handThumbR' : 'handThumbL';
  }
  phone.visible = false;
  return root;
}
export function bindCrew(g: T.Group, id = 0) {
  const u = g.userData;
  for (const n of ['body', 'neck', 'handThumbR', 'phone', 'arm', 'leftArm', 'bootR', 'bootL', 'eyes'])
    u[n] = g.getObjectByName(n);
  u.phone.visible = false;
  const display = g.getObjectByName('display') as T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>;
  display.material.emissive.setHex(pigment.screenGlow);
  const skin = [pigment.face, pigment.skinTan, pigment.skinPeach, pigment.skinUmber][id % 4];
  const hair = [ink, wood, pigment.hairBrown, pigment.hairGold][(id * 7) % 4];
  for (const name of [
    'face',
    'handR',
    'handL',
    'handGripL',
    'handGripR',
    'handThumbL',
    'handThumbR',
    'hair',
    'curlR',
    'curlL',
  ]) {
    const m = g.getObjectByName(name) as T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>;
    if (!m) continue;
    m.material.color.setHex(name === 'face' || name.startsWith('hand') ? skin : hair);
    if (name.startsWith('curl')) m.visible = id % 3 !== 0;
  }
  return g;
}
export const CREW_SCALE = DIMENSIONS.crewScale;

export function pose(
  g: T.Group,
  t: number,
  id: number,
  phone: boolean,
  walking: boolean,
  sat: number,
  blocked = false,
) {
  const u = g.userData,
    sad = 1 - sat;
  const stride = walking ? crewStride(t, id) * (0.45 + sat * 0.55) : 0;
  const greeting = !phone && (u.waveUntil > t || (!walking && (t + id * 4.3) % 14 < 1.6));
  u.eyes.scale.y = (t + id * 0.61) % 4.1 < 0.115 ? 0.08 : 1;
  u.arm.visible = u.leftArm.visible = !phone;
  u.arm.rotation.z = greeting ? 2.38 + Math.sin(t * 11) * 0.42 : 0.22;
  u.arm.rotation.x = stride * 0.67;
  u.leftArm.rotation.x = -stride * 0.67;
  u.leftArm.rotation.z = -0.2;
  u.bootR.position.z = 0.035 + stride * 0.089;
  u.bootL.position.z = 0.035 - stride * 0.089;
  u.bootR.position.y = 0.061 + Math.max(0, -stride) * 0.068;
  u.bootL.position.y = 0.061 + Math.max(0, stride) * 0.068;
  u.phone.visible = phone;
  u.neck.rotation.x = phone ? 0.42 + 0.035 * Math.sin(t * 2 + id) : 0;
  if (phone) {
    const tap = Math.max(0, Math.sin(t * 5 + id)) ** 4;
    u.handThumbR.position.set(0.15 - 0.061 * tap, 0.022 + 0.029 * tap, -0.01 + 0.04 * tap);
  }
  u.body.rotation.x = (phone ? 0.08 : -0.115) + sad * 0.16;
  u.body.position.z = 0.032;
  u.body.rotation.z = blocked ? Math.sin(t * 8) * 0.12 : stride * 0.085;
  u.body.position.y = walking ? 0 : Math.sin(t * 2 + id) * 0.009;
  g.scale.setScalar(CREW_SCALE * (u.baseScale ?? 1) * (1 - sad * 0.08));
}

export function launch() {
  const hull = new T.Group();
  piece(hull, 'funnel', coral, 0, -0.144, 0, 0.343, 0.293, 0.54);
  piece(hull, 'cyl', milk, 0, -0.03, 0, 0.35, 0.073, 0.54);
  piece(hull, 'cyl', teal, 0, 0.006, 0, 0.286, 0.039, 0.423);
  box(hull, ink, 0, 0.038, -0.456, 0.27, 0.14, 0.113);
  for (const s of [-1, 1]) piece(hull, 'rim', brass, 0.326 * s, -0.066, 0, 0.098, 0.098, 0.098, 0, half);
  return hull;
}
