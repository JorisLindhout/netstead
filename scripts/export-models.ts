// Bake the current procedural glyphs to GLB so they can be edited in Blender.
import { roles, launch } from '../src/render/props';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import type { BuildingKind, Good, PatchKind } from '../src/defs';

const fakeCtx = {
  createRadialGradient: () => ({ addColorStop() {} }),
  fillRect() {},
  fillStyle: null as unknown,
};
(globalThis as unknown as { document: unknown }).document = {
  createElement: (tag: string) => (tag === 'canvas' ? { width: 64, height: 64, getContext: () => fakeCtx } : {}),
};

const { BUILDINGS, GOODS } = await import('../src/defs');
const { makeBuildingGlyph, makeCrew, makeGood, makeJunction, makePatchGlyph } = await import('../src/render/glyphs');

const outDir = join(fileURLToPath(new URL('.', import.meta.url)), '../public/models');

const BUILDING_KINDS = Object.keys(BUILDINGS) as BuildingKind[];
const PATCH_KINDS: PatchKind[] = ['spring', 'grove', 'wellspring', 'shell'];

function isShadow(obj: THREE.Object3D): boolean {
  if (!(obj instanceof THREE.Mesh)) return false;
  const mat = obj.material as THREE.Material & { map?: THREE.Texture | null };
  return !!mat?.map || obj.renderOrder === 1;
}

function extrasOf(obj: THREE.Object3D): Record<string, unknown> | undefined {
  const src = obj.userData;
  const extras: Record<string, unknown> = {};
  for (const key of [
    'lit',
    'drawer',
    'steam',
    'minWealth',
    'ripple',
    'bobble',
    'twinkle',
    'glint',
    'baseY',
    'baseScale',
    'hidden',
  ]) {
    if (src[key] !== undefined) extras[key] = src[key];
  }
  if (obj.visible === false) extras.hidden = true;
  return Object.keys(extras).length ? extras : undefined;
}

function color4(c: THREE.Color, a = 1): [number, number, number, number] {
  return [c.r, c.g, c.b, a];
}

interface Packed {
  json: Record<string, unknown>;
  bin: Uint8Array;
}

function packGroup(root: THREE.Object3D): Packed {
  root.updateWorldMatrix(true, true);
  const nodes: Record<string, unknown>[] = [];
  const meshes: Record<string, unknown>[] = [];
  const materials: Record<string, unknown>[] = [];
  const accessors: Record<string, unknown>[] = [];
  const bufferViews: Record<string, unknown>[] = [];
  const chunks: Uint8Array[] = [];
  let offset = 0;

  const geoCache = new Map<string, { position: number; normal: number | null; index: number | null }>();
  const matCache = new Map<THREE.Material, number>();

  const align4 = (n: number) => (n + 3) & ~3;

  const pushView = (bytes: Uint8Array, target?: number): number => {
    const padded = new Uint8Array(align4(bytes.length));
    padded.set(bytes);
    bufferViews.push({
      buffer: 0,
      byteOffset: offset,
      byteLength: bytes.length,
      ...(target !== undefined ? { target } : {}),
    });
    chunks.push(padded);
    offset += padded.length;
    return bufferViews.length - 1;
  };

  const pushAccessor = (
    bytes: Uint8Array,
    componentType: number,
    count: number,
    type: string,
    min?: number[],
    max?: number[],
    target?: number,
  ): number => {
    const view = pushView(bytes, target);
    accessors.push({
      bufferView: view,
      componentType,
      count,
      type,
      ...(min ? { min } : {}),
      ...(max ? { max } : {}),
    });
    return accessors.length - 1;
  };

  const addGeometry = (geo: THREE.BufferGeometry) => {
    const key = geo.uuid;
    const hit = geoCache.get(key);
    if (hit) return hit;
    const pos = geo.getAttribute('position');
    const nrm = geo.getAttribute('normal');
    const idx = geo.getIndex();
    if (!pos) throw new Error('geometry missing position');

    const posArr = new Float32Array(pos.count * 3);
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      posArr[i * 3] = x;
      posArr[i * 3 + 1] = y;
      posArr[i * 3 + 2] = z;
      if (x < min[0]) min[0] = x;
      if (y < min[1]) min[1] = y;
      if (z < min[2]) min[2] = z;
      if (x > max[0]) max[0] = x;
      if (y > max[1]) max[1] = y;
      if (z > max[2]) max[2] = z;
    }
    const position = pushAccessor(
      new Uint8Array(posArr.buffer, posArr.byteOffset, posArr.byteLength),
      5126,
      pos.count,
      'VEC3',
      min,
      max,
      34962,
    );

    let normal: number | null = null;
    if (nrm) {
      const nArr = new Float32Array(nrm.count * 3);
      for (let i = 0; i < nrm.count; i++) {
        nArr[i * 3] = nrm.getX(i);
        nArr[i * 3 + 1] = nrm.getY(i);
        nArr[i * 3 + 2] = nrm.getZ(i);
      }
      normal = pushAccessor(
        new Uint8Array(nArr.buffer, nArr.byteOffset, nArr.byteLength),
        5126,
        nrm.count,
        'VEC3',
        undefined,
        undefined,
        34962,
      );
    }

    let index: number | null = null;
    if (idx) {
      const use32 = idx.count > 65535;
      if (use32) {
        const a = new Uint32Array(idx.count);
        for (let i = 0; i < idx.count; i++) a[i] = idx.getX(i);
        index = pushAccessor(
          new Uint8Array(a.buffer, a.byteOffset, a.byteLength),
          5125,
          idx.count,
          'SCALAR',
          undefined,
          undefined,
          34963,
        );
      } else {
        const a = new Uint16Array(idx.count);
        for (let i = 0; i < idx.count; i++) a[i] = idx.getX(i);
        index = pushAccessor(
          new Uint8Array(a.buffer, a.byteOffset, a.byteLength),
          5123,
          idx.count,
          'SCALAR',
          undefined,
          undefined,
          34963,
        );
      }
    }

    const rec = { position, normal, index };
    geoCache.set(key, rec);
    return rec;
  };

  const addMaterial = (mat: THREE.Material): number => {
    const hit = matCache.get(mat);
    if (hit !== undefined) return hit;
    const any = mat as THREE.MeshLambertMaterial;
    const color = any.color ?? new THREE.Color(0xffffff);
    const emissive = any.emissive ?? new THREE.Color(0);
    const opacity = any.opacity ?? 1;
    materials.push({
      name: mat.name || undefined,
      pbrMetallicRoughness: {
        baseColorFactor: color4(color, opacity),
        metallicFactor: 0,
        roughnessFactor: 0.78,
      },
      emissiveFactor: [emissive.r, emissive.g, emissive.b],
      ...(opacity < 1 || any.transparent ? { alphaMode: 'BLEND' } : {}),
    });
    const i = materials.length - 1;
    matCache.set(mat, i);
    return i;
  };

  const addMesh = (mesh: THREE.Mesh): number => {
    const geo = addGeometry(mesh.geometry);
    const mat = addMaterial(mesh.material as THREE.Material);
    const primitive: Record<string, unknown> = {
      attributes: { POSITION: geo.position, ...(geo.normal != null ? { NORMAL: geo.normal } : {}) },
      material: mat,
      mode: 4,
    };
    if (geo.index != null) primitive.indices = geo.index;
    meshes.push({ name: mesh.name || undefined, primitives: [primitive] });
    return meshes.length - 1;
  };

  const addNode = (obj: THREE.Object3D): number => {
    const childIdx: number[] = [];
    for (const child of obj.children) {
      if (isShadow(child)) continue;
      childIdx.push(addNode(child));
    }
    const node: Record<string, unknown> = {};
    if (obj.name) node.name = obj.name;
    const p = obj.position;
    const q = obj.quaternion;
    const s = obj.scale;
    if (p.x || p.y || p.z) node.translation = [p.x, p.y, p.z];
    if (Math.abs(q.x) > 1e-8 || Math.abs(q.y) > 1e-8 || Math.abs(q.z) > 1e-8 || Math.abs(q.w - 1) > 1e-8) {
      node.rotation = [q.x, q.y, q.z, q.w];
    }
    if (Math.abs(s.x - 1) > 1e-8 || Math.abs(s.y - 1) > 1e-8 || Math.abs(s.z - 1) > 1e-8) {
      node.scale = [s.x, s.y, s.z];
    }
    if (obj instanceof THREE.Mesh) node.mesh = addMesh(obj);
    if (childIdx.length) node.children = childIdx;
    const extras = extrasOf(obj);
    if (extras) node.extras = extras;
    nodes.push(node);
    return nodes.length - 1;
  };

  const phone = root.getObjectByName('phone');
  if (phone) {
    phone.userData.hidden = true;
    phone.visible = true;
  }

  const rootIndex = addNode(root);
  const bin = new Uint8Array(offset);
  let at = 0;
  for (const c of chunks) {
    bin.set(c, at);
    at += c.length;
  }

  const json: Record<string, unknown> = {
    asset: { version: '2.0', generator: 'netstead-export-models' },
    scene: 0,
    scenes: [{ nodes: [rootIndex] }],
    nodes,
    meshes,
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: bin.length }],
  };

  if (phone) phone.visible = false;
  return { json, bin };
}

function writeGlb(path: string, packed: Packed): void {
  const jsonText = JSON.stringify(packed.json);
  const jsonBytes = Buffer.from(jsonText, 'utf8');
  const jsonPad = (jsonBytes.length + 3) & ~3;
  const binPad = (packed.bin.length + 3) & ~3;
  const total = 12 + 8 + jsonPad + 8 + binPad;
  const out = Buffer.alloc(total);
  out.writeUInt32LE(0x46546c67, 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(total, 8);
  out.writeUInt32LE(jsonPad, 12);
  out.writeUInt32LE(0x4e4f534a, 16);
  jsonBytes.copy(out, 20);
  out.fill(0x20, 20 + jsonBytes.length, 20 + jsonPad);
  const binHeader = 20 + jsonPad;
  out.writeUInt32LE(binPad, binHeader);
  out.writeUInt32LE(0x004e4942, binHeader + 4);
  Buffer.from(packed.bin).copy(out, binHeader + 8);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, out);
}

function save(rel: string, root: THREE.Object3D): void {
  const path = join(outDir, rel);
  writeGlb(path, packGroup(root));
  console.log('wrote', rel);
}

for (const kind of BUILDING_KINDS) {
  if (kind === 'neighbor') continue;
  for (const tier of (BUILDINGS[kind].upgradable ? [1, 2, 3] : [1]) as (1 | 2 | 3)[]) {
    const glyph = makeBuildingGlyph(kind, tier);
    save(`buildings/${kind}${tier > 1 ? '-' + tier : ''}.glb`, glyph.root);
  }
}

for (const kind of PATCH_KINDS) {
  save(`patches/${kind}.glb`, makePatchGlyph(kind, 3));
}

for (const role of roles) save(role === 'resident' ? 'crew.glb' : 'crew/' + role + '.glb', makeCrew(role));
save('junction.glb', makeJunction());
save('launch.glb', launch());

for (const good of GOODS) {
  const mesh = makeGood(good as Good);
  mesh.name = good;
  const g = new THREE.Group();
  g.add(mesh);
  save(`goods/${good}.glb`, g);
}

console.log(`done → ${outDir}`);
