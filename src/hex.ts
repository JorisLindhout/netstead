export interface Hex {
  q: number;
  r: number;
}

export const SQRT3 = Math.sqrt(3);

/** Pointy-top axial directions. Index 5 (0,+1) is lower-right on screen: the door side. */
export const DIRS: readonly Hex[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

export const DOOR_DIR = DIRS[5];

export function hkey(q: number, r: number): number {
  return (q + 512) * 1024 + (r + 512);
}

export function keyOf(h: Hex): number {
  return hkey(h.q, h.r);
}

export function add(a: Hex, b: Hex): Hex {
  return { q: a.q + b.q, r: a.r + b.r };
}

export function eq(a: Hex, b: Hex): boolean {
  return a.q === b.q && a.r === b.r;
}

export function neighbors(h: Hex): Hex[] {
  return DIRS.map((d) => add(h, d));
}

export function distance(a: Hex, b: Hex): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

export function adjacent(a: Hex, b: Hex): boolean {
  return distance(a, b) === 1;
}

export function toWorld(h: Hex): { x: number; z: number } {
  return { x: SQRT3 * (h.q + h.r / 2), z: 1.5 * h.r };
}

function roundCube(fq: number, fr: number): Hex {
  const fs = -fq - fr;
  let q = Math.round(fq);
  let r = Math.round(fr);
  const s = Math.round(fs);
  const dq = Math.abs(q - fq);
  const dr = Math.abs(r - fr);
  const ds = Math.abs(s - fs);
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  return { q: q + 0, r: r + 0 };
}

export function fromWorld(x: number, z: number): Hex {
  const q = (SQRT3 / 3) * x - z / 3;
  const r = (2 / 3) * z;
  return roundCube(q, r);
}

export function line(a: Hex, b: Hex): Hex[] {
  const n = distance(a, b);
  const out: Hex[] = [];
  for (let i = 0; i <= n; i++) {
    const t = n === 0 ? 0 : i / n;
    out.push(roundCube(a.q + (b.q - a.q) * t + 1e-6, a.r + (b.r - a.r) * t + 1e-6));
  }
  return out;
}
