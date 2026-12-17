import { paintedVertices, flatSurface } from './materials';
import { SCENE_PALETTES } from '../design/pigments';
import { CLIENT, ILLUMINATION } from '../design/scene';
import * as T from 'three';
import { Instances } from './instances';
import { type Client, type ClientKind } from '../sim/living';
import { batchTemplate } from './batch';
import {
  group,
  box,
  drum,
  ball,
  piece,
  ink,
  milk,
  brass,
  wood,
  mint,
  teal,
  coral,
  half,
  plum,
  lilac,
  blue,
} from './kit';

const pigment = SCENE_PALETTES.neighborhood;

const paint: Record<ClientKind, number> = {
  house: coral,
  shop: pigment.shop,
  office: blue,
  gaming: plum,
  studio: pigment.studio,
  hotel: pigment.hotel,
  hospital: pigment.hospital,
  university: pigment.university,
};
const sides = [-1, 1];
const pane = pigment.glass;

function porch(p: T.Group, color: number) {
  box(p, ink, 0, 0.215, 0.338, 0.173, 0.259, 0.053);
  box(p, color, 0, 0.198, 0.362, 0.129, 0.216, 0.032);
  ball(p, brass, 0.038, 0.206, 0.383, 0.016);
  box(p, milk, 0, 0.084, 0.41, 0.297, 0.064, 0.182);
}

function awning(p: T.Group, y: number, c: number) {
  for (let i = -3; i <= 3; i++) {
    const stripe = i % 2 ? c : milk;
    box(p, stripe, i * 0.131, y, 0.398, 0.132, 0.049, 0.252).rotation.x = 0.3;
    piece(p, 'ball', stripe, i * 0.131, y - 0.044, 0.51, 0.066, 0.056, 0.025);
  }
}

function sign(p: T.Group, kind: ClientKind, top: number, c: number, style: number) {
  const roof = group(p, 'skyline', 0, top, 0);
  switch (kind) {
    case 'house':
      if (style === 1) {
        // Flat-roofed terrace, timber pergola and glazed skylight.
        paneBox(roof, teal, -0.13, 0.043, -0.035, 0.395, 0.074, 0.44);
        for (const x of [-0.45, 0.45]) {
          paneBox(roof, c, x, 0.122, 0, 0.065, 0.244, 0.724);
        }
        for (const z of [-0.25, -0.07, 0.11]) paneBox(roof, wood, 0, 0.253, z, 1, 0.064, 0.085);
      } else {
        for (const s of sides) {
          box(roof, c, s * 0.247, 0.127, 0, 0.602, 0.097, 0.88).rotation.z = -s * 0.515;
          box(roof, wood, s * 0.295, 0.139, 0.23, 0.23, 0.053, 0.062).rotation.z = -s * 0.515;
        }
        piece(roof, 'dial', milk, 0, 0.089, 0, 0.471, 0.7, 0.193, -half);
        if (style === 2) {
          // Sea-facing dormer beneath a little projecting hood.
          box(roof, milk, 0, 0.143, 0.377, 0.29, 0.23, 0.243);
          paneBox(roof, teal, 0, 0.143, 0.501, 0.17, 0.113, 0.018);
          box(roof, c, 0, 0.277, 0.38, 0.339, 0.057, 0.327);
        }
      }
      box(roof, milk, 0.312, 0.299, -0.132, 0.126, 0.34, 0.13);
      box(roof, wood, 0.312, 0.469, -0.132, 0.151, 0.072, 0.159);
      break;
    case 'shop':
      awning(p, 0.454, c);
      // A wicker shopping basket with a green apple.
      piece(roof, 'arc', wood, 0, 0.199, 0, 0.179, 0.166, 0.177);
      piece(roof, 'funnel', wood, 0, 0.141, 0, 0.347, 0.211, 0.214);
      for (const s of sides) ball(roof, s === 1 ? mint : coral, s * 0.124, 0.249, 0.029, 0.113);
      break;
    case 'office':
      box(roof, ink, -0.128, 0.069, -0.102, 0.48, 0.137, 0.33);
      for (const s of sides) drum(roof, teal, s * 0.115 - 0.128, 0.149, -0.102, 0.081, 0.025);
      box(roof, pane, 0.081, 0.04, 0.169, 0.49, 0.053, 0.143);
      drum(roof, ink, 0.31, 0.148, -0.153, 0.021, 0.295);
      ball(roof, coral, 0.31, 0.302, -0.153, 0.047);
      break;
    case 'gaming': {
      const pad = group(roof, 'gamepad', 0, 0.144, 0);
      pad.rotation.x = -0.67;
      box(pad, ink, 0, 0, 0, 0.661, 0.237, 0.176);
      for (const s of sides) piece(pad, 'ball', ink, s * 0.24, -0.05, 0, 0.133, 0.163, 0.107);
      box(pad, mint, -0.211, 0, 0.119, 0.179, 0.057, 0.039);
      box(pad, mint, -0.211, 0, 0.118, 0.054, 0.165, 0.04);
      ball(pad, lilac, 0.134, -0.038, 0.098, 0.052);
      ball(pad, coral, 0.238, 0.018, 0.098, 0.05);
      break;
    }
    case 'studio':
      // Oversized enamel palette with a tilted paint brush.
      piece(roof, 'cyl', milk, 0, 0.146, 0, 0.347, 0.082, 0.26, 0.42);
      for (const [i, pigment] of [brass, coral, blue, mint, plum].entries()) {
        const a = i * 0.82 - 0.15,
          z = 0.155 * Math.sin(a);
        ball(roof, pigment, 0.24 * Math.cos(a), 0.201 - z * 0.45, z, 0.056);
      }
      box(roof, wood, 0.037, 0.276, -0.124, 0.092, 0.59, 0.089).rotation.z = -0.79;
      ball(roof, c, 0.247, 0.49, -0.124, 0.086);
      break;
    case 'hotel':
      awning(p, 0.454, c);
      drum(roof, ink, 0, 0.082, 0, 0.29, 0.168);
      piece(roof, 'dome', mint, 0, 0.145, 0, 0.31, 0.22, 0.31);
      ball(roof, brass, 0, 0.385, 0, 0.058);
      for (const s of sides) box(p, milk, 0.39 * s, top / 2, 0.347, 0.05, top, 0.06);
      break;
    case 'hospital':
      box(roof, milk, 0, 0.071, 0, 0.84, 0.15, 0.586);
      box(roof, teal, 0, 0.165, 0, 0.448, 0.051, 0.143);
      box(roof, teal, 0, 0.164, 0, 0.143, 0.05, 0.45);
      for (const s of sides) {
        box(p, milk, s * 0.479, 0.294, 0, 0.26, 0.419, 0.54);
        box(p, c, s * 0.479, 0.49, 0, 0.28, 0.084, 0.56);
      }
      break;
    case 'university':
      for (const s of [-3, -1, 1, 3]) drum(p, milk, 0.14 * s, top * 0.5, 0.39, 0.048, top - 0.06);
      box(p, milk, 0, top, 0.36, 1.055, 0.086, 0.201);
      box(roof, c, 0, 0.116, -0.052, 0.373, 0.298, 0.382);
      piece(roof, 'dome', teal, 0, 0.257, -0.052, 0.248, 0.17, 0.248);
      piece(roof, 'cyl', milk, 0, 0.155, 0.151, 0.101, 0.042, 0.101, half);
      box(roof, ink, 0, 0.183, 0.177, 0.018, 0.064, 0.012);
      box(roof, ink, 0.026, 0.151, 0.177, 0.061, 0.019, 0.012);
  }
}

// Window glass and the inset behind it are flat at this scale. Reuse a
// low-poly pane in place of the full beveled wall geometry on repeated floors.
const flatPane = new T.BoxGeometry();
function paneBox(...args: Parameters<typeof box>) {
  const mesh = box(...args);
  mesh.geometry = flatPane;
}

const homes = new Map<string, T.Group>();
const windowMaterial = flatSurface();
const facadeMaterial = paintedVertices();
const boards = new T.Group();
for (const x of [-0.266, 0, 0.266]) {
  box(boards, wood, x, 0.248, 0.403, 0.242, 0.065, 0.033).rotation.z = 0.67;
  box(boards, wood, x, 0.248, 0.399, 0.242, 0.065, 0.033).rotation.z = -0.67;
}
for (const s of sides) {
  piece(boards, 'ball', pigment.shrubShade, s * 0.46, 0.121, 0.392, 0.21, 0.144, 0.168);
  piece(boards, 'ball', pigment.shrubLight, s * 0.39, 0.199, 0.479, 0.113, 0.168, 0.127);
}
batchTemplate(boards);

function residence(kind: ClientKind, level: number, style: number) {
  const key = kind + level + '-' + style;
  let template = homes.get(key);
  if (!template) {
    const walls = new T.Group(),
      glass = new T.Group();
    const c = kind === 'house' ? [coral, teal, pigment.houseBlue][style] : paint[kind];
    const floors = level + (kind === 'office' || kind === 'hotel' ? 1 : 0);
    const h = CLIENT.storey;
    const top = 0.105 + floors * h;
    box(walls, pigment.foundation, 0, CLIENT.foundationY, 0, ...CLIENT.foundation);
    for (let floor = 0; floor < floors; floor++) {
      const y = 0.105 + h * floor;
      box(walls, kind === 'university' ? c : milk, 0, y + h / 2, 0, 0.913, h + 0.01, 0.68);
      box(walls, c, 0, y + h - 0.014, 0, 1.012, 0.084, 0.77);
      for (let x = -1; x <= 1; x++) {
        if (!floor && !x) continue;
        paneBox(walls, ink, x * 0.278, y + 0.166, 0.34, ...CLIENT.window);
        paneBox(glass, milk, x * 0.278, y + 0.166, 0.359, ...CLIENT.pane);
      }
      for (const s of sides) paneBox(glass, milk, s * 0.46, y + 0.168, 0, 0.028, 0.132, 0.319);
    }
    porch(walls, c);
    sign(walls, kind, top, c, style);
    if (style === 1 && kind !== 'house') {
      for (let f = 1; f < floors; f++) {
        paneBox(walls, milk, 0, 0.1 + f * h, 0.418, 0.782, 0.042, 0.175);
        paneBox(walls, c, 0, 0.163 + f * h, 0.49, 0.782, 0.101, 0.035);
      }
      for (const x of [-0.41, 0.41]) paneBox(walls, wood, x, 0.18, 0.48, 0.036, 0.35, 0.036);
      paneBox(walls, c, 0, 0.36, 0.478, 0.883, 0.04, 0.187);
    }
    if (level >= 2) {
      for (const s of sides) {
        piece(walls, 'funnel', wood, s * 0.465, 0.142, 0.407, 0.078, 0.11, 0.07);
        piece(walls, 'ball', mint, s * 0.465, 0.264, 0.407, 0.106, 0.142, 0.106);
      }
    }
    batchTemplate(walls);
    batchTemplate(glass);
    template = new T.Group();
    template.add(walls, glass);
    template.userData.height = top + 0.56;
    homes.set(key, template);
  }
  return template;
}

function annex(kind: ClientKind) {
  const key = 'annex' + kind;
  let template = homes.get(key);
  if (template) return template;
  template = new T.Group();
  box(template, pigment.foundation, 0, 0.045, 0, 1.14, 0.089, 0.952);
  if (kind === 'hospital') {
    // Rooftop ambulance landing pad — soft pad with a raised teal H.
    box(template, milk, 0, 0.23, 0, 1, 0.34, 0.79);
    paneBox(template, teal, 0, 0.24, 0.403, 0.83, 0.147, 0.028);
    drum(template, pigment.poolEdge, 0, 0.445, 0, 0.523, 0.102);
    drum(template, pigment.poolWater, 0, 0.492, 0, 0.455, 0.036);
    for (const x of [-0.141, 0.141]) paneBox(template, milk, x, 0.525, 0, 0.082, 0.04, 0.443);
    paneBox(template, milk, 0, 0.525, 0, 0.3, 0.04, 0.086);
    for (const s of sides) ball(template, coral, s * 0.445, 0.545, 0, 0.041);
  } else {
    // University observatory and sky-facing telescope.
    drum(template, paint.university, 0, 0.318, 0, 0.415, 0.475);
    drum(template, milk, 0, 0.56, 0, 0.472, 0.069);
    piece(template, 'dome', teal, 0, 0.59, 0, 0.434, 0.412, 0.434);
    const scope = group(template, 'telescope', 0, 0.61, 0);
    scope.rotation.z = -0.83;
    drum(scope, ink, 0, 0.44, 0, 0.104, 0.611);
    drum(scope, brass, 0, 0.743, 0, 0.131, 0.066);
    drum(scope, mint, 0, 0.783, 0, 0.097, 0.024);
  }
  batchTemplate(template);
  homes.set(key, template);
  return template;
}

function geometry(group: T.Object3D) {
  return (group.children.find((m) => m instanceof T.Mesh) as T.Mesh).geometry;
}

// Each unique silhouette is baked once. Occupancy, night lighting and
// satisfaction are instance colors, never new materials per building.
export class Neighborhood {
  private batches = new Map<T.BufferGeometry, Instances>();
  private tint = new T.Color();
  constructor(private scene: T.Scene) {}
  begin() {
    for (const b of this.batches.values()) b.begin();
  }
  end() {
    for (const b of this.batches.values()) b.end();
  }
  private draw(
    part: T.Object3D,
    x: number,
    z: number,
    angle: number,
    color: number | T.Color,
    material: T.Material = facadeMaterial,
    y = 0.035,
  ) {
    const geo = geometry(part);
    let batch = this.batches.get(geo);
    if (!batch) {
      batch = new Instances(this.scene, geo, material, 4);
      this.batches.set(geo, batch);
    }
    batch.add(color, x, y, z, 1, 1, 1, 0, angle);
  }
  plot(c: Client, t: number, x: number, z: number, angle: number, y = 0.035) {
    const style = (Math.imul(c.id, 2654435761) >>> 1) % (c.kind === 'house' ? 3 : 2);
    const home = residence(c.kind, c.level, style);
    const vacant = c.status === 'abandoned';
    const tint = this.tint.setScalar(vacant ? 0.37 : 0.68 + c.satisfaction * 0.32);
    this.draw(home.children[0], x, z, angle, tint, facadeMaterial, y);
    const night = Math.cos((t * Math.PI) / ILLUMINATION.halfDay) < -0.04;
    this.draw(
      home.children[1],
      x,
      z,
      angle,
      c.served > 0 && !vacant ? (night ? pigment.nightWindow : pane) : pigment.darkWindow,
      windowMaterial,
      y,
    );
    if (vacant) this.draw(boards, x, z, angle, SCENE_PALETTES.neutral.white, facadeMaterial, y);
    return home.userData.height as number;
  }
  campus(c: Client, x: number, z: number, y = 0.035) {
    this.draw(
      annex(c.kind),
      x,
      z,
      0,
      c.status === 'abandoned' ? pigment.vacant : SCENE_PALETTES.neutral.white,
      facadeMaterial,
      y,
    );
  }
}

export function survey() {
  const site = new T.Group();
  for (const s of sides) {
    for (const d of sides) {
      drum(site, wood, s * 0.46, 0.145, d * 0.38, 0.036, 0.27);
      drum(site, brass, s * 0.46, 0.269, d * 0.38, 0.045, 0.064);
    }
    box(site, milk, s * 0.46, 0.178, 0, 0.015, 0.018, 0.76);
    box(site, milk, 0, 0.178, s * 0.38, 0.936, 0.018, 0.015);
  }
  drum(site, teal, 0, 0.319, 0, 0.043, 0.651);
  piece(site, 'dial', coral, 0.14, 0.542, 0, 0.14, 0.048, 0.132, half, 0, -half);
  batchTemplate(site);
  return site;
}
