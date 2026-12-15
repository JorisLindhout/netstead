import { SCENE_PALETTES } from '../design/pigments';
import { SHELL } from '../design/scene';
import { buildDepot } from './depot';
import type { Group } from 'three';
import { BUILDING_FAMILY, type BuildingKind } from '../defs';
import { FAMILY_COLORS } from '../palette';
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
  reel,
} from './kit';

const pigment = SCENE_PALETTES.architecture;

export function build(body: Group, k: BuildingKind, tier: number) {
  const c = FAMILY_COLORS[BUILDING_FAMILY[k]],
    signs = [-1, 1];
  const hub = k === 'hub',
    pier = k === 'diver' || k === 'cableYard';
  const shed = [
    'depot',
    'workshop',
    'editor',
    'streamer',
    'batteryWorks',
    'datacenter',
    'cache',
    'recycler',
    'fiberworks',
  ].includes(k);
  const r = hub ? SHELL.radius.hub : shed || pier ? SHELL.radius.compact : SHELL.radius.round,
    y = hub
      ? SHELL.height.hub
      : pier
        ? SHELL.height.pier
        : shed
          ? SHELL.height.shed
          : k === 'hotspot'
            ? SHELL.height.house
            : SHELL.height.round;
  // A ceramic plinth, enamel fascia, dark inset door and a brass plug facing the door Node.
  if (pier) {
    for (const x of signs) for (const z of signs) drum(body, ink, x * 0.446, 0.114, z * 0.339, 0.071, 0.229);
    for (let i = -3; i <= 3; i++) box(body, i % 2 ? wood : pigment.plank, i * 0.164, 0.224, 0, 0.153, 0.105, 0.884);
  } else if (shed) {
    box(body, ink, 0, SHELL.entryStepY, 0, ...SHELL.shedBox);
    box(body, k === 'datacenter' ? teal : milk, 0, 0.192, 0, ...SHELL.shedBody);
    box(body, c, 0, y + 0.06, 0, SHELL.shedBox[0], 0.08, 0.932);
    for (const sign of signs) lamp(box(body, teal, sign * 0.344, 0.199, 0.417, 0.202, 0.119, 0.03));
  } else {
    drum(body, ink, 0, 0.06, 0, r + 0.06, SHELL.foundation);
    drum(body, milk, 0, y / 2 + 0.06, 0, r, y);
    drum(body, c, 0, y + 0.06, 0, r + 0.035, SHELL.fascia);
  }
  const entry = group(body, 'port');
  entry.rotation.y = shed ? 0 : Math.PI / 6;
  box(entry, wood, 0, SHELL.entryStepY, r + 0.105, ...SHELL.entryStep);
  box(entry, ink, 0, SHELL.doorY, r, ...SHELL.door);
  lamp(box(entry, brass, 0, SHELL.plugY, r + 0.043, ...SHELL.plug));
  for (const i of [-2, -1, 1, 2, 3, 4, 5, 6, 7, 8]) {
    if (shed || pier || (!hub && Math.abs(i) > 1)) continue;
    const a = i * 0.55;
    const glass = box(
      entry,
      teal,
      Math.sin(a) * r,
      y * 0.55 + 0.045,
      Math.cos(a) * r,
      SHELL.window.width,
      y * SHELL.window.heightRatio,
      SHELL.window.depth,
    );
    glass.rotation.y = a;
    lamp(glass);
  }
  const p = group(body, 'roof', 0, y + SHELL.roofLift, 0);
  const pole = (x: number, h: number, z: number) => {
    drum(p, ink, x, h / 2, z, 0.036, h);
    lamp(ball(p, brass, x, h, z, 0.074));
  };
  switch (k) {
    case 'depot':
      buildDepot(p);
      break;
    case 'hub': {
      piece(p, 'dome', coral, 0, 0, 0, 0.69, 0.31, 0.69);
      drum(p, milk, 0, 0.28, 0, 0.23, 0.13);
      pole(0, 0.55, 0);
      for (const [i, r] of [0.2, 0.36].entries()) {
        piece(p, 'signal', pigment.antenna, 0, 0.55, 0, r, r, 0.3, -0.78).name = 'wifi' + i;
      }
      for (const s of signs) {
        box(body, teal, s * 0.59, 0.23, 0.25, 0.36, 0.39, 0.44);
        box(body, coral, s * 0.59, 0.45, 0.25, 0.42, 0.08, 0.5);
        box(body, ink, s * 0.59, 0.22, 0.48, 0.23, 0.22, 0.025);
        box(body, brass, s * 0.6, 0.13, 0.56, 0.16, 0.14, 0.14);
      }
      break;
    }
    case 'hotspot':
      for (const [x, z] of [
        [-0.28, 0.12],
        [0.27, 0.12],
        [0, -0.28],
      ]) {
        drum(p, milk, x, 0.14, z, 0.255, 0.29);
        piece(p, 'dome', coral, x, 0.27, z, 0.28, 0.21, 0.28);
        lamp(box(p, teal, x, 0.15, z + 0.242, 0.155, 0.14, 0.035));
      }
      pole(0, 0.77, -0.26);
      ring(p, mint, 0, 0.57, -0.26, 0.18);
      ring(p, mint, 0, 0.68, -0.26, 0.28);
      box(p, ink, 0, 0.36, 0.445, 0.86, 0.018, 0.02);
      for (const s of signs) box(p, s > 0 ? blue : brass, 0.14 * s, 0.265, 0.472, 0.15, 0.19, 0.036);
      break;
    case 'cache':
      box(p, teal, 0, 0.25, 0, 0.88, 0.54, 0.68);
      for (const s of signs)
        for (let i = 0; i < 3; i++) {
          const drawer = box(p, milk, s * 0.208, 0.1 + i * 0.156, 0.33, 0.38, 0.135, 0.18);
          drawer.userData.drawer = i + (s > 0 ? 3 : 0);
          box(drawer, wood, 0, 0, 0.5, 0.35, 0.29, 0.24);
        }
      box(p, ink, 0, 0.54, 0, 0.98, 0.09, 0.76);
      box(p, brass, -0.17, 0.68, 0, 0.32, 0.21, 0.29);
      break;
    case 'solarPanel': {
      drum(p, teal, 0, 0.18, 0, 0.074, 0.38);
      const sunflower = group(p, 'track', 0, 0.38, 0);
      for (let i = 0; i < 8; i++) {
        const spoke = group(sunflower, 'petal');
        spoke.rotation.y = (i * Math.PI) / 4;
        box(spoke, ink, 0, 0, 0.41, 0.26, 0.07, 0.43);
        for (const z of [0.325, 0.505]) box(spoke, blue, 0, 0.043, z, 0.214, 0.024, 0.15);
      }
      lamp(ball(sunflower, brass, 0, 0.045, 0, 0.216));
      break;
    }
    case 'batteryWorks':
      box(p, ink, 0, 0.1, 0, 0.94, 0.18, 0.64);
      for (let i = -1; i <= 1; i++) {
        const h = 0.44 + (1 - i) * 0.09,
          x = i * 0.29;
        drum(p, coral, x, h / 2 + 0.13, 0, 0.128, h);
        drum(p, brass, x, h + 0.12, 0, 0.13, 0.14);
        drum(p, ink, x, h + 0.22, 0, 0.064, 0.06);
        for (let j = 0; j < 3; j++) lamp(box(p, mint, x, 0.23 + j * 0.084, 0.13, 0.14, 0.053, 0.025));
      }
      piece(p, 'arc', teal, 0, 0.14, -0.18, 0.52, 0.68, 0.56);
      break;
    case 'powerStation': {
      if (tier > 1) box(p, teal, 0, 0.27, -0.1, 1, 0.54, 0.56);
      for (const s of tier === 1 ? [0] : signs) {
        const x = s * 0.28;
        drum(p, ink, x, 0.3, 0, 0.19, 0.62);
        for (let i = 0; i < 4; i++) ring(p, coral, x, 0.12 + i * 0.12, 0, 0.213);
        lamp(drum(p, brass, x, 0.64, 0, 0.18, 0.1));
      }
      for (const s of signs) piece(p, 'arc', ink, s * 0.26, 0.025, -0.08, 0.29, 0.47, 0.3);
      const face = group(p, 'meter', 0, 0.26, 0.34);
      face.rotation.x = -0.48;
      piece(face, 'cyl', ink, 0, 0, 0, 0.245, 0.092, 0.245, half);
      piece(face, 'cyl', milk, 0, 0, 0.055, 0.2, 0.03, 0.2, half);
      const hand = group(face, 'gauge', 0, -0.07, 0.083);
      box(hand, coral, 0, 0.106, 0, 0.043, 0.23, 0.024);
      if (tier === 3) {
        for (const s of signs) pole(0.48 * s, 1, -0.19);
        const rotor = group(p, 'orbit', 0, 0.81, 0);
        rotor.rotation.x = 0.32;
        ring(rotor, mint, 0, 0, 0, 0.57);
        lamp(ball(rotor, brass, 0.57, 0, 0, 0.095));
        lamp(ball(p, mint, 0, 0.84, 0, 0.19));
      }
      break;
    }
    case 'sifter': {
      const sieve = group(p, 'shake', -0.12, 0.13, 0);
      piece(sieve, 'funnel', wood, 0, 0.24, 0, 0.392, 0.42, 0.392);
      ring(sieve, ink, 0, 0.45, 0, 0.395);
      drum(sieve, brass, 0, 0.46, 0, 0.36, 0.024);
      for (let i = -1; i < 2; i++) box(sieve, milk, i * 0.15, 0.48, 0, 0.028, 0.03, 0.62);
      reel(p, 0.33, 0.18, 0.16, 0.194, coral);
      piece(p, 'funnel', teal, 0.22, 0.13, 0.36, 0.145, 0.25, 0.145);
      break;
    }
    case 'glassworks':
      piece(p, 'dome', wood, -0.18, 0.04, 0, 0.37, 0.5, 0.37);
      drum(p, coral, -0.2, 0.51, 0, 0.155, 0.31);
      ring(p, ink, -0.2, 0.68, 0, 0.16);
      lamp(piece(p, 'ball', brass, -0.18, 0.15, 0.311, 0.165, 0.136, 0.07));
      box(p, mint, 0.1, 0.16, 0.34, 0.53, 0.037, 0.039);
      reel(p, 0.32, 0.24, 0.08, 0.24, mint);
      break;
    case 'workshop': {
      box(p, ink, 0, 0.13, 0.12, 1.1, 0.18, 0.45);
      for (let i = -2; i <= 2; i++) box(p, milk, i * 0.205, 0.23, 0.12, 0.15, 0.034, 0.39);
      for (const s of signs) box(p, coral, s * 0.39, 0.39, -0.105, 0.155, 0.78, 0.19);
      box(p, coral, 0, 0.76, -0.03, 0.985, 0.145, 0.54);
      for (const s of tier === 1 ? [0] : signs) {
        const head = group(p, 'press', s * 0.195, 0.55, 0.14);
        drum(head, ink, 0, 0.057, 0, 0.066, 0.24);
        box(head, brass, 0, -0.042, 0, 0.33, 0.115, 0.28);
      }
      if (tier > 1) for (const s of signs) reel(p, 0.28 * s, 0.86, -0.01, 0.205, brass, 'top');
      if (tier === 3) {
        for (const s of signs) drum(p, teal, 0.47 * s, 0.55, -0.22, 0.105, 1.08);
        lamp(box(p, mint, 0, 1.09, -0.22, 1, 0.065, 0.16));
      }
      break;
    }
    case 'recorder': {
      const mic = group(p, 'sway');
      mic.rotation.x = -0.28;
      drum(mic, ink, 0, 0.27, 0, 0.05, 0.54);
      piece(mic, 'ball', lilac, 0, 0.58, 0, 0.265, 0.39, 0.265);
      for (let i = -1; i <= 1; i++) box(mic, plum, 0, 0.6 + i * 0.103, 0.25, 0.29, 0.046, 0.048);
      piece(mic, 'arc', brass, 0, 0.58, 0, 0.36, 0.39, 0.36, 0, 0, Math.PI);
      lamp(ball(p, coral, 0.34, 0.095, 0.22, 0.08));
      break;
    }
    case 'editor': {
      box(p, plum, 0, 0.17, 0, 0.94, 0.33, 0.65);
      for (const s of signs) reel(p, s * 0.238, 0.45, -0.035, 0.228, lilac, 'top');
      lamp(box(p, mint, -0.1, 0.19, 0.33, 0.55, 0.1, 0.04));
      const blade = group(p, 'cut', 0.37, 0.38, 0.24);
      box(blade, coral, -0.23, 0, 0, 0.52, 0.065, 0.074);
      break;
    }
    case 'streamer': {
      box(p, plum, 0, 0.3, -0.05, 0.89, 0.58, 0.43);
      const tv = group(p, 'studio', 0, 0.31, 0.18);
      tv.rotation.x = -0.32;
      box(tv, ink, 0, 0, 0, 0.78, 0.47, 0.14);
      lamp(box(tv, mint, 0, 0, 0.074, 0.66, 0.355, 0.045));
      piece(tv, 'dial', milk, 0, 0, 0.112, 0.135, 0.028, 0.135, half, half);
      lamp(box(p, coral, 0, 0.66, -0.05, 0.62, 0.18, 0.22)).name = 'onAir';
      const lettering = group(p, 'lettering');
      // A tiny illuminated marquee, made of strokes so it survives GLB export.
      for (const [i, bits] of [
        '111101101101111',
        '101111111111101',
        '000000000000000',
        '010101111101101',
        '111010010010111',
        '110101110101101',
      ].entries()) {
        for (let j = 0; j < bits.length; j++)
          if (bits[j] === '1')
            box(
              lettering,
              milk,
              -0.256 + i * 0.093 + (j % 3) * 0.023,
              0.712 - Math.floor(j / 3) * 0.025,
              0.063,
              0.024,
              0.026,
              0.012,
            );
      }
      box(p, ink, 0.32, 0.13, 0.365, 0.245, 0.237, 0.2);
      piece(p, 'cyl', lilac, 0.32, 0.13, 0.5, 0.09, 0.09, 0.09, half);
      break;
    }
    case 'diver': {
      // The mine shares the piled deck with the yard. A rotating auger
      // and a crane lifting raw ore distinguish extraction from cable work.
      const copper = pigment.copper;
      const rig = group(p, 'derrick', -0.18, 0, 0.015);
      for (const side of signs) {
        box(rig, brass, side * 0.205, 0.49, 0, 0.084, 1.01, 0.112).rotation.z = side * 0.195;
        box(rig, ink, side * 0.29, 0.064, 0, 0.148, 0.128, 0.2);
      }
      box(rig, ink, 0, 0.95, 0, 0.38, 0.09, 0.18);
      drum(rig, teal, 0, 1.045, 0, 0.13, 0.14);
      lamp(ball(rig, brass, 0, 1.14, 0, 0.052));
      ring(rig, ink, 0, 0.034, 0, 0.19);
      const auger = group(rig, 'spin');
      drum(auger, ink, 0, 0.47, 0, 0.064, 0.91);
      for (let i = 0; i < 5; i++) {
        const flight = group(auger, 'flight', 0, 0.13 + i * 0.14, 0);
        flight.rotation.z = 0.32;
        drum(flight, milk, 0, 0, 0, 0.125, 0.056);
      }
      box(p, teal, 0.23, 0.29, -0.29, 0.115, 0.58, 0.13);
      box(p, brass, 0.365, 0.58, -0.29, 0.49, 0.086, 0.12);
      const load = group(p, 'hoist', 0.51, 0.48, -0.29);
      const line = group(p, 'winch', 0.51, 0.58, -0.29);
      drum(line, ink, 0, -0.5, 0, 0.014, 1);
      line.scale.y = 0.295;
      box(load, ink, 0, -0.195, 0, 0.245, 0.074, 0.23);
      piece(load, 'hex', copper, 0, -0.113, 0, 0.098, 0.13, 0.103, 0, 0.4, 0.25);
      box(p, ink, 0.265, 0.072, 0.209, 0.48, 0.134, 0.347);
      for (const [x, z, h] of [
        [0.14, 0.23, 0.19],
        [0.28, 0.13, 0.32],
        [0.39, 0.27, 0.22],
      ]) {
        piece(p, 'hex', copper, x, 0.12 + h / 2, z, 0.105, h, 0.103, 0, x * 5, 0.14);
        piece(p, 'hex', pigment.copperEdge, x - 0.014, 0.12 + h, z, 0.104, 0.028, 0.102, 0, x * 5, 0.14);
      }
      break;
    }
    case 'cableYard': {
      reel(p, -0.235, 0.36, 0.075, 0.333, teal);
      reel(p, -0.25, 0.235, -0.245, 0.223, coral);
      // A launch on the slipway, with a payout reel on its stern.
      const boat = group(p, 'slipway', 0.338, 0.384, 0.02);
      piece(boat, 'funnel', teal, 0, -0.21, 0, 0.215, 0.18, 0.482);
      piece(boat, 'cyl', ink, 0, -0.116, 0, 0.222, 0.048, 0.49);
      piece(boat, 'cyl', brass, 0, -0.09, 0, 0.19, 0.022, 0.45);
      box(boat, milk, 0, 0.005, 0.119, 0.284, 0.199, 0.23);
      box(boat, ink, 0, 0.051, 0.128, 0.297, 0.078, 0.236);
      box(boat, coral, 0, 0.128, 0.116, 0.342, 0.054, 0.294);
      pole(-0.49, 0.798, -0.31);
      reel(boat, 0, 0.04, -0.188, 0.128, brass, 'top');
      for (const z of [-0.17, 0.24]) box(p, ink, 0.338, 0.042, z, 0.434, 0.084, 0.08);
      break;
    }
    case 'datacenter':
      for (const i of [-1, 0, 1]) {
        const h = i === 0 ? 6 : 4;
        for (let j = 0; j < h; j++) {
          box(p, j % 2 ? ink : plum, i * 0.307, 0.086 + j * 0.15, 0, 0.29, 0.14, 0.55);
          lamp(box(p, mint, i * 0.307, 0.086 + j * 0.15, 0.29, 0.155, 0.042, 0.03));
        }
        drum(p, lilac, i * 0.307, 0.05 + h * 0.15, 0, 0.115, 0.084);
      }
      for (const s of signs) piece(p, 'arc', mint, s * 0.248, 0.49, -0.135, 0.26, 0.52, 0.215);
      break;
    case 'cooler': {
      piece(p, 'funnel', milk, 0, 0.4, 0, 0.426, 0.53, 0.426);
      piece(p, 'funnel', teal, 0, 0.14, 0, 0.483, 0.35, 0.483, Math.PI);
      drum(p, ink, 0, 0.67, 0, 0.415, 0.045);
      ring(p, mint, 0, 0.695, 0, 0.43);
      const fan = group(p, 'spin', 0, 0.72, 0);
      for (let i = 0; i < 5; i++) {
        const wing = group(fan, 'blade');
        wing.rotation.y = (i * 2 * Math.PI) / 5;
        box(wing, milk, 0.21, 0, 0, 0.29, 0.044, 0.122).rotation.x = 0.33;
      }
      ball(fan, coral, 0, 0, 0, 0.088);
      for (let i = 0; i < 3; i++) ball(p, milk, (i - 1) * 0.15, 0.83, 0, 0.11).userData.steam = i;
      break;
    }
    case 'lab': {
      const glass = piece(p, 'dome', mint, 0, 0, 0, 0.5, 0.52, 0.5);
      glass.material.transparent = true;
      glass.material.opacity = 0.42;
      glass.material.depthWrite = false;
      for (const a of [0, half]) piece(p, 'arc', teal, 0, 0, 0, 0.512, 0.534, 0.49, 0, a);
      drum(p, ink, 0, 0.55, 0, 0.126, 0.19);
      lamp(ball(p, brass, 0, 0.83, 0, 0.218));
      for (const s of signs) drum(p, s === 1 ? lilac : coral, 0.19 * s, 0.144, 0, 0.085, 0.283);
      box(p, ink, 0, 0.13, 0.46, 0.463, 0.265, 0.12);
      for (let i = -2; i <= 2; i++) lamp(box(p, mint, i * 0.07, 0.13, 0.53, 0.035, i % 2 ? 0.146 : 0.068, 0.02));
      break;
    }
    case 'recycler':
      piece(p, 'funnel', teal, 0, 0.335, 0, 0.53, 0.53, 0.53);
      for (const s of signs) {
        const roller = group(p, 'roller', 0.167 * s, 0.58, 0);
        piece(roller, 'cyl', ink, 0, 0, 0, 0.157, 0.59, 0.157, half);
        for (const a of [0, half]) box(roller, mint, 0, 0, 0, 0.34, 0.065, 0.54).rotation.z = a;
      }
      box(p, brass, 0, 0.099, 0.4, 0.415, 0.193, 0.235);
      break;
    case 'fiberworks':
      for (const s of signs) reel(p, s * 0.29, 0.16, 0.14, 0.215, coral, 'top');
      drum(p, teal, 0, 0.34, -0.19, 0.212, 0.7);
      const spool = group(p, 'spin', 0, 0.39, -0.19);
      for (let i = 0; i < 5; i++) ring(spool, i % 2 ? mint : blue, 0, i * 0.082, 0, 0.236);
      drum(spool, ink, 0, 0.39, 0, 0.29, 0.071);
      box(spool, brass, 0, 0.44, 0, 0.4, 0.04, 0.095);
      break;
    case 'satellite': {
      drum(p, teal, 0, 0.22, 0, 0.165, 0.44);
      const mount = group(p, 'scan', 0, 0.5, 0);
      const dish = group(mount, 'dish');
      dish.rotation.x = 0.56;
      drum(dish, milk, 0, 0, 0, 0.504, 0.096);
      ring(dish, milk, 0, 0.096, 0, 0.51);
      ring(dish, teal, 0, 0.062, 0, 0.28);
      drum(dish, ink, 0, 0.27, 0, 0.035, 0.54);
      lamp(ball(dish, coral, 0, 0.56, 0, 0.12));
      break;
    }
  }
}
