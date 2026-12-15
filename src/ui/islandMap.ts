import { islandMapText } from '../content/en/islandMapText';
import { button } from './components';
import { toWorld } from '../hex';
import type { World } from '../sim/world';
import type { Renderer } from '../render/renderer';
import { specialtyLabel } from '../content/feedback';
export function islandMap(
  w: World,
  r: Renderer,
  panel: HTMLDialogElement,
  show: (title: string, body: string) => void,
  focus: (x: number, z: number) => void,
) {
  show(
    islandMapText.archipelago,
    `<canvas width="720" height="420"></canvas><p>${islandMapText.moveCamera}</p>` +
      w.lands
        .map((l) =>
          button('land' + l.id, l.name + `<small>` + specialtyLabel(l.specialty) + `</small>`, l.reached, true),
        )
        .join(''),
  );
  const c = panel.querySelector('canvas')!,
    ctx = c.getContext('2d')!;
  ctx.fillStyle = '#a4ced2';
  ctx.fillRect(0, 0, 720, 420);
  const land = [...w.tiles.values()].filter((t) => t.land >= 0);
  const pts = land.map(toWorld);
  const xs = pts.map((p) => p.x),
    zs = pts.map((p) => p.z);
  const x = Math.min(...xs),
    z = Math.min(...zs);
  const scale = Math.min(670 / (Math.max(...xs) - x), 370 / (Math.max(...zs) - z));
  function dot(px: number, pz: number, size: number, color: string) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(25 + (px - x) * scale, 25 + (pz - z) * scale, size, 0, Math.PI * 2);
    ctx.fill();
  }
  land.forEach((t, i) => dot(pts[i].x, pts[i].z, scale * 1.1, w.lands[t.land].reached ? '#fff1ce' : '#d3e0d1'));
  for (const seg of w.segments.values())
    for (const h of seg.path) {
      const p = toWorld(h);
      dot(p.x, p.z, 4, '#856753');
    }
  for (const b of w.buildings.values()) {
    const p = toWorld(b);
    dot(p.x, p.z, 6, '#25625c');
  }
  dot(r.target.x, r.target.z, 10, '#de633a');
  c.onclick = (e) =>
    focus(x + ((e.offsetX * 720) / c.clientWidth - 25) / scale, z + ((e.offsetY * 420) / c.clientHeight - 25) / scale);
}
