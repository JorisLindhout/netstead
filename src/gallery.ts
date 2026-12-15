import { actionButton, control, selectField, rangeField } from './ui/components';
import { VIEW, LIGHTING, ILLUMINATION, DIMENSIONS } from './design/scene';
import { SCENE_PALETTES } from './design/pigments';
import { PALETTE } from './palette';
import { paintedSurface } from './render/materials';
import { advancePreview } from './design/animation';
import { galleryText as text } from './content/en/gallery';
type Category = keyof typeof text.categories;
import { signalGeometry } from './render/network';
import { spanCurve, addSpanEnds } from './render/renderer';
import * as T from 'three';
import './gallery.css';
import {
  PATCH_GRADE_NAMES,
  PATCH_WEALTH_FLOOR,
  BUILDINGS,
  GOODS,
  GOOD_NAMES,
  PATCH_NAMES,
  type BuildingKind,
  type PatchKind,
} from './defs';
import {
  loadModels,
  makeBuildingGlyph,
  makeCrew,
  makeGood,
  makeJunction,
  makeLaunch,
  makePatchGlyph,
  updatePatchGlyph,
} from './render/prefabs';
import { animate, type Activity } from './render/motion';
import { box, ball, ink, brass, mint, teal } from './render/kit';
import { CREW_SCALE, roles, pose } from './render/props';

document.title = 'Netstead · ' + text.title;
document.body.innerHTML = `<canvas></canvas><header><div class="brand"><img src="/favicon.svg" alt="">Netstead <span>${text.title}</span></div>
<a href="/">${text.home}</a></header>
<section><nav></nav><aside>
${selectField(
  text.activity,
  `${Object.entries(text.activities)
    .map(([id, label]) => '<option value="' + id + '">' + label + '</option>')
    .join('')}`,
)}
${selectField(
  text.supply,
  `
<option value="1">${PATCH_GRADE_NAMES.rich}</option><option value="0.55">${PATCH_GRADE_NAMES.okay}</option><option value="${PATCH_WEALTH_FLOOR}">${PATCH_GRADE_NAMES.thin}</option>`,
  { id: 'supply', hidden: true },
)}
${actionButton('play', text.pause, {}, 'id')}${actionButton('spin', text.rotate, {}, 'id')}${actionButton('actual', text.size, {}, 'id')}
${actionButton('minus', '−', { label: text.out }, 'id')}${actionButton('plus', '+', { label: text.zoom }, 'id')}${actionButton('reset', text.reset, {}, 'id')}
</aside></section><p>${text.hint}</p><main>${text.loading}</main>`;
const canvas = document.querySelector('canvas')!,
  grid = document.querySelector('main')!;
const gl = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
const scene = new T.Scene(),
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 80);
const key = new T.DirectionalLight(LIGHTING.galleryKey, ILLUMINATION.sun);
key.position.set(-5, 10, 6);
scene.add(new T.HemisphereLight(LIGHTING.galleryFill, LIGHTING.galleryBounce, ILLUMINATION.gallerySky), key);
await loadModels();
interface Sample {
  category: Category;
  name: string;
  object: T.Object3D;
  tick: (t: number, state: Activity) => void;
  size: number;
  center: number;
}
const models: Sample[] = [];
function add(
  category: Category,
  name: string,
  object: T.Object3D,
  tick: Sample['tick'] = () => {},
  size = 2.32,
  center = 0.62,
) {
  object.visible = false;
  scene.add(object);
  models.push({ category, name, object, tick, size, center });
}
for (const k of Object.keys(BUILDINGS) as BuildingKind[]) {
  if (k === 'neighbor') continue;
  for (const tier of (BUILDINGS[k].upgradable ? [1, 2, 3] : [1]) as (1 | 2 | 3)[]) {
    const g = makeBuildingGlyph(k, tier),
      motion = animate(g);
    add('Buildings', BUILDINGS[k].name + (tier > 1 ? ' · ' + tier : ''), g.root, (t, state) =>
      motion(t, state, state === 'Starved' ? 0 : 1, state === 'Full' ? 3 : 1, 4),
    );
  }
}
add('Network', text.node, makeJunction(), undefined, 0.96, 0.11);
add('Network', text.launch, makeLaunch(), undefined, 1.55, -0.1);
for (const express of [false, true]) {
  const row = new T.Group();
  box(row, express ? teal : SCENE_PALETTES.roads.previewBed, 0, 0, 0, 1.732, 0.052, express ? 0.48 : 0.36);
  for (const side of express ? [-1, 1] : [1]) {
    const z = side * (express ? 0.213 : 0.153);
    box(row, express ? mint : teal, 0, 0.06, z, 1.732, 0.072, 0.083);
    for (const s of [-1, 1]) box(row, ink, s * 0.615, 0.06, z, 0.14, 0.117, 0.13);
  }
  for (const s of [-1, 1]) {
    const n = makeJunction();
    n.position.x = s * 0.866;
    row.add(n);
  }
  // Digital load bolt on the fiber shoulder (freight is walkers only in play).
  const light = new T.Mesh(
    signalGeometry({
      pulseTail: [0.07, 0.29, 0.29],
      pulseBody: [0.29, 1, 0.94],
      pulseHead: [0.74, 1, 0.96],
    }),
    new T.MeshBasicMaterial({ vertexColors: true }),
  );
  light.position.set(0, 0.153, express ? 0.213 : 0.153);
  row.add(light);
  add(
    'Network',
    express ? text.express : text.link,
    row,
    (t) => {
      const u = (t * (express ? 2 : 1)) % 1;
      light.position.x = (u - 0.5) * 1.732;
      light.scale.setScalar(Math.min(1, u * 5, (1 - u) * 5));
    },
    2.67,
    0.12,
  );
}
{
  const cable = new T.Group();
  const curve = spanCurve([
    { q: -1, r: 0 },
    { q: 1, r: 0 },
  ]);
  cable.add(new T.Mesh(new T.TubeGeometry(curve, 48, DIMENSIONS.cableRadius, 12), paintedSurface(PALETTE.accent)));
  addSpanEnds(cable, curve);
  const pulse = ball(cable, brass, 0, 0, 0, 0.114);
  add(
    'Network',
    text.sea,
    cable,
    (t) => {
      pulse.position.copy(curve.getPointAt((t * 0.24) % 1));
      pulse.position.y += 0.16;
    },
    5.1,
    -0.04,
  );
}
for (const role of roles) {
  const g = makeCrew(role, models.length);
  add(
    'Crew',
    text.roles[role],
    g,
    (t, state) =>
      pose(g, t, 0, state === 'Idle', state === 'Working', state === 'Starved' ? 0.1 : 1, state === 'Congested'),
    1.18 * CREW_SCALE,
    0.405 * CREW_SCALE,
  );
}
for (const k of GOODS) add('Goods', GOOD_NAMES[k], makeGood(k), undefined, 0.53, 0);
for (const k of Object.keys(PATCH_NAMES) as PatchKind[]) {
  const g = makePatchGlyph(k, 3);
  updatePatchGlyph(g, 1);
  add(
    'Resources',
    PATCH_NAMES[k],
    g,
    (t, state) =>
      updatePatchGlyph(
        g,
        filter === 'Resources' ? Number(supply.value) : state === 'Starved' ? PATCH_WEALTH_FLOOR : 1,
        t,
      ),
    2.22,
    0.56,
  );
}
const selected = new Set<Sample>();
let filter = 'All',
  spin = false,
  playing = !matchMedia('(prefers-reduced-motion: reduce)').matches,
  actual = false,
  yaw = 0.36,
  tilt = 0.6,
  zoom = 1;
const nav = document.querySelector('nav')!,
  supply = document.querySelector<HTMLSelectElement>('#supply')!,
  status = document.querySelector('select')!;
const button = (id: string) => document.querySelector<HTMLButtonElement>('#' + id)!;
let cards: { model: Sample; view: HTMLElement }[] = [];
function renderGrid() {
  status.hidden = filter === 'Resources';
  supply.hidden = !status.hidden;
  nav.replaceChildren();
  grid.replaceChildren();
  cards = [];
  for (const name of ['All', ...new Set(models.map((m) => m.category)), 'Compare'] as const) {
    const b = control(undefined, undefined, {
      disabled: name === 'Compare' && !selected.size,
      pressed: filter === name,
    });
    b.textContent = name === 'Compare' ? text.categories.Compare + ' (' + selected.size + ')' : text.categories[name];
    b.classList.toggle('active', filter === name);
    b.onclick = () => {
      filter = name;
      renderGrid();
      window.scrollTo(0, 0);
    };
    nav.append(b);
  }
  const visible = models.filter(
    (m) => filter === 'All' || m.category === filter || (filter === 'Compare' && selected.has(m)),
  );
  grid.classList.toggle('large', visible.length <= 3);
  for (const model of visible) {
    const item = document.createElement('article'),
      view = document.createElement('div'),
      pick = control(undefined, undefined, { pressed: selected.has(model) });
    item.classList.toggle('selected', selected.has(model));
    pick.textContent = model.name + (selected.has(model) ? '   ✓' : '   +');
    pick.onclick = () => {
      if (selected.has(model)) selected.delete(model);
      else if (selected.size < 3) selected.add(model);
      else {
        document.querySelector('p')!.textContent = text.limit;
        return;
      }
      if (!selected.size && filter === 'Compare') filter = 'All';
      document.querySelector('p')!.textContent = text.hint;
      renderGrid();
    };
    item.append(view, pick);
    grid.append(item);
    cards.push({ model, view });
    let x = 0,
      y = 0;
    view.onpointerdown = (e) => {
      view.setPointerCapture(e.pointerId);
      x = e.clientX;
      y = e.clientY;
      spin = false;
      sync();
    };
    view.onpointermove = (e) => {
      if (!view.hasPointerCapture(e.pointerId)) return;
      yaw += (e.clientX - x) * 0.014;
      tilt = Math.max(0.02, Math.min(1.55, tilt + (e.clientY - y) * 0.012));
      x = e.clientX;
      y = e.clientY;
    };
    view.addEventListener(
      'wheel',
      (e) => {
        if (!e.ctrlKey && !e.metaKey && visible.length > 3) return;
        e.preventDefault();
        magnify(Math.exp(-e.deltaY * 0.002));
      },
      { passive: false },
    );
  }
}
function sync() {
  button('spin').ariaPressed = String(spin);
  button('spin').classList.toggle('active', spin);
  button('actual').ariaPressed = String(actual);
  button('actual').classList.toggle('active', actual);
  button('play').textContent = playing ? text.pause : text.play;
}
function magnify(f: number) {
  actual = false;
  zoom = Math.min(3, Math.max(0.5, zoom * f));
  sync();
}
button('play').onclick = () => {
  playing = !playing;
  sync();
};
button('spin').onclick = () => {
  spin = !spin;
  actual = false;
  sync();
};
button('actual').onclick = () => {
  actual = !actual;
  spin = false;
  sync();
};
button('reset').onclick = () => {
  spin = actual = false;
  yaw = 0.36;
  tilt = 0.6;
  zoom = 1;
  sync();
};
button('plus').onclick = () => magnify(1.18);
button('minus').onclick = () => magnify(1 / 1.18);
sync();
renderGrid();
function resize() {
  gl.setPixelRatio(Math.min(devicePixelRatio, 2));
  gl.setSize(innerWidth, innerHeight);
}
window.addEventListener('resize', resize);
resize();
let speed = 1;
if (import.meta.env.DEV && new URLSearchParams(location.search).has('animations')) {
  const label = rangeField(text.speed, { min: 0.25, max: 3, step: 0.25, value: speed, unit: '×' }, (v) => {
    speed = v;
  });
  document.querySelector('aside')!.append(label);
}
let last = performance.now(),
  time = 0;
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  time = advancePreview(time, dt, playing, speed);
  if (spin) yaw += dt * 0.5;
  gl.setScissorTest(false);
  gl.clear();
  gl.setScissorTest(true);
  for (const { model: m, view } of cards) {
    const { left, top, width, height, bottom } = view.getBoundingClientRect();
    if (top > innerHeight || bottom < 0) continue;
    const size = actual
      ? height *
        Math.min(VIEW.widest / innerHeight, Math.max(VIEW.initialHeight / innerHeight, VIEW.initialWidth / innerWidth))
      : (m.size * Math.max(1, height / width)) / zoom;
    const elevation = actual ? Math.atan2(1, 0.78) : tilt;
    camera.left = (-size * width) / height / 2;
    camera.right = -camera.left;
    camera.top = size / 2;
    camera.bottom = -camera.top;
    camera.position.set(0, m.center + 10 * Math.sin(elevation), 10 * Math.cos(elevation));
    camera.lookAt(0, m.center, 0);
    camera.updateProjectionMatrix();
    m.object.visible = true;
    m.object.rotation.y = actual ? 0 : yaw;
    m.tick(time, status.value as Activity);
    gl.setViewport(left, innerHeight - bottom, width, height);
    gl.setScissor(left, innerHeight - bottom, width, height);
    gl.render(scene, camera);
    m.object.visible = false;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
