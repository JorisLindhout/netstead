import { translucentOverlay } from './materials';
import { SCENE_PALETTES } from '../design/pigments';
import { ILLUMINATION, MODEL_COLORS } from '../design/scene';
import { excavation, frame } from './construction';
import * as T from 'three';
import type { Glyph } from './glyphs';
import { box, brass, wood, coral } from './kit';

const pigment = SCENE_PALETTES.motion;

export type Activity =
  'Working' | 'Idle' | 'Pit' | 'Frame' | 'Upgrade' | 'Offline' | 'Starved' | 'Full' | 'Congested' | 'Riot';
export function animate(g: Glyph) {
  const rotors: T.Object3D[] = [],
    signals: T.MeshLambertMaterial[] = [],
    lamps: T.MeshLambertMaterial[] = [],
    drawers: T.Mesh[] = [],
    vapor: T.Mesh[] = [];
  g.body.traverse((o) => {
    if (o instanceof T.Mesh) {
      if (o.name.startsWith('wifi')) {
        o.material.transparent = true;
        o.material.depthWrite = false;
        o.material.emissive.setHex(MODEL_COLORS.signalGlow);
        signals.push(o.material);
      }
      if (o.userData.lit) lamps.push(o.material);
      if (o.userData.drawer != null) drawers.push(o);
      if (o.userData.steam != null) vapor.push(o);
    }
    if (/^(spin|press|sway|shake|track|cut|roller|orbit|scan|gauge|winch|slipway|hoist)/.test(o.name)) rotors.push(o);
  });
  const lettering = g.body.getObjectByName('lettering');
  const marquee = g.body.getObjectByName('onAir') as T.Mesh<T.BufferGeometry, T.MeshLambertMaterial> | undefined;
  const roof = g.body.getObjectByName('roof');
  const plate = g.root.getObjectByName('plate');
  let scaffold: T.Group | undefined, pit: T.Group | undefined;
  let previous: Activity | undefined;
  const flag = box(g.root, coral, 0, 0.36, 0.55, 0.115, 0.115, 0.115);
  const hopper = new T.Group();
  g.root.add(hopper);
  hopper.position.set(-0.65, 0.14, 0.21);
  box(hopper, wood, 0, 0, 0, 0.294, 0.061, 0.31);
  for (const sign of [-1, 1]) {
    box(hopper, brass, 0.145 * sign, 0.052, 0, 0.034, 0.113, 0.317);
    box(hopper, brass, 0, 0.052, 0.145 * sign, 0.282, 0.113, 0.034);
  }
  const fire = new T.Group();
  fire.position.y = g.body.getObjectByName('wifi0') ? 0.49 : 0.28;
  fire.name = 'riotFire';
  g.root.add(fire);
  const ember = new T.MeshLambertMaterial({
    color: pigment.ember,
    emissive: new T.Color(pigment.emberGlow),
    emissiveIntensity: ILLUMINATION.ember,
  });
  const tip = new T.MeshLambertMaterial({
    color: pigment.flame,
    emissive: new T.Color(pigment.flameGlow),
    emissiveIntensity: ILLUMINATION.flame,
  });
  const smoke: T.Mesh[] = [];
  const flames: T.Mesh[] = [];
  for (const [x, z, h] of [
    [-0.33, 0.22, 0.81],
    [0.19, -0.18, 1.08],
    [0.08, 0.39, 0.69],
  ] as const) {
    const base = new T.Mesh(new T.ConeGeometry(0.19, h, 7), ember);
    base.position.set(x, 0.54 + h / 2, z);
    const glow = new T.Mesh(new T.ConeGeometry(0.115, h * 0.73, 7), tip);
    glow.position.set(x, 0.5 + h / 2, z + 0.115);
    fire.add(base, glow);
    flames.push(base, glow);
  }
  flag.visible = hopper.visible = fire.visible = false;
  const dark = new T.Color(pigment.offline);
  const soot = new T.Color(pigment.soot);
  let last = -1,
    phase = 0;
  return (time: number, state: Activity, input: number, output: number, stock = 0, dayTime = time) => {
    const on = state === 'Working' || state === 'Congested',
      off = state === 'Offline',
      riot = state === 'Riot',
      building = state === 'Pit' || state === 'Frame' || state === 'Upgrade';
    if (last < 0 || last > time) phase = time;
    else phase += (time - last) * (on ? 1 : off || building || riot ? 0 : 0.075);
    last = time;
    const day = (dayTime * Math.PI) / ILLUMINATION.halfDay;
    if (previous !== state) {
      if (state === 'Pit' && !pit) {
        pit = excavation();
        g.root.add(pit);
      }
      if ((state === 'Frame' || state === 'Upgrade') && !scaffold) {
        scaffold = frame();
        g.root.add(scaffold);
      }
      if (pit) pit.visible = state === 'Pit';
      if (scaffold) scaffold.visible = state === 'Frame' || state === 'Upgrade';
      if (plate) plate.visible = state !== 'Pit';
      g.body.visible = state !== 'Pit';
      if (roof) roof.visible = state !== 'Frame';
      previous = state;
    }
    flag.visible = state === 'Congested';
    flag.position.y = 0.46 + Math.sin(time * 7) * 0.06;
    hopper.visible = state === 'Starved';
    fire.visible = riot;
    if (riot) {
      if (!smoke.length) {
        const geo = new T.IcosahedronGeometry(1, 0);
        const mat = translucentOverlay(0.46, { color: pigment.smoke });
        for (let i = 0; i < 4; i++) {
          const puff = new T.Mesh(geo, mat);
          fire.add(puff);
          smoke.push(puff);
        }
      }
      smoke.forEach((puff, i) => {
        const rise = (time * 0.65 + i * 0.25 + g.root.position.x + 100) % 1;
        puff.position.set(0.62 * rise + 0.08 * Math.sin(time * 3 + i), 1.23 + rise * 1.32, -0.15);
        puff.scale.setScalar(0.27 * Math.sin(rise * Math.PI));
      });
      flames.forEach((f, i) => {
        const flicker = 0.85 + 0.25 * Math.sin(time * (11 + i * 3) + i);
        f.scale.set(flicker, 0.6 + 0.55 * flicker, flicker);
        f.rotation.z = 0.18 * Math.sin(time * 6 + i);
      });
    }

    for (const { m, base } of g.mats)
      m.color.copy(base).lerp(riot ? soot : dark, riot ? 0.55 : off ? 0.62 : building ? 0.22 : 0);
    for (const m of lamps)
      m.emissive
        .copy(m.color)
        .multiplyScalar(
          off || building || riot
            ? 0
            : (on ? ILLUMINATION.lamp : ILLUMINATION.standby) + ILLUMINATION.nightBoost * Math.max(0, -Math.cos(day)),
        );
    for (let i = 0; i < signals.length; i++) {
      const wave = (time + 3 - i * 0.32) % 3;
      const pulse = Math.sin(Math.PI * Math.min(1, wave / 1.45));
      signals[i].opacity = off || building || riot ? 0 : 0.13 + 0.75 * pulse * pulse;
    }
    if (lettering) lettering.visible = on;
    if (marquee && !on) {
      marquee.material.color.copy(dark);
      marquee.material.emissive.setHex(0);
    }
    for (const o of rotors) {
      const wave = Math.sin(phase * 4);
      switch (o.name.replace(/_?\d+$/, '')) {
        case 'spin':
          o.rotation.y = phase * 2.1;
          break;
        case 'orbit':
          o.rotation.y = phase * 1.2;
          break;
        case 'roller':
          o.rotation.z = phase * 3 * Math.sign(o.position.x);
          break;
        case 'press':
          o.position.y = 0.55 - 0.17 * Math.max(0, wave) ** 3;
          break;
        case 'sway':
          o.rotation.z = 0.18 * wave;
          break;
        case 'track':
          if (!off && !riot) o.rotation.z = Math.sin(day - 0.6) * 0.46;
          break;
        case 'shake':
          o.position.x = -0.12 + 0.037 * Math.sin(phase * 18);
          break;
        case 'cut':
          o.rotation.z = 0.32 * wave;
          break;
        case 'scan':
          o.rotation.y = Math.sin(phase * 0.52) * 1.42;
          break;
        case 'gauge':
          o.rotation.z = on ? -0.69 + wave * 0.14 : 1.12;
          break;
        case 'slipway':
          o.position.z = 0.02 + 0.086 * wave;
          break;
        case 'winch':
          o.scale.y = 0.58 - (0.456 + 0.108 * wave) + 0.195;
          break;
        case 'hoist':
          o.position.y = 0.456 + 0.108 * wave;
          break;
      }
    }
    for (const o of drawers) o.position.z = o.userData.drawer < stock ? 0.453 : 0.33;
    for (const m of vapor) {
      const f = (time * 0.55 + m.userData.steam / 3) % 1;
      m.visible = on;
      m.position.y = 0.83 + f * 0.61;
      m.position.x = 0.21 * Math.sin(time + m.userData.steam) + f * 0.13;
      m.scale.setScalar(0.127 * Math.sin(Math.PI * f));
    }
    g.inSlots.forEach((o, i) => (o.visible = !building && !riot && input > i));
    g.outSlots.forEach((o, i) => (o.visible = !building && !riot && output > i));
  };
}
